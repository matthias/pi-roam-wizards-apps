// An app's tools for a session's agents, made from its description, with the gate that asks a person before an action
// that leaves the organization, the skills it brings, and what `@` a record tells the model.

import { readFile } from "node:fs/promises";
import { pluginFile } from "@earendil-works/chord/plugins";
import {
	agentKind,
	agentTool,
	arr,
	bool,
	type Context,
	type Ctx,
	defineFacet,
	type FacetSelf,
	isChordError,
	type JsonValue,
	map,
	obj,
	opt,
	type PiRoamPrincipal,
	type RequestId,
	str,
	unknown,
	Workspace,
	WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import {
	chord,
	hook,
	RequestSettled,
	raiseAsAgents,
	ToolTask,
	withRequestInvocation,
} from "@earendil-works/pi-roam/v1/worker";
import {
	answered,
	defineTool,
	getThingWith,
	MAKER_NOTE,
	makeAsAgents,
	type SessionObjects,
	thingTools,
	WORKSPACE_FROM,
} from "@earendil-works/pi-roam/v1/worker/harness";
import { mentionExpander } from "@earendil-works/pi-roam/v1/worker/mentions";
import type { Action, App, Entity, Field, Plain } from "./define.ts";
import { type Language, shownValue } from "./format.ts";
import {
	Acted,
	type AppKind,
	type Approval,
	type ApprovalRequest,
	type AppThing,
	Changed,
	type RecordMention,
	type RecordSubject,
} from "./kind.ts";
import { ChangeSet, Child, Found, Query, RecordId, Row, Wanted } from "./shapes.ts";
import type { SingleKind } from "./single.ts";
import { singleTools } from "./single-worker.ts";
import type { ModelAnswer } from "./suggest.ts";
import { answersFromModel } from "./suggest-worker.ts";

const Thing = str<AppThing>();

export function appWorker({
	app,
	kind,
	approval,
	mention,
	single,
	answer,
}: {
	readonly app: App;
	readonly kind: AppKind;
	readonly approval: ApprovalRequest;
	readonly mention: RecordMention;
	readonly single?: SingleKind;
	readonly answer?: ModelAnswer;
}) {
	return defineFacet((host, self) => {
		if (answer !== undefined) answersFromModel(host, self, answer);
		thingTools(self, kind, {
			description: `${app.about}${skillsText(app, kind)}`,
			tools: ({ here }) => [
				make(app, kind, here),
				find(app, kind),
				read(app, kind),
				...(app.looks === undefined ? [] : [look(app, kind)]),
				change(app, kind),
				...(Object.keys(app.actions ?? {}).length === 0 ? [] : [act(app, kind)]),
				undo(app, kind),
				...(app.skills === undefined ? [] : [skill(app)]),
			],
			hooks: [gate(app, kind, approval)],
		});
		if (single !== undefined) singleTools(self, app, kind, single);
		if (app.mention !== undefined) recordExpander(self, kind, mention);
	});
}

/** `@` a record gives the model its fields as they are at the send, and the ids its tools take. */
function recordExpander(self: FacetSelf, kind: AppKind, mention: RecordMention) {
	const recordOf = async ({ thing, entity, id }: RecordSubject, ctx: Ctx<PiRoamPrincipal>) => {
		try {
			return await (await getThingWith(kind, thing as AppThing, "read", ctx)).record({ entity, id }, ctx);
		} catch (error) {
			if (isChordError(error, "forbidden")) return null;
			throw error;
		}
	};
	mentionExpander(self, mention, {
		ids: ({ thing, entity, id }) => [
			["kind", agentKind(kind.name)],
			["thing", thing],
			["entity", entity],
			["id", id],
		],
		available: async (subject, _at, ctx) => ({
			kind: (await recordOf(subject, ctx)) === null ? "unavailable" : "readable",
		}),
		expand: async (subject, _at, { bytes }, ctx) => {
			const page = await recordOf(subject, ctx);
			if (page === null) return { kind: "unavailable" };
			const text = JSON.stringify(withoutFiles(page.row));
			if (Buffer.byteLength(text) > bytes)
				return {
					kind: "expanded",
					attributes: [],
					content: [],
					cut: `The record is too long; ${agentTool(kind.name, "read")} gives it.`,
				};
			return { kind: "expanded", attributes: [], content: [{ type: "text", text }] };
		},
	});
}

const from = (kind: AppKind) =>
	`\`thing\` from ${agentTool(Workspace.name, "things")}({ kind: "${agentKind(kind.name)}" }), a selection or \`make\``;

/** Where the whole documentation of a tool is: a list of tools shows the first sentence of each. */
const whole = (kind: AppKind, tool: string) => `api("${agentTool(kind.name, tool)}") tells`;

/** Actions or looks with the names of their inputs: `put_rows(id, rows)`. */
const calls = (of: Readonly<Record<string, Pick<Action, "on" | "input">>>) =>
	Object.entries(of)
		.map(([name, { on, input }]) => {
			const names = Object.entries(input ?? {}).map(([key, { required }]) => (required ? key : `${key}?`));
			return `${name}(${[...(on === undefined ? [] : [`id of a ${on}`]), ...names].join(", ")})`;
		})
		.join(", ");

/** What an action or a look takes: lists and objects as they are, for the fields that keep JSON. */
const Given = map(unknown());
const plain = <T extends { readonly input?: Readonly<Record<string, unknown>> }>({ input, ...args }: T) => ({
	...args,
	...(input === undefined
		? {}
		: {
				input: Object.fromEntries(
					Object.entries(input).map(([key, value]) => [
						key,
						typeof value === "object" && value !== null ? JSON.stringify(value) : (value as Plain),
					]),
				),
			}),
});

function make(app: App, kind: AppKind, here: SessionObjects["here"]) {
	return defineTool({
		name: "make",
		description:
			`Opens ${app.label.en} in your session, or in a place (${WORKSPACE_FROM}), when there is none you can reach. ` +
			`Refused while another place of this Pi has one: work on it goes in a chat of that place. ` +
			`Each has records of its own, one per place. Answers \`{ thing }\`. ${MAKER_NOTE}`,
		parameters: obj({ workspace: opt(WorkspaceId) }),
		structuredOutputSchema: obj({ thing: Thing }),
		execute: async ({ workspace }, _api, context) =>
			answered({
				thing: await chord(
					(ctx) => makeAsAgents(here, workspace, kind, { name: app.label.en, input: { first: true } }, ctx),
					context,
				),
			}),
	});
}

/** What was read, with a file kept in a field (`data:image/jpeg;base64,…`) as its type and size: it says nothing to a model. */
export function withoutFiles<T>(value: T): T {
	const told = (now: unknown): unknown => {
		if (typeof now === "string") {
			const type = /^data:([^;,]*)[;,]/.exec(now)?.[1];
			return type === undefined ? now : `(${type || "file"}, ${Math.ceil(now.length / 1366)} KB)`;
		}
		if (Array.isArray(now)) return now.map(told);
		if (now === null || typeof now !== "object") return now;
		return Object.fromEntries(Object.entries(now).map(([key, inner]) => [key, told(inner)]));
	};
	return told(value) as T;
}

function find(app: App, kind: AppKind) {
	return defineTool({
		name: "find",
		description:
			`Finds records of ${app.label.en}: ${Object.keys(app.entities).join(", ")}; ${whole(kind, "find")} their fields. ` +
			`Takes ${from(kind)}. \`search\` looks in all texts, \`filter\` compares fields; ` +
			`\`sums\` adds up the amounts of everything found, not only of the \`rows\` answered. At most 200 rows, 50 unless said.\n${describe(app)}`,
		parameters: obj({ thing: Thing, query: Query }),
		structuredOutputSchema: Found,
		replay: "safe",
		execute: async ({ thing, query }, _api, context) =>
			answered(
				withoutFiles(
					await chord(async (ctx) => (await getThingWith(kind, thing, "read", ctx)).find(query, ctx), context),
				),
			),
	});
}

function read(app: App, kind: AppKind) {
	return defineTool({
		name: "read",
		description:
			`Reads one record of ${app.label.en} by its id, with its parts and its last changes (${from(kind)}). ` +
			"`locked` says why it can't be changed any more. Answers `{ found: false }` when there is none.",
		parameters: obj({ thing: Thing, entity: str(), id: RecordId }),
		structuredOutputSchema: obj({
			found: bool(),
			row: opt(Row),
			locked: opt(str()),
			children: opt(arr(Child)),
			history: opt(arr(ChangeSet)),
		}),
		replay: "safe",
		execute: async ({ thing, entity, id }, _api, context) => {
			const page = await chord(
				async (ctx) => (await getThingWith(kind, thing, "read", ctx)).record({ entity, id }, ctx),
				context,
			);
			if (page === null) return answered({ found: false });
			const { row, locked, children, history } = withoutFiles(page);
			return answered({
				found: true,
				row,
				...(locked === undefined ? {} : { locked }),
				children,
				history: history.slice(0, 5),
			});
		},
	});
}

function look(app: App, kind: AppKind) {
	const looks = Object.entries(app.looks ?? {}).map(
		([name, { about, input }]) =>
			`- ${name}: ${about} Input: ${Object.entries(input)
				.map(([key, field]) => fieldText(key, field))
				.join("; ")}.`,
	);
	return defineTool({
		name: "look",
		description: `Looks up in ${app.label.en}: ${calls(app.looks ?? {})}; ${whole(kind, "look")} the inputs. Takes ${from(kind)}.\n${looks.join("\n")}`,
		parameters: obj({ thing: Thing, look: str(), input: opt(Given) }),
		structuredOutputSchema: obj({ found: unknown() }),
		replay: "safe",
		execute: async ({ thing, ...args }, _api, context) =>
			answered({
				found: JSON.parse(
					await chord(
						async (ctx) => (await getThingWith(kind, thing, "read", ctx)).look(plain(args), ctx),
						context,
					),
				) as JsonValue,
			}),
	});
}

/** The changes with an id for each name the agent gave a new record (`as`), also where others refer to it. */
function named(app: App, changes: readonly Wanted[]): Wanted[] {
	const ids = new Map<unknown, string>();
	for (const { as } of changes)
		if (as !== undefined) ids.set(as, crypto.randomUUID().replaceAll("-", "").slice(0, 16));
	return changes.map(({ as, set, ...change }) => ({
		...change,
		...(as === undefined ? {} : { as: ids.get(as)! }),
		...(set === undefined
			? {}
			: {
					set: Object.fromEntries(
						Object.entries(set).map(([key, value]) => [
							key,
							app.entities[change.entity]?.fields[key]?.type === "ref" ? (ids.get(value) ?? value) : value,
						]),
					),
				}),
	}));
}

function change(app: App, kind: AppKind) {
	return defineTool({
		name: "change",
		description:
			`Makes (no \`id\`), changes (\`id\` and only the fields that change) or deletes (\`remove: true\`) records of ` +
			`${app.label.en}, up to 200 at once, all or none (${from(kind)}). Answers \`{ set, ids }\`: \`ids\` in the order given, ` +
			"`set` for `undo`. `as` calls a new record something for the other changes of the same call to name it. Change only what you were asked to. People see it at once and can take it back.\n" +
			"Decimals are numbers (1800.5), percentages are percent (20), dates `2027-01-31`, `null` empties a field.",
		parameters: obj({ thing: Thing, changes: arr(Wanted, { min: 1, max: 200 }) }),
		structuredOutputSchema: Changed,
		execute: async ({ thing, changes }, _api, context) =>
			answered(
				await chord(
					async (ctx) =>
						(await getThingWith(kind, thing, "write", ctx)).change({ changes: named(app, changes) }, ctx),
					context,
				),
			),
	});
}

function act(app: App, kind: AppKind) {
	const actions = Object.entries(app.actions ?? {}).map(([name, action]) => {
		const input = Object.entries(action.input ?? {}).map(([key, field]) => fieldText(key, field));
		return `- ${name}${action.on === undefined ? "" : ` (id of ${action.on})`}: ${action.about}${action.approval ? " Waits for a person's approval." : ""}${input.length === 0 ? "" : ` Input: ${input.join("; ")}.`}`;
	});
	return defineTool({
		name: "act",
		description: `Runs an action of ${app.label.en}: ${calls(app.actions ?? {})}; ${whole(kind, "act")} the inputs. Takes ${from(kind)}. Answers the record it made or changed.\n${actions.join("\n")}`,
		parameters: obj({ thing: Thing, action: str(), id: opt(RecordId), input: opt(Given) }),
		structuredOutputSchema: Acted,
		execute: async ({ thing, ...args }, _api, context) =>
			answered(
				await chord(async (ctx) => (await getThingWith(kind, thing, "write", ctx)).act(plain(args), ctx), context),
			),
	});
}

/** The skills, said where the app is introduced: an agent reads one before it begins such work. */
function skillsText(app: App, kind: AppKind): string {
	const skills = Object.entries(app.skills ?? {}).map(([name, about]) => `${name} (${about})`);
	return skills.length === 0
		? ""
		: ` Before such work read its skill with ${agentTool(kind.name, "skill")}({ name }): ${skills.join("; ")}.`;
}

function skill(app: App) {
	const names = Object.keys(app.skills ?? {});
	return defineTool({
		name: "skill",
		description: `Gives the steps for larger work with ${app.label.en}, to read before it begins: ${names.join(", ")}.`,
		parameters: obj({ name: str() }),
		structuredOutputSchema: obj({ steps: str() }),
		replay: "safe",
		execute: async ({ name }) => {
			if (!names.includes(name)) throw new Error(`There is no skill "${name}". There are: ${names.join(", ")}.`);
			const text = await readFile(pluginFile(`skills/${name}/SKILL.md`), "utf8");
			return answered({ steps: text.replace(/^---\n[\s\S]*?\n---\n+/, "") });
		},
	});
}

function undo(app: App, kind: AppKind) {
	return defineTool({
		name: "undo",
		description: `Takes a change of ${app.label.en} back (\`set\` from \`change\`, \`act\` or a record's \`history\`). Refused when a later change stands on it.`,
		parameters: obj({ thing: Thing, set: str() }),
		structuredOutputSchema: obj({ set: str() }),
		execute: async ({ thing, set }, _api, context) =>
			answered(
				await chord(async (ctx) => (await getThingWith(kind, thing, "write", ctx)).undo({ set }, ctx), context),
			),
	});
}

/** The entities and their fields, as the agents' tools name them. */
function describe(app: App): string {
	return Object.entries(app.entities)
		.map(([name, entity]) => {
			const notes = [
				entity.about,
				entity.single ? 'There is one, with the id "only".' : undefined,
				entity.parent === undefined
					? undefined
					: `Belongs to a ${entity.parent.entity.split(".")[1]}, named by \`${entity.parent.field}\`.`,
			].filter(Boolean);
			const fields = Object.entries(entity.fields).filter(([, field]) => !field.hidden);
			return `${name}: ${notes.join(" ")}\n${fields.map(([key, field]) => `  ${fieldText(key, field)}`).join("\n")}`;
		})
		.join("\n");
}

function fieldText(name: string, field: Field): string {
	const type = (() => {
		switch (field.type) {
			case "decimal":
				return field.unit === "money" ? "amount" : field.unit === "percent" ? "percent" : "number";
			case "choice":
				return Object.keys(field.options).join(" | ");
			case "ref":
				return `id of a ${field.to}`;
			case "bool":
				return "true | false";
			case "file":
				return "file, put there by a person";
			default:
				return field.type;
		}
	})();
	const notes = [
		field.required ? "needed" : undefined,
		field.by === "app" ? "set by the app" : undefined,
		field.about,
	].filter(Boolean);
	return `${name}: ${type}${notes.length === 0 ? "" : ` (${notes.join(", ")})`}`;
}

/** What a parked call asked: the request, and the call it was asked for. */
type Asked = { readonly request: RequestId; readonly call: string };

/** Parks a call of an action with `approval` until a person says yes to exactly that call. */
function gate(app: App, kind: AppKind, approval: ApprovalRequest) {
	const tool = agentTool(kind.name, "act");
	const memo = `wizards.${app.name}.asked`;
	return hook(ToolTask, {
		beforeTool: async (call, api, context) => {
			if (call.name !== tool) return undefined;
			const name = String(call.arguments.action);
			const action = Object.hasOwn(app.actions ?? {}, name) ? app.actions![name] : undefined;
			if (action?.approval !== true) return undefined;
			const key = JSON.stringify(call.arguments);
			const asked = await api.memo<Asked>(memo, context);
			if (asked !== undefined && asked.call !== key)
				return { block: "The call changed after a person was asked about it." };
			const settled = asked === undefined ? undefined : await api.readSignal(RequestSettled, asked.request, context);
			if (settled?.kind === "value")
				return settled.value.status === "resolved" && allows(settled.value.result)
					? undefined
					: { block: "A person did not approve this." };
			const gated = { conversationId: api.conversationId, callId: call.id, taskId: api.taskId };
			let receipt: Awaited<ReturnType<typeof raiseAsAgents>>;
			try {
				const input = await questionOf(app, kind, action, call.arguments, context);
				receipt = await raiseAsAgents(approval, { input, why: "" }, withRequestInvocation(gated, context));
			} catch (error) {
				if (asked === undefined) throw error;
				return { sleep: { signals: [RequestSettled.key(asked.request)] } };
			}
			if (asked === undefined) await api.memo<Asked>(memo, { request: receipt.request, call: key }, context);
			if (receipt.status !== "open" && receipt.status !== "resolved")
				return { block: "The question was closed without an answer." };
			return { sleep: { signals: [RequestSettled.key(receipt.request)] } };
		},
	});
}

const allows = (result: JsonValue | undefined) =>
	typeof result === "object" && result !== null && "allow" in result && result.allow === true;

/** What the person reads: the action, the record and its main facts, as they are now. */
async function questionOf(
	app: App,
	kind: AppKind,
	action: Action,
	args: Readonly<Record<string, unknown>>,
	context: Context,
): Promise<Approval> {
	const entity: Entity | undefined = action.on === undefined ? undefined : app.entities[action.on];
	if (entity === undefined || typeof args.id !== "string") {
		const asked = (language: Language) => ({ action: action.label[language], record: "", facts: {} });
		return { en: asked("en"), de: asked("de") };
	}
	const id = args.id;
	const page = await chord(
		async (ctx) =>
			(await getThingWith(kind, String(args.thing) as AppThing, "read", ctx)).record(
				{ entity: action.on!, id },
				ctx,
			),
		context,
	);
	if (page === null) throw new Error(`There is no ${action.on} with the id "${id}".`);
	const record = String(page.row[entity.title] ?? "").slice(0, 500);
	const asked = (language: Language) => ({
		action: action.label[language],
		record,
		facts: Object.fromEntries(
			entity.columns
				.filter((name) => name !== entity.title && entity.fields[name] !== undefined)
				.map((name) => [
					entity.fields[name]!.label[language],
					shownValue(name, entity.fields[name]!, page.row, language).slice(0, 500),
				])
				.filter(([, value]) => value !== "" && value !== record),
		),
	});
	return { en: asked("en"), de: asked("de") };
}
