// `@` in the chat finds a record by its name; a click on it opens its page.

import { BACKGROUND_CONTEXT, type FacetSelf, withAbortSignal } from "@earendil-works/pi-roam/v1";
import { rankLabel } from "@earendil-works/pi-roam/v1/mentions";
import { type DescriptionIcon, useErrorText, useThing, useThings } from "@earendil-works/pi-roam/v1/web";
import { mentionType, type SourceItem, type SourceProps } from "@earendil-works/pi-roam/v1/web/mentions";
import { useEffect } from "react";
import type { App, Plain } from "./define.ts";
import { pageLanguage, shownValue } from "./format.ts";
import type { AppKind, AppThing, RecordMention, RecordSubject } from "./kind.ts";
import type { AppMessages } from "./messages.ts";

const PAUSE_MS = 150;
const FOUND_MAX = 10;

export function recordMentionPage(
	self: FacetSelf,
	{
		app,
		kind,
		messages,
		mention,
	}: { readonly app: App; readonly kind: AppKind; readonly messages: AppMessages; readonly mention: RecordMention },
	entity: string,
	page: { readonly icon: typeof DescriptionIcon; pieceOf(id: string): string[] },
): void {
	const { title, columns, fields } = app.entities[entity]!;
	/** What tells two records of one name apart: the first column that says something else. */
	const hintOf = (row: Readonly<Record<string, Plain>>, label: string) => {
		return columns
			.filter((name) => name !== title && fields[name] !== undefined)
			.map((name) => shownValue(name, fields[name]!, row, pageLanguage()))
			.find((shown) => shown !== "" && shown !== label);
	};

	function Source({ query, scope: { workspace }, report }: SourceProps<RecordSubject>) {
		const things = useThings(workspace);
		const thing = things.kind === "ready" ? things.rows.find((row) => row.kind === kind.name)?.thing : undefined;
		const opened = useThing(kind, workspace, thing as AppThing | undefined, []);
		const read = opened.kind === "ready" ? opened.held.can.read : undefined;
		const loading = things.kind === "loading" || (thing !== undefined && opened.kind === "loading");
		const errorText = useErrorText();
		useEffect(() => {
			if (thing === undefined || read === undefined) return report({ query, items: [], done: !loading });
			report({ query, items: [], done: false });
			const stop = new AbortController();
			const timer = setTimeout(async () => {
				const search = query.trim().slice(0, 200);
				try {
					const { rows } = await read.find(
						{ entity, limit: FOUND_MAX, ...(search === "" ? {} : { search }) },
						withAbortSignal(stop.signal, BACKGROUND_CONTEXT),
					);
					const items = rows.map((row): SourceItem<RecordSubject> => {
						const id = String(row.id);
						const label = String(row[title] || id);
						const hint = hintOf(row, label);
						return {
							key: id,
							subject: { workspace, thing, entity, id },
							label,
							...(hint === undefined ? {} : { hint }),
							// Found by another of its texts, an e-mail address say: after those found by their name.
							score: Math.max(rankLabel(search, label), 1),
						};
					});
					if (!stop.signal.aborted) report({ query, items, done: true });
				} catch (error) {
					if (!stop.signal.aborted) report({ query, items: [], done: true, error: errorText(error) });
				}
			}, PAUSE_MS);
			return () => {
				clearTimeout(timer);
				stop.abort();
			};
		}, [query, workspace, thing, read, loading, report, errorText, entity]);
		return null;
	}

	mentionType(self, mention, {
		title: messages.message("title"),
		icon: page.icon,
		source: Source,
		open: ({ workspace, thing, id }) => ({
			kind: "target",
			target: { kind: "thing", workspace, thing },
			to: { kind: "piece", piece: page.pieceOf(id) },
		}),
		describe: () => messages.message("title"),
	});
}
