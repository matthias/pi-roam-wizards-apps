import { Download, FileText, ImagePlus, Images, ListChecks, Music, Plus, Upload, Video } from "lucide-react";
import { useRef, useState } from "react";
import type { PlainRow } from "../../../../kit/define.ts";
import { isEditable } from "../../../platform/editable.tsx";
import { useTranslation } from "../../../platform/i18n.ts";
import { download, titleOf, told, useAdding, useKeptFile, useRows } from "../../../platform/lists.ts";
import { LiveText } from "../../../platform/live-text.tsx";
import { showsRecord } from "../../../platform/point.ts";
import { ONLY, records } from "../../../platform/records.ts";
import { RemoveButton } from "../../../platform/remove-button.tsx";
import { Button } from "../../../ui-core/components/ui/button.tsx";
import { cn } from "../../../ui-core/utils.ts";
import { AddMenu, Section, TILE } from "../components/section.tsx";
import { Rules, useRules } from "./rules.tsx";

type Taking = {
	readonly accept?: string;
	readonly multiple?: boolean;
	readonly onKept: (file: File, kept: { readonly id: string; readonly text?: string | undefined }) => Promise<unknown>;
};

/** Keeps each of `files` for a record to name. */
const keepAll = async (files: readonly File[], onKept: Taking["onKept"]) => {
	for (const file of files)
		await told(
			records()
				.keep(file)
				.then((kept) => onKept(file, kept)),
		);
};

/** A hidden field that takes files, and what opens it. */
function usePicker(
	label: string,
	onPicked: (files: File[]) => void,
	{ accept, multiple = false }: Omit<Taking, "onKept">,
) {
	const input = useRef<HTMLInputElement>(null);
	return {
		pick: () => input.current?.click(),
		field: (
			<input
				accept={accept}
				aria-label={label}
				className="hidden"
				multiple={multiple}
				onChange={(event) => {
					const files = [...(event.target.files ?? [])];
					event.target.value = "";
					if (files.length > 0) onPicked(files);
				}}
				ref={input}
				type="file"
			/>
		),
	};
}

/** A button that takes files, and keeps each. */
export function UploadButton({ label, onKept, ...taking }: Taking & { readonly label: string }) {
	const { pick, field } = usePicker(label, (files) => void keepAll(files, onKept), taking);
	return (
		<>
			<Button onClick={pick} size="sm" variant="outline">
				<Upload className="size-3.5" />
				{label}
			</Button>
			{field}
		</>
	);
}

/** An empty place that takes files: clicked, or with files dropped on it. */
function DropTile({
	label,
	hint,
	className,
	onPick,
	onFiles,
}: {
	readonly label: string;
	readonly hint?: string;
	readonly className?: string;
	readonly onPick: () => void;
	readonly onFiles: (files: File[]) => void;
}) {
	const [over, setOver] = useState(false);
	return (
		<button
			className={cn(
				"flex min-h-40 flex-col items-center justify-center gap-1.5 rounded-lg border border-input border-dashed p-4 text-center text-muted-foreground transition-colors enabled:hover:border-ring enabled:hover:text-foreground",
				over && "border-ring bg-muted text-foreground",
				className,
			)}
			onClick={onPick}
			onDragLeave={() => setOver(false)}
			onDragOver={(event) => {
				if (!isEditable("organization") || !event.dataTransfer.types.includes("Files")) return;
				event.preventDefault();
				setOver(true);
			}}
			onDrop={(event) => {
				if (!isEditable("organization")) return;
				event.preventDefault();
				setOver(false);
				onFiles([...event.dataTransfer.files]);
			}}
			type="button"
		>
			<Upload className="size-5" />
			<span className="font-medium text-sm">{label}</span>
			{hint === undefined ? null : <span className="max-w-md text-xs">{hint}</span>}
		</button>
	);
}

/** `logo.svg (image/svg+xml, 4 KB)`. */
const typeOf = (row: PlainRow) => /\(([^,)]+),[^)]*\)$/.exec(String(row.file_title ?? ""))?.[1] ?? "";

export function Preview({ entity, row }: { readonly entity: "logo" | "asset"; readonly row: PlainRow }) {
	const type = typeOf(row);
	const picture = type.startsWith("image/");
	const url = useKeptFile(entity, row.id, "file", picture ? row.file : undefined);
	if (picture)
		return url === undefined ? null : <img alt={String(row.title)} className="size-full object-contain" src={url} />;
	const Icon = type.startsWith("video/") ? Video : type.startsWith("audio/") ? Music : FileText;
	return (
		<div className="flex flex-col items-center gap-1 text-muted-foreground">
			<Icon className="size-7" />
			<span className="max-w-full truncate text-xs">{String(row.file_title ?? "").replace(/ \([^)]*\)$/, "")}</span>
		</div>
	);
}

