// What an agent does with one record it was shown or given alone; the app's own tools need the app.

import { agentTool, arr, bool, type FacetSelf, nul, obj, opt, str } from "@earendil-works/pi-roam/v1";
import { chord } from "@earendil-works/pi-roam/v1/worker";
import { answered, defineTool, getThingWith, thingTools } from "@earendil-works/pi-roam/v1/worker/harness";
import type { App } from "./define.ts";
import type { AppKind } from "./kind.ts";
import { Child, Row } from "./shapes.ts";
import type { SingleKind, SingleThing } from "./single.ts";
import { withoutFiles } from "./worker.ts";

const Thing = str<SingleThing>();

export function singleTools(self: FacetSelf, app: App, kind: AppKind, single: SingleKind): void {
	const label = app.entities[app.mention!]!.label.en;
	thingTools(self, single, {
		description:
			`One ${label} of ${app.label.en} as a thing of its own, to show or share it alone. There is one for every ` +
			`${label}, made and removed with it: find them with ${agentTool(kind.name, "find")}, not in the list of things.`,
		tools: () => [
			defineTool({
				name: "read",
				description: `Reads the ${label} behind a thing. \`row.id\` is its id for the tools of ${app.label.en}.`,
				parameters: obj({ thing: Thing }),
				structuredOutputSchema: obj({
					found: bool(),
					row: opt(Row),
					locked: opt(str()),
					children: opt(arr(Child)),
				}),
				replay: "safe",
				execute: async ({ thing }, _api, context) => {
					const page = await chord(
						async (ctx) => (await getThingWith(single, thing, "read", ctx)).record({}, ctx),
						context,
					);
					if (page === null) return answered({ found: false });
					const { row, locked, children } = withoutFiles(page);
					return answered({ found: true, row, ...(locked === undefined ? {} : { locked }), children });
				},
			}),
			defineTool({
				name: "change",
				description: `Changes fields of the ${label} behind a thing: \`set\` has only those that change.`,
				parameters: obj({ thing: Thing, set: Row }),
				structuredOutputSchema: nul(),
				execute: async ({ thing, set }, _api, context) =>
					answered(
						await chord(
							async (ctx) => (await getThingWith(single, thing, "write", ctx)).change({ set }, ctx),
							context,
						),
					),
			}),
		],
	});
}
