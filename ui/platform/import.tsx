// Bringing a table into an app: from a file or the clipboard, its columns matched to fields, tried out before anything
// is written, and taken back with one click.

import { ChevronDown, FileSpreadsheet, Loader2, Upload } from "lucide-react";
import { type DragEvent, type ReactNode, useId, useMemo, useRef, useState } from "react";
import readExcel from "read-excel-web/universal-single-thread";
import { toast } from "sonner";
import type { Words } from "../../kit/define.ts";
import { parseCsv } from "../../logic/csv.ts";
import { type Columns, LINES_MAX, type Outcome, onlyColumns, type TableImport } from "../../logic/import.ts";
import { TABLE_FILES, tableIn } from "../../logic/table-file.ts";
import { Button } from "../ui-core/components/ui/button.tsx";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "../ui-core/components/ui/dialog.tsx";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
} from "../ui-core/components/ui/dropdown-menu.tsx";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../ui-core/components/ui/select.tsx";
import { Textarea } from "../ui-core/components/ui/textarea.tsx";
import { cn } from "../ui-core/utils.ts";
import { isEditable } from "./editable.tsx";
import { language, useTranslation } from "./i18n.ts";
import { told } from "./lists.ts";
import { NewButton } from "./new-button.tsx";
import { useQuery } from "./query.ts";
import { people, records, writable } from "./records.ts";
import { useWanted } from "./wanted.ts";

/** What goes to the server in one message, under the 1 MB Pi takes. */
const LETTERS_MAX = 900_000;
const NONE = "-";

/** One more question for all lines: contacts are all clients, or all suppliers. */
export type ForAll = {
	readonly input: string;
	readonly label: string;
	readonly none: string;
	readonly options: readonly { readonly value: string; readonly label: string }[];
};

type Props = {
	readonly app: string;
	readonly what: string;
	readonly takes: TableImport;
	readonly forAll?: ForAll;
	/** Whether the app takes people from outside, and has to be told who signs in here. */
	readonly names?: boolean;
	readonly cards?: boolean;
};

type Rows = readonly (readonly string[])[];

/**
 * The button that adds to a list, with importing in its menu. With `onAdd` the button itself adds and the menu opens
 * beside it; without, the button opens the menu, `children` being what can be added.
 */
export function AddButton({
	label,
	onAdd,
	children,
	imports,
}: {
	readonly label: string;
	readonly onAdd?: () => void;
	readonly children?: ReactNode;
	readonly imports: Props;
}) {
	const { t } = useTranslation("common");
	const [open, setOpen] = useState(false);
	useWanted("import", () => setOpen(true));
	if (!isEditable(imports.app)) return null;
	return (
		<>
			<div className="flex">
				{onAdd === undefined ? null : (
					<NewButton className="rounded-r-none border-r-0 pr-2.5" label={label} onClick={onAdd} />
				)}
				<DropdownMenu>
					<DropdownMenuTrigger asChild>
						{onAdd === undefined ? (
							<NewButton label={label}>
								<ChevronDown className="size-3.5" />
							</NewButton>
						) : (
							<Button
								aria-label={t("import.other")}
								className="relative w-7.5 rounded-l-none border-l-0 pr-1 pl-0 before:absolute before:inset-y-2 before:left-0 before:w-px before:bg-primary-foreground/30"
								size="sm"
							>
								<ChevronDown className="size-3.5" />
							</Button>
						)}
					</DropdownMenuTrigger>
					<DropdownMenuContent align="end" className="min-w-44">
						{children}
						{children === undefined ? null : <DropdownMenuSeparator />}
						<DropdownMenuItem onClick={() => setOpen(true)}>
							<Upload className="mr-2 size-4" />
							{t("import.open")}
						</DropdownMenuItem>
					</DropdownMenuContent>
				</DropdownMenu>
			</div>
			<Dialog onOpenChange={setOpen} open={open}>
				<DialogContent className="grid-cols-[minmax(0,1fr)] sm:max-w-2xl">
					<Steps {...imports} onDone={() => setOpen(false)} />
				</DialogContent>
			</Dialog>
		</>
	);
}

function Steps(props: Props & { readonly onDone: () => void }) {
	const { what, takes, cards } = props;
	const { t } = useTranslation("common");
	const [rows, setRows] = useState<Rows>();
	return (
		<>
			<DialogHeader>
				<DialogTitle>{t("import.title", { what })}</DialogTitle>
				<DialogDescription>{t(cards ? "import.cardsHint" : "import.hint")}</DialogDescription>
			</DialogHeader>
			{rows === undefined ? (
				<Choose onRows={setRows} takes={takes} {...(cards === undefined ? {} : { cards })} />
			) : (
				<Match {...props} onBack={() => setRows(undefined)} rows={rows} />
			)}
		</>
	);
}

/** The rows of a table whose columns all have a name of their own. */
function rowsOf(csv: string): Rows {
	const [head = [], ...rows] = parseCsv(csv);
	const names: string[] = [];
	for (const [at, given] of head.entries()) {
		const name = given || `(${at + 1})`;
		names.push(names.includes(name) ? `${name} (${at + 1})` : name);
	}
	return [names, ...rows];
}