function FileCard({
	entity,
	row,
	onRemove,
}: {
	readonly entity: "logo" | "asset";
	readonly row: PlainRow;
	readonly onRemove: () => void;
}) {
	const { t } = useTranslation("organization");
	const words = (field: string, label: string, className = "text-muted-foreground text-xs") => (
		<LiveText
			className={className}
			entity={entity}
			field={field}
			id={row.id}
			label={label}
			long={field === "note"}
			value={String(row[field] ?? "")}
			{...(field === "title" ? { fits: (value: string) => value.trim() !== "" } : {})}
		/>
	);
	return (
		<div className={TILE} {...showsRecord(entity, row.id)}>
			<div className="grid h-32 place-items-center border-border-soft border-b p-4 [&>img]:max-h-24">
				<Preview entity={entity} row={row} />
			</div>
			<div className="space-y-0.5 p-2">
				{words("title", t("files.name"), "font-medium text-sm")}
				{words("note", entity === "logo" ? t("usedFor") : t("files.note"))}
				{entity === "asset" ? words("group_name", t("files.group")) : null}
			</div>
			<div className="absolute top-2 right-2 flex gap-1">
				<Button
					aria-label={t("files.download")}
					className="size-7 bg-card text-muted-foreground opacity-0 focus-visible:opacity-100 group-hover/one:opacity-100 pointer-coarse:opacity-100"
					onClick={() => void download(entity, row.id, "file")}
					size="icon"
					title={t("files.download")}
					variant="ghost"
				>
					<Download className="size-3.5" />
				</Button>
				<RemoveButton className="bg-card" onClick={onRemove} />
			</div>
		</div>
	);
}

const GRID = "grid grid-cols-[repeat(auto-fill,minmax(13rem,1fr))] gap-3";

/** The main logo, as documents carry it, and its variants. */
export function Logos({
	main,
	onMain,
}: {
	readonly main: string | null | undefined;
	readonly onMain: (file: File) => void;
}) {
	const { t } = useTranslation("organization");
	const { rows } = useRows("logo");
	const { add, remove } = useAdding("logo");
	const rules = useRules("logo");
	const takeMain = ([file]: File[]) => {
		if (file?.type.startsWith("image/")) onMain(file);
	};
	const takeVariants = (files: File[]) =>
		void keepAll(files, (file, { id }) => add({ title: titleOf(file.name), file: id }));
	const mainFile = usePicker(t("logos.main"), takeMain, { accept: "image/*" });
	const variants = usePicker(t("logos.add"), takeVariants, { accept: "image/*", multiple: true });
	return (
		<Section
			actions={
				<>
					{mainFile.field}
					{variants.field}
					<AddMenu
						things={[
							{ label: t(main ? "logos.changeMain" : "logos.addMain"), icon: ImagePlus, onAdd: mainFile.pick },
							{ label: t("logos.add"), icon: Images, onAdd: variants.pick },
							{ label: t("rules.text"), icon: ListChecks, onAdd: rules.addNew },
						]}
					/>
				</>
			}
			hint={t("logos.hint")}
			title={t("logos.title")}
		>
			<div className={GRID}>
				{main ? (
					<button
						className={cn(TILE, "text-left transition-colors enabled:hover:border-input")}
						onClick={mainFile.pick}
						type="button"
						{...showsRecord("profile", ONLY)}
					>
						<div className="grid h-32 place-items-center border-border-soft border-b p-4">
							<img alt={t("logos.main")} className="max-h-24 object-contain" src={main} />
						</div>
						<div className="space-y-0.5 px-4 py-3">
							<div className="font-medium text-sm">{t("logos.main")}</div>
							<div className="text-muted-foreground text-xs">{t("logos.mainHint")}</div>
						</div>
					</button>
				) : (
					<DropTile
						className={rows.length === 0 ? "col-span-full" : ""}
						hint={t("logos.empty")}
						label={t("logos.addMain")}
						onFiles={takeMain}
						onPick={mainFile.pick}
					/>
				)}
				{rows.map((row) => (
					<FileCard entity="logo" key={row.id} onRemove={() => void remove(row.id)} row={row} />
				))}
				{main ? <DropTile label={t("logos.add")} onFiles={takeVariants} onPick={variants.pick} /> : null}
			</div>
			<Rules rules={rules} />
		</Section>
	);
}

export function Assets() {
	const { t } = useTranslation("organization");
	const { rows } = useRows("asset");
	const { add, remove } = useAdding("asset");
	const groups = [...new Set(rows.map((row) => String(row.group_name ?? "")))].sort((a, b) => a.localeCompare(b));
	const take = (files: File[]) => void keepAll(files, (file, { id }) => add({ title: titleOf(file.name), file: id }));
	const { pick, field } = usePicker(t("files.add"), take, { multiple: true });
	return (
		<Section
			actions={
				<>
					{field}
					<Button onClick={pick} size="sm" variant="outline">
						<Plus className="size-4" />
						{t("add")}
					</Button>
				</>
			}
			hint={t("files.hint")}
			title={t("files.title")}
		>
			{groups.map((group) => (
				<div className="space-y-3" key={group}>
					{group === "" ? null : <h3 className="font-medium text-sm">{group}</h3>}
					<div className={GRID}>
						{rows
							.filter((row) => String(row.group_name ?? "") === group)
							.map((row) => (
								<FileCard entity="asset" key={row.id} onRemove={() => void remove(row.id)} row={row} />
							))}
					</div>
				</div>
			))}
			<DropTile
				className={cn("w-full", rows.length > 0 && "min-h-20")}
				label={t("files.add")}
				onFiles={take}
				onPick={pick}
				{...(rows.length === 0 ? { hint: t("files.empty") } : {})}
			/>
		</Section>
	);
}
