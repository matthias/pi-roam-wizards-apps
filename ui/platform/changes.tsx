// The last changes of the page's record, or of the app, each with Undo; and what an agent just changed: it lights up on
// the page, and a notice offers to take it back.

import { Undo2 } from "lucide-react";
import { type RefObject, useCallback, useEffect, useRef } from "react";
import { toast } from "sonner";
import type { App, Words } from "../../kit/define.ts";
import type { ChangeSet } from "../../kit/shapes.ts";
import { Button } from "../ui-core/components/ui/button.tsx";
import { Popover, PopoverContent } from "../ui-core/components/ui/popover.tsx";
import { useTranslation } from "./i18n.ts";
import { useShown } from "./point.ts";
import { useQuery } from "./query.ts";
import { records } from "./records.ts";

/** So many of the app's last changes are listed. */
const LISTED = 10;
/** The page reads its records again first. */
const LIGHT_AFTER_MS = 500;
const LIT_MS = 3_000;

/** A button of the title row that is only an icon. */
export const TITLE_ICON =
	"grid size-8 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground";

type Change = ChangeSet["changes"][number];

const undo = async (set: string) => {
	try {
		await records().undo(set);
	} catch (error) {
		toast.error(error instanceof Error ? error.message : String(error));
	}
};

/** What a change set did, in a line: the records, and for one of them its fields. */
function useTold(app: App) {
	const { t, i18n } = useTranslation("common");
	const german = i18n.language.startsWith("de");
	return useCallback(
		({ action, undoes, changes }: ChangeSet): { readonly title: string; readonly what: string } => {
			const line = (what: string) => (undoes === undefined ? what : `${t("changes.undone")}: ${what}`);
			const say = (words: Words | undefined) => (german ? words?.de : words?.en) ?? "";
			const entityOf = (change: Change) => app.entities[change.entity.slice(app.name.length + 1)];
			const own = changes.filter((change) => entityOf(change) !== undefined);
			const main = own.find(({ id, root }) => id === root) ?? own[0];
			const title = main?.title || say(main && entityOf(main)?.label) || say(app.label);
			if (action !== undefined) return { title, what: line(say(app.actions?.[action]?.label)) };
			if (own.length !== 1 || main === undefined)
				return { title, what: line(t("changes.several", { count: own.length })) };
			if (main.kind !== "changed") return { title, what: line(t(`changes.${main.kind}`)) };
			const fields = main.fields.map((field) => say(entityOf(main)?.fields[field]?.label)).filter(Boolean);
			const [field] = main.fields;
			const of = entityOf(main)?.fields[field ?? ""];
			const values = [main.before?.[field ?? ""], main.after?.[field ?? ""]];
			const plain =
				main.fields.length === 1 && (of?.type === "text" || values.some((value) => typeof value === "number"));
			const told = values.map((value) =>
				typeof value === "number" ? value.toLocaleString(i18n.language) : value ? String(value) : "–",
			);
			return { title, what: line(plain ? `${fields[0]}: ${told.join(" → ")}` : fields.join(", ")) };
		},
		[app, german, i18n.language, t],
	);
}

/** The list of them, below `anchor`. */
export function Changes({
	app,
	anchor,
	open,
	onOpenChange,
}: {
	readonly app: App;
	readonly anchor: RefObject<Element | null>;
	readonly open: boolean;
	readonly onOpenChange: (open: boolean) => void;
}) {
	const { t, i18n } = useTranslation("common");
	const told = useTold(app);
	const shown = useShown();
	const { data } = useQuery({
		queryKey: ["wizards", "changes", app.name, shown?.entity, shown?.id],
		queryFn: async ({ signal }) =>
			shown === undefined
				? await records().recent(signal)
				: ((await records().record(shown.entity, shown.id, signal))?.history ?? []),
		enabled: open,
	});
	return (
		<Popover onOpenChange={onOpenChange} open={open}>
			<PopoverContent
				align="end"
				anchor={anchor}
				className="max-h-96 w-80 max-w-[calc(100vw-2rem)] overflow-y-auto p-3"
			>
				<p className="mb-2 font-medium text-sm">{t("changes.title")}</p>
				{data?.length === 0 ? <p className="text-muted-foreground text-sm">{t("changes.none")}</p> : null}
				<ul className="space-y-3">
					{data?.slice(0, LISTED).map((set) => {
						const { title, what } = told(set);
						return (
							<li className="flex items-start justify-between gap-2" key={set.id}>
								<div className="min-w-0 text-sm">
									{shown === undefined ? <p className="truncate font-medium">{title}</p> : null}
									<p className="line-clamp-2 break-words">{what}</p>
									<p className="text-muted-foreground text-xs">
										{set.who} ·{" "}
										{new Date(set.at).toLocaleString(i18n.language, {
											dateStyle: "short",
											timeStyle: "short",
										})}
									</p>
								</div>
								{set.undoable && records().writes ? (
									<Button
										aria-label={`${t("changes.undo")}: ${what}`}
										onClick={() => void undo(set.id)}
										size="sm"
										variant="ghost"
									>
										<Undo2 className="mr-1 size-3.5" />
										{t("changes.undo")}
									</Button>
								) : null}
							</li>
						);
					})}
				</ul>
			</PopoverContent>
		</Popover>
	);
}

/** Tells what an agent changed since the page was opened. */
export function useAgentChanges(app: App, revision: string): void {
	const { t } = useTranslation("common");
	const told = useTold(app);
	const say = useRef({ t, told });
	say.current = { t, told };
	const last = useRef<string | null>(undefined);
	// biome-ignore lint/correctness/useExhaustiveDependencies: every revision is another state of the records
	useEffect(() => {
		const read = new AbortController();
		records()
			.recent(read.signal)
			.then((sets) => {
				if (read.signal.aborted) return;
				const known = last.current;
				last.current = sets[0]?.id ?? null;
				if (known === undefined) return;
				const at = sets.findIndex(({ id }) => id === known);
				const fresh = sets.slice(0, at === -1 ? sets.length : at).filter(({ whoKind }) => whoKind === "agent");
				for (const set of fresh.reverse()) {
					const { title, what } = say.current.told(set);
					toast(title, {
						id: set.id,
						description: `${set.who} · ${what}`,
						...(set.undoable && records().writes
							? { action: { label: say.current.t("changes.undo"), onClick: () => void undo(set.id) } }
							: {}),
					});
				}
				if (fresh.length > 0) setTimeout(() => light(app, fresh), LIGHT_AFTER_MS);
			})
			// Only a notice: the page shows the records either way.
			.catch(() => {});
		return () => read.abort();
	}, [app, revision]);
}

/** Lights the changed fields where the page shows them, else their records. */
function light(app: App, sets: readonly ChangeSet[]): void {
	const lit = sets
		.flatMap(({ changes }) => changes)
		.flatMap(({ entity, id, fields }) =>
			[
				...document.querySelectorAll(
					`[data-record="${CSS.escape(entity.slice(app.name.length + 1))} ${CSS.escape(id)}"]`,
				),
			].flatMap((record) => {
				const own = [...record.querySelectorAll("[data-field]")].filter(
					(element) =>
						fields.includes(element.getAttribute("data-field")!) && element.closest("[data-record]") === record,
				);
				return own.length > 0 ? own : [record];
			}),
		);
	for (const element of lit) element.setAttribute("data-changed", "");
	setTimeout(() => {
		for (const element of lit) element.removeAttribute("data-changed");
	}, LIT_MS);
}