function Choose({
	takes,
	cards,
	onRows,
}: {
	readonly takes: TableImport;
	readonly cards?: boolean;
	readonly onRows: (rows: Rows) => void;
}) {
	const { t } = useTranslation("common");
	const input = useRef<HTMLInputElement>(null);
	const [over, setOver] = useState(false);
	const [text, setText] = useState("");
	const take = (csv: string, name: string) => {
		const rows = rowsOf(csv);
		if (rows.length < 2) toast.error(t("import.noTable", { name }));
		else if (rows.length - 1 > LINES_MAX) toast.error(t("import.tooLong", { count: LINES_MAX }));
		else onRows(rows);
	};
	const read = async (file: File | undefined) => {
		if (file === undefined) return;
		const csv = await tableIn(file.name, new Uint8Array(await file.arrayBuffer()), ({ buffer }) =>
			readExcel(buffer),
		).catch(() => undefined);
		take(csv ?? "", file.name);
	};
	return (
		<div className="space-y-4">
			{/* biome-ignore lint/a11y/noStaticElementInteractions: a file is also chosen with the button in it */}
			<div
				className={cn(
					"flex flex-col items-center gap-3 rounded-lg border border-input border-dashed bg-muted/40 px-4 py-8 transition-colors",
					over && "border-ring bg-muted",
				)}
				onDragLeave={() => setOver(false)}
				onDragOver={(event: DragEvent) => {
					if (!event.dataTransfer.types.includes("Files")) return;
					event.preventDefault();
					setOver(true);
				}}
				onDrop={(event: DragEvent) => {
					event.preventDefault();
					setOver(false);
					void read(event.dataTransfer.files[0]);
				}}
			>
				<FileSpreadsheet className="size-7 text-muted-foreground" />
				<span className="font-medium">{t("import.drop")}</span>
				<Button onClick={() => input.current?.click()} size="sm" variant="outline">
					{t("import.choose")}
				</Button>
				<input
					accept={cards ? TABLE_FILES : TABLE_FILES.replace(",.vcf", "")}
					aria-label={t("import.choose")}
					className="hidden"
					onChange={(event) => {
						const [file] = event.target.files ?? [];
						event.target.value = "";
						void read(file);
					}}
					ref={input}
					type="file"
				/>
			</div>
			<Textarea
				aria-label={t("import.paste")}
				className="max-h-40 min-h-20 whitespace-pre font-mono text-xs"
				onChange={(event) => setText(event.target.value)}
				placeholder={t("import.paste")}
				value={text}
			/>
			<p className="text-muted-foreground text-xs leading-relaxed">
				{t("import.knows", {
					fields: Object.values(takes.fields)
						.map(({ label }) => label[language()])
						.join(", "),
				})}
			</p>
			{text.trim() === "" ? null : (
				<DialogFooter>
					<Button onClick={() => take(text, t("import.paste"))}>{t("import.next")}</Button>
				</DialogFooter>
			)}
		</div>
	);
}

