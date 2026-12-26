// One record by itself, for whoever has only this one: its document or its fields, changed where they stand. The app's
// own page of it is one press away for those who have the app.

import { ArrowUpRight, Download } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { App, Field, Plain, PlainRow, StoredRow } from "../../kit/define.ts";
import { shownValue, typedDecimal } from "../../kit/format.ts";
import type { RecordPage as Page } from "../../kit/shapes.ts";
import { Button } from "../ui-core/components/ui/button.tsx";
import { Input } from "../ui-core/components/ui/input.tsx";
import { loadFonts } from "./fonts.ts";
import { followLanguage, language, useTranslation } from "./i18n.ts";
import "../generated/wizards.css";

export type RecordSource = {
	readonly record: () => Promise<Page | null>;
	readonly drawn: () => Promise<{ readonly html: string; readonly css: string } | null>;
	readonly pdf: () => Promise<{ readonly name: string; readonly blob: Blob }>;
	/** None where the person only reads. */
	readonly change: ((name: string, value: Plain, was: Plain) => Promise<void>) | undefined;
};

type Read = { readonly page: Page | null; readonly drawn: { readonly html: string; readonly css: string } | null };

export function SingleRecord({
	app,
	entity: name,
	source,
	revision,
	open,
	says,
}: {
	readonly app: App;
	readonly entity: string;
	readonly source: RecordSource;
	/** Another one with every change. */
	readonly revision: number;
	/** The app's own page of it. */
	readonly open: ((id: string) => string) | undefined;
	readonly says: (error: unknown) => string;
}) {
	const { t } = useTranslation();
	const [read, setRead] = useState<Read>();
	const [error, setError] = useState<string>();
	useEffect(followLanguage, []);
	useEffect(loadFonts, []);
	// biome-ignore lint/correctness/useExhaustiveDependencies: read again with every change
	useEffect(() => {
		let left = false;
		void (async () => {
			try {
				const page = await source.record();
				const drawn = page?.document ? await source.drawn() : null;
				if (!left) setRead({ page, drawn });
			} catch (failed) {
				if (!left) setError(says(failed));
			}
		})();
		return () => {
			left = true;
		};
	}, [source, revision]);
	const entity = app.entities[name]!;
	const page = read?.page;
	const row = page?.row as PlainRow | undefined;
	// Whoever has the app reads and writes there: here is what the record is, and with whom it is shared.
	const alone = open === undefined;
	const shown = Object.entries(entity.fields).filter(
		([key, field]) =>
			!field.hidden &&
			!field.internal &&
			field.type !== "file" &&
			!blank(row?.[key]) &&
			(alone ? !read?.drawn || source.change !== undefined : !read?.drawn && entity.columns.includes(key)),
	);
	const doing = async (work: () => Promise<void>) => {
		setError(undefined);
		await work().catch((failed: unknown) => setError(says(failed)));
	};
	const download = () =>
		doing(async () => {
			const { name: file, blob } = await source.pdf();
			const link = document.createElement("a");
			link.href = URL.createObjectURL(blob);
			link.download = file;
			link.click();
			URL.revokeObjectURL(link.href);
		});
	return (
		<div className="wizards-ui" data-wizards-record={row?.id}>
			<div className="space-y-4 pb-2">
				{row === undefined ? null : (
					<div className="flex flex-wrap gap-2">
						{open === undefined ? null : (
							<Button asChild size="sm">
								<a href={open(row.id)}>
									<ArrowUpRight className="size-4" />
									{t("record.open", { app: app.label[language()] })}
								</a>
							</Button>
						)}
						{read?.drawn ? (
							<Button onClick={download} size="sm" variant="outline">
								<Download className="size-4" />
								PDF
							</Button>
						) : null}
					</div>
				)}
				{error === undefined ? null : (
					<p className="text-destructive text-sm" role="alert">
						{error}
					</p>
				)}
				{page === null ? <p className="text-muted-foreground text-sm">{t("record.gone")}</p> : null}
				{read?.drawn ? <Paper {...read.drawn} /> : null}
				{row === undefined || shown.length === 0 ? null : (
					<dl className="divide-y rounded-lg border">
						{shown.map(([key, field]) => (
							<div className="grid grid-cols-[9rem_minmax(0,1fr)] items-center gap-3 px-3 py-2" key={key}>
								<dt className="truncate text-muted-foreground text-sm">{field.label[language()]}</dt>
								<dd className="min-w-0 text-sm">
									<Value
										change={
											!alone ||
											source.change === undefined ||
											page?.locked !== undefined ||
											entity.elsewhere?.(row as StoredRow)?.fields.includes(key) ||
											!typed(field)
												? undefined
												: (value) => doing(() => source.change!(key, value, row[key] ?? null))
										}
										field={field}
										key={String(row[key])}
										name={key}
										row={row}
									/>
								</dd>
							</div>
						))}
					</dl>
				)}
				{(page?.children ?? [])
					.filter(({ rows }) => alone && rows.length > 0 && !read?.drawn)
					.map(({ entity: part, rows }) => {
						const of = app.entities[part]!;
						return (
							<section key={part}>
								<h2 className="mb-1 font-medium text-sm">{of.plural[language()]}</h2>
								<ul className="divide-y rounded-lg border text-sm">
									{rows.map((one) => (
										<li className="truncate px-3 py-2" key={String(one.id)}>
											{shownValue(of.title, of.fields[of.title]!, one, language()) || "–"}
										</li>
									))}
								</ul>
							</section>
						);
					})}
			</div>
		</div>
	);
}

