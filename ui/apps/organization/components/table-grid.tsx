// A table's columns and rows, every cell changed where it stands.

import { ArrowDown, ArrowUp, ChevronDown, Download, Plus, Trash2 } from "lucide-react";
import { type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import type { PlainRow } from "../../../../kit/define.ts";
import { toCsv } from "../../../../logic/csv.ts";
import { type Cell, type Column, type ColumnType, columnsOf, fits, type Row } from "../../../../logic/tables.ts";
import { useTranslation } from "../../../platform/i18n.ts";
import { save, told, useAdding, useRows } from "../../../platform/lists.ts";
import { LiveText } from "../../../platform/live-text.tsx";
import { showsField, showsRecord } from "../../../platform/point.ts";
import { records } from "../../../platform/records.ts";
import { RemoveButton } from "../../../platform/remove-button.tsx";
import { Button } from "../../../ui-core/components/ui/button.tsx";
import { Input } from "../../../ui-core/components/ui/input.tsx";
import { Popover, PopoverContent, PopoverTrigger } from "../../../ui-core/components/ui/popover.tsx";
import { cn } from "../../../ui-core/utils.ts";

const SHOWN = 100;
const TYPES: ColumnType[] = ["text", "number", "date", "choice", "bool"];
const FIELD =
	"block w-full min-w-24 rounded-md bg-transparent px-2 py-1.5 text-sm outline-none transition-colors enabled:hover:bg-muted focus:bg-background focus:ring-2 focus:ring-ring/40";

/** The columns and rows of the table `id`, whose parts name it in their field `of`. */
export function TableGrid({
	id,
	of: field,
	name,
	head,
	actions,
	readOnly = false,
}: {
	readonly id: string;
	readonly of: string;
	/** What it is saved as. */
	readonly name: string;
	readonly head?: ReactNode;
	readonly actions?: ReactNode;
	/** Its cells are written elsewhere. */
	readonly readOnly?: boolean;
}) {
	const { t } = useTranslation("organization");
	const of = useMemo(() => [{ field, is: "equal" as const, value: id }], [field, id]);
	const { rows: columnRows } = useRows("column", of);
	const { rows: stored } = useRows("row", of);
	const columns = useMemo(() => columnsOf(columnRows), [columnRows]);
	const rows = useMemo(() => stored.map((row) => rowOf(columns, row)), [stored, columns]);
	const column = useAdding("column");
	const row = useAdding("row");
	const [search, setSearch] = useState("");
	const [sort, setSort] = useState("");
	const [shown, setShown] = useState(SHOWN);
	const found = useMemo(() => {
		const by = columns.some(({ name }) => name === sort.replace(/^-/, "")) ? sort : "";
		return fits(columns, rows, { search, where: {}, sort: by });
	}, [columns, rows, search, sort]);
	const put = (cells: Record<string, Cell>, of?: string) =>
		told(
			records().act("put_rows", id, {
				rows: JSON.stringify([{ ...cells, ...(of === undefined ? {} : { id: of }) }]),
			}),
		);
	return (
		<div className="space-y-4">
			<div className="flex flex-wrap items-end gap-3">
				{head}
				<div className="ml-auto flex items-center gap-2">
					<Input
						aria-label={t("data.search")}
						className="w-56"
						onChange={(event) => setSearch(event.target.value)}
						placeholder={t("data.search")}
						type="search"
						value={search}
					/>
					<Button
						onClick={() =>
							save(new Blob([`\uFEFF${toCsv(columns, found)}`], { type: "text/csv" }), `${name}.csv`)
						}
						variant="outline"
					>
						<Download className="size-4" />
						CSV
					</Button>
					{actions}
				</div>
			</div>
			<fieldset className="contents" disabled={readOnly}>
				<div className="ui-card-elevated overflow-x-auto">
					<table className="w-full border-collapse">
						<thead>
							<tr className="border-border-soft border-b">
								{columns.map((one) => (
									<th className="p-1 text-left align-middle" key={one.id} {...showsRecord("column", one.id)}>
										<ColumnHead
											column={one}
											fresh={one.id === column.fresh}
											onRemove={() => void column.remove(one.id)}
											onSet={(values) => void column.set(one.id, values)}
											onSort={setSort}
											sort={sort}
										/>
									</th>
								))}
								<th className="w-10 p-1">
									{readOnly ? null : (
										<Button
											aria-label={t("data.addColumn")}
											onClick={() => {
												const names = new Set(columns.map(({ name }) => name));
												let n = columns.length + 1;
												while (names.has(`${t("data.column")} ${n}`)) n++;
												void column.add({ [field]: id, name: `${t("data.column")} ${n}` });
											}}
											size="icon"
											title={t("data.addColumn")}
											variant="ghost"
										>
											<Plus className="size-4" />
										</Button>
									)}
								</th>
							</tr>
						</thead>
						<tbody className="divide-y divide-border-soft">
							{found.slice(0, shown).map(({ id: at, cells }) => (
								<tr className="group/one" key={at} {...showsRecord("row", at!)}>
									{columns.map((one) => (
										<td className="p-1 align-top" key={one.id}>
											<CellField
												column={one}
												onSave={async (value) => (await put({ [one.name]: value }, at)) !== undefined}
												value={cells[one.name] ?? null}
											/>
										</td>
									))}
									<td className="p-1">
										{readOnly ? null : <RemoveButton onClick={() => void row.remove(at!)} />}
									</td>
								</tr>
							))}
						</tbody>
					</table>
				</div>
			</fieldset>
			<div className="flex items-center gap-3">
				{readOnly ? null : (
					<Button onClick={() => void put({})} size="sm" variant="ghost">
						<Plus className="size-3.5" />
						{t("data.addRow")}
					</Button>
				)}
				{found.length > shown ? (
					<Button onClick={() => setShown(shown + 5 * SHOWN)} size="sm" variant="outline">
						{t("data.more")}
					</Button>
				) : null}
				<span className="ml-auto text-muted-foreground text-xs tabular-nums">
					{t("data.rows", { count: found.length })}
				</span>
			</div>
		</div>
	);
}

const rowOf = (columns: readonly Column[], row: PlainRow): Row => {
	const cells = JSON.parse(String(row.cells ?? "{}")) as Record<string, Cell>;
	return { id: row.id, cells: Object.fromEntries(columns.map(({ id, name }) => [name, cells[id] ?? null])) };
};

function ColumnHead({
	column,
	fresh,
	sort,
	onSort,
	onSet,
	onRemove,
}: {
	readonly column: Column;
	readonly fresh: boolean;
	readonly sort: string;
	readonly onSort: (sort: string) => void;
	readonly onSet: (values: Record<string, string | null>) => void;
	readonly onRemove: () => void;
}) {
	const { t } = useTranslation("organization");
	const down = sort === `-${column.name}`;
	const Sorted = down ? ArrowDown : ArrowUp;
	return (
		<div className="flex items-center gap-0.5">
			<LiveText
				autoFocus={fresh}
				className="min-w-24 font-medium text-muted-foreground text-xs"
				entity="column"
				field="name"
				fits={(value) => value.trim() !== ""}
				id={column.id}
				label={t("data.columnName")}
				value={column.name}
			/>
			{column.unit ? <span className="font-normal text-muted-foreground text-xs">{column.unit}</span> : null}
			{down || sort === column.name ? <Sorted className="size-3.5 shrink-0 text-primary" /> : null}
			<Popover>
				<PopoverTrigger asChild>
					<Button
						aria-label={t("data.columnMenu", { name: column.name })}
						className="size-6"
						size="icon"
						variant="ghost"
					>
						<ChevronDown className="size-3.5" />
					</Button>
				</PopoverTrigger>
				<PopoverContent align="end" className="w-64 space-y-3 p-3" {...showsRecord("column", column.id)}>
					<div className="flex gap-2">
						<Button className="flex-1" onClick={() => onSort(column.name)} size="sm" variant="outline">
							<ArrowUp className="size-3.5" />
							{t("data.up")}
						</Button>
						<Button className="flex-1" onClick={() => onSort(`-${column.name}`)} size="sm" variant="outline">
							<ArrowDown className="size-3.5" />
							{t("data.down")}
						</Button>
					</div>
					<div className="flex flex-wrap gap-1" {...showsField("type")}>
						{TYPES.map((type) => (
							<Button
								aria-pressed={type === column.type}
								key={type}
								onClick={() => onSet({ type })}
								size="sm"
								variant={type === column.type ? "default" : "outline"}
							>
								{t(`data.types.${type}`)}
							</Button>
						))}
					</div>
					{column.type === "number" ? (
						<LiveText
							className="text-sm"
							entity="column"
							field="unit"
							id={column.id}
							label={t("data.unit")}
							value={column.unit}
						/>
					) : null}
					{column.type === "choice" ? (
						<LiveText
							className="text-sm"
							entity="column"
							field="options"
							id={column.id}
							label={t("data.options")}
							long
							value={column.options.join("\n")}
						/>
					) : null}
					<Button className="w-full text-destructive" onClick={onRemove} size="sm" variant="ghost">
						<Trash2 className="size-3.5" />
						{t("data.removeColumn")}
					</Button>
				</PopoverContent>
			</Popover>
		</div>
	);
}

/** One cell: what is typed is saved when the person leaves it. */
function CellField({
	column,
	value,
	onSave,
}: {
	readonly column: Column;
	readonly value: Cell;
	readonly onSave: (value: Cell) => Promise<boolean>;
}) {
	const stored = shownIn(column, value);
	const [draft, setDraft] = useState(stored);
	const [wrong, setWrong] = useState(false);
	const typing = useRef(false);
	// What is kept shows, another's change too, unless something is typed here: that stays until it is saved.
	useEffect(() => {
		if (!typing.current) setDraft(stored);
	}, [stored]);
	const edit = (text: string) => {
		typing.current = true;
		setDraft(text);
	};
	const undo = () => {
		typing.current = false;
		setWrong(false);
		setDraft(stored);
	};
	const keep = async (next: Cell) => {
		if (shownIn(column, next) === stored) return undo();
		typing.current = false;
		const kept = await onSave(next);
		typing.current ||= !kept;
		setWrong(!kept);
	};
	if (column.type === "bool")
		return (
			<input
				aria-label={column.name}
				checked={value === true}
				className="mx-2 my-2 size-4 accent-primary"
				onChange={(event) => void keep(event.target.checked)}
				type="checkbox"
			/>
		);
	if (column.type === "choice")
		return (
			<select
				aria-label={column.name}
				className={FIELD}
				onChange={(event) => void keep(event.target.value || null)}
				value={String(value ?? "")}
			>
				<option value="" />
				{column.options.map((option) => (
					<option key={option}>{option}</option>
				))}
			</select>
		);
	const shared = {
		"aria-invalid": wrong,
		"aria-label": column.name,
		onBlur: () => void keep(draft.trim() === "" ? null : draft),
		value: draft,
	};
	const look = cn(FIELD, wrong && "ring-2 ring-destructive");
	return column.type === "text" ? (
		<textarea
			{...shared}
			className={cn(look, "field-sizing-content max-h-60 min-w-40 resize-none")}
			onChange={(event) => edit(event.target.value)}
			onKeyDown={(event) => {
				if (event.key === "Escape") undo();
				if (event.key === "Enter" && !event.shiftKey) {
					event.preventDefault();
					event.currentTarget.blur();
				}
			}}
			rows={1}
		/>
	) : (
		<input
			{...shared}
			className={cn(look, column.type === "number" && "text-right tabular-nums")}
			inputMode={column.type === "number" ? "decimal" : undefined}
			onChange={(event) => edit(event.target.value)}
			onKeyDown={(event) => {
				if (event.key === "Enter") event.currentTarget.blur();
				if (event.key === "Escape") undo();
			}}
			type={column.type === "date" ? "date" : "text"}
		/>
	);
}

const shownIn = (column: Column, value: Cell) =>
	value === null ? "" : column.type === "number" ? String(value).replace(".", ",") : String(value);