function Match({
	app,
	takes,
	forAll,
	names,
	rows,
	onBack,
	onDone,
}: Props & { readonly rows: Rows; readonly onBack: () => void; readonly onDone: () => void }) {
	const { t } = useTranslation("common");
	const says = (words: Words) => words[language()];
	const [head = [], ...lines] = rows;
	const [columns, setColumns] = useState<Columns>(() => takes.columnsOf(head));
	const [all, setAll] = useState(NONE);
	const [running, setRunning] = useState(false);
	const forAllId = useId();
	const ready = takes.ready(columns);
	const { table, at } = useMemo(() => onlyColumns(rows, columns), [rows, columns]);
	const tooLarge = new Blob([JSON.stringify(table)]).size > LETTERS_MAX;
	const input = {
		table,
		columns: JSON.stringify(columns),
		...(forAll === undefined || all === NONE ? {} : { [forAll.input]: all }),
		...(names ? { people: JSON.stringify(Object.fromEntries(people().map(({ id, name }) => [name, id]))) } : {}),
	};
	const { data: outcome, error } = useQuery({
		queryKey: ["import", app, input],
		enabled: ready && !tooLarge && !running,
		gcTime: 0,
		retry: false,
		queryFn: ({ signal }) => records().look<Outcome>("import_table", input, signal),
	});
	const count = outcome === undefined ? 0 : outcome.made + outcome.filled;

	const assign = (column: string, field: string) =>
		setColumns((now) => {
			// Each field has one column: the one chosen last.
			const kept = Object.entries(now).filter(([name, one]) => name !== column && one !== field);
			return Object.fromEntries(field === NONE ? kept : [...kept, [column, field]]);
		});
	const run = async () => {
		setRunning(true);
		const done = await told(writable(app).act("import_table", undefined, input));
		setRunning(false);
		if (done === undefined) return;
		toast.success(t("import.done", { count }), {
			action: { label: t("import.undo"), onClick: () => void told(writable(app).undo(done.set)) },
		});
		onDone();
	};
	return (
		<div className="space-y-4">
			<div className="max-h-[45vh] overflow-y-auto rounded-lg border border-border-soft">
				<table className="w-full table-fixed text-sm">
					<thead className="sticky top-0 bg-popover text-left text-muted-foreground text-xs">
						<tr className="border-border-soft border-b">
							<th className="w-[30%] px-3 py-2 font-medium">{t("import.column")}</th>
							<th className="px-3 py-2 font-medium max-sm:hidden">{t("import.example")}</th>
							<th className="w-52 px-3 py-2 font-medium max-sm:w-[55%]">{t("import.field")}</th>
						</tr>
					</thead>
					<tbody className="divide-y divide-border-soft">
						{head.map((name, index) => (
							<tr key={name}>
								<td className="truncate px-3 py-1.5 font-medium" title={name}>
									{name}
								</td>
								<td className="truncate px-3 py-1.5 text-muted-foreground max-sm:hidden">
									{lines
										.map((line) => line[index])
										.filter(Boolean)
										.slice(0, 3)
										.join(" · ")}
								</td>
								<td className="px-3 py-1.5">
									<Select onValueChange={(field) => assign(name, String(field))} value={columns[name] ?? NONE}>
										<SelectTrigger
											aria-label={`${name}: ${t("import.field")}`}
											className={cn("h-8 w-full", columns[name] === undefined && "text-muted-foreground")}
										>
											<SelectValue />
										</SelectTrigger>
										<SelectContent>
											<SelectItem value={NONE}>{t("import.leave")}</SelectItem>
											{Object.entries(takes.fields).map(([field, { label }]) => (
												<SelectItem key={field} value={field}>
													{says(label)}
												</SelectItem>
											))}
										</SelectContent>
									</Select>
								</td>
							</tr>
						))}
					</tbody>
				</table>
			</div>
			{forAll === undefined ? null : (
				<div className="flex items-center gap-3">
					<label className="text-muted-foreground" htmlFor={forAllId}>
						{forAll.label}
					</label>
					<Select onValueChange={(value) => setAll(String(value))} value={all}>
						<SelectTrigger className="h-8 w-44" id={forAllId}>
							<SelectValue />
						</SelectTrigger>
						<SelectContent>
							<SelectItem value={NONE}>{forAll.none}</SelectItem>
							{forAll.options.map(({ value, label }) => (
								<SelectItem key={value} value={value}>
									{label}
								</SelectItem>
							))}
						</SelectContent>
					</Select>
				</div>
			)}
			<div aria-live="polite" className="min-h-10 space-y-1.5">
				{!ready ? (
					<p>{says(takes.needs)}</p>
				) : tooLarge ? (
					<p>{t("import.tooLarge")}</p>
				) : error ? (
					<p className="text-destructive">{error.message}</p>
				) : outcome === undefined ? (
					<p className="text-muted-foreground">{t("import.checking")}</p>
				) : (
					<Told lineOf={(line) => (at[line - 2] ?? 0) + 1} outcome={outcome} takes={takes} />
				)}
			</div>
			<DialogFooter>
				<Button onClick={onBack} variant="outline">
					{t("import.back")}
				</Button>
				<Button disabled={!ready || tooLarge || running || count === 0} onClick={() => void run()}>
					{running ? <Loader2 className="size-4 animate-spin" /> : null}
					{count === 0 ? t("import.run") : t("import.runCount", { count })}
				</Button>
			</DialogFooter>
		</div>
	);
}

/** What would come, before anything is written. */
function Told({
	outcome: { made, filled, there, left, unknown },
	takes,
	lineOf,
}: {
	readonly outcome: Outcome;
	readonly takes: TableImport;
	readonly lineOf: (line: number) => number;
}) {
	const { t } = useTranslation("common");
	const says = (words: Words | undefined) => words?.[language()] ?? "";
	const some = (all: readonly string[], most: number, between: string) =>
		[...all.slice(0, most), ...(all.length > most ? [t("import.more", { count: all.length - most })] : [])].join(
			between,
		);
	return (
		<>
			<p className="font-medium">
				{made + filled === 0
					? t("import.nothing")
					: [
							...(made > 0 ? [t("import.made", { count: made })] : []),
							...(filled > 0 ? [t("import.filled", { count: filled })] : []),
						].join(" · ")}
				{there > 0 ? (
					<span className="font-normal text-muted-foreground"> · {t("import.there", { count: there })}</span>
				) : null}
			</p>
			{Object.entries(unknown).map(([field, names]) => (
				<p className="text-muted-foreground" key={field}>
					{t("import.unknown", {
						field: says(takes.fields[field]?.label),
						what: says(takes.fields[field]?.unknown),
						names: some(names, 5, ", "),
					})}
				</p>
			))}
			{left.length > 0 ? (
				<p className="text-muted-foreground">
					{t("import.left", { count: left.length })}:{" "}
					{some(
						left.map(({ line, why }) => t("import.line", { line: lineOf(line), why: says(why) })),
						3,
						" · ",
					)}
				</p>
			) : null}
		</>
	);
}