/** What the paper's edge gives in print; a mark across the page stays on it. */
const SHEET = ".sheet{padding:40pt;min-width:440pt;transform:translateZ(0)}";

/** A document in its own look: its styles stay in it, and the page's stay out. Its texts have plain tags only. */
function Paper({ html, css }: { readonly html: string; readonly css: string }) {
	const paper = useRef<HTMLDivElement>(null);
	useEffect(() => {
		const root = paper.current!.shadowRoot ?? paper.current!.attachShadow({ mode: "open" });
		const look = new CSSStyleSheet();
		look.replaceSync(`${css.replace(/\bbody\{/, ".sheet{")}${SHEET}`);
		root.adoptedStyleSheets = [look];
		root.innerHTML = `<div class="sheet">${html}</div>`;
	}, [html, css]);
	return (
		<div className="max-h-[75vh] overflow-auto rounded-lg border bg-white text-black" data-paper="" ref={paper} />
	);
}

const blank = (value: Plain | undefined) => value === undefined || value === null || value === "";

/** What fits one line and is the person's to set; longer texts are written on the app's page. */
const typed = (field: Field) =>
	field.by === undefined &&
	(field.type === "date" ||
		field.type === "decimal" ||
		field.type === "choice" ||
		(field.type === "text" && !field.long));

function Value({
	name,
	field,
	row,
	change,
}: {
	readonly name: string;
	readonly field: Field;
	readonly row: PlainRow;
	readonly change: ((value: Plain) => void) | undefined;
}) {
	const shown = shownValue(name, field, row, language());
	const [text, setText] = useState(field.type === "date" ? String(row[name]) : shown);
	if (change === undefined)
		return <span className="line-clamp-6 whitespace-pre-line">{field.type === "text" ? bare(shown) : shown}</span>;
	const label = field.label[language()];
	if (field.type === "choice")
		return (
			<select
				aria-label={label}
				className="w-full bg-transparent"
				data-field={name}
				onChange={(event) => change(event.target.value)}
				value={String(row[name])}
			>
				{Object.entries(field.options).map(([key, option]) => (
					<option key={key} value={key}>
						{option[language()]}
					</option>
				))}
			</select>
		);
	const save = () => {
		if (text === (field.type === "date" ? String(row[name]) : shown)) return;
		change(field.type === "decimal" && text !== "" ? typedDecimal(text, language()) : text);
	};
	return (
		<Input
			aria-label={label}
			className="h-8"
			data-field={name}
			onBlur={save}
			onChange={(event) => setText(event.target.value)}
			onKeyDown={(event) => {
				if (event.key === "Enter") event.currentTarget.blur();
			}}
			type={field.type === "date" ? "date" : "text"}
			value={text}
		/>
	);
}

/** A formatted text without its tags. */
function bare(text: string): string {
	return /<[a-z][^>]*>/i.test(text)
		? (new DOMParser().parseFromString(text.replace(/<\/(p|li|h\d)>/g, "\n"), "text/html").body.textContent ?? "")
		: text;
}
