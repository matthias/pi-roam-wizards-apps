// "Add": the ways into Knowledge on the left, the one picked on the right. What is added goes into the folder it was
// opened in.

import {
	ArrowRight,
	FileText,
	FolderSync,
	FolderUp,
	Globe,
	Loader2,
	type LucideIcon,
	Sparkles,
	Table2,
	Upload,
} from "lucide-react";
import { type FormEvent, type ReactNode, useRef, useState } from "react";
import { useChatsHere } from "../../platform/ask.tsx";
import { useFoldersHere } from "../../platform/folders.ts";
import { useTranslation } from "../../platform/i18n.ts";
import { told } from "../../platform/lists.ts";
import { records } from "../../platform/records.ts";
import { useNavigate } from "../../platform/router.tsx";
import { Button } from "../../ui-core/components/ui/button.tsx";
import { Dialog, DialogContent, DialogTitle } from "../../ui-core/components/ui/dialog.tsx";
import { Input } from "../../ui-core/components/ui/input.tsx";
import { Textarea } from "../../ui-core/components/ui/textarea.tsx";
import { cn } from "../../ui-core/utils.ts";
import { addPage, addressOf, type Tree } from "./data.ts";
import { type Brought, broughtBy, broughtByDrop, useUpload } from "./upload.ts";

export type Way = "start" | "page" | "table" | "upload" | "website" | "folder";
const OWN: readonly (readonly [Way, LucideIcon])[] = [
	["page", FileText],
	["table", Table2],
	["upload", Upload],
];
const SOURCES: readonly (readonly [Way, LucideIcon])[] = [
	["website", Globe],
	["folder", FolderSync],
];

export function AddDialog({
	start,
	parent,
	tree,
	onClose,
}: {
	readonly start: Way;
	readonly parent: string | null;
	readonly tree: Tree;
	readonly onClose: () => void;
}) {
	const { t } = useTranslation("knowledge");
	const navigate = useNavigate();
	const agent = useChatsHere()?.start !== undefined;
	const [way, setWay] = useState<Way>(start === "start" && !agent ? "upload" : start);
	const upload = useUpload();
	const [over, setOver] = useState(false);
	const open = (page: string | undefined) => {
		if (page === undefined) return;
		onClose();
		navigate(addressOf(page));
	};
	const take = async (files: Promise<Brought[]> | Brought[]) => {
		setWay("upload");
		const page = await upload.take(files, parent);
		if (page === undefined) return;
		if ((await files).length === 1) open(page);
		else onClose();
	};
	const entry = ([one, Icon]: readonly [Way, LucideIcon]) => (
		<button
			aria-current={way === one ? "true" : undefined}
			className={cn(
				"flex h-9 shrink-0 items-center gap-2.5 rounded-md px-2.5 text-left text-sm transition-colors",
				way === one ? "bg-card font-medium shadow-sm" : "text-muted-foreground hover:text-foreground",
			)}
			key={one}
			onClick={() => setWay(one)}
			type="button"
		>
			<Icon className="size-4 shrink-0" />
			{t(`add.${one}`)}
		</button>
	);
	const group = (label: string) => (
		<p className="px-2.5 pt-4 pb-1 font-medium text-muted-foreground text-xs max-sm:hidden">{label}</p>
	);
	const into = parent === null ? undefined : tree.get(parent)?.title;
	return (
		<Dialog onOpenChange={(now) => !now && onClose()} open>
			<DialogContent
				className={cn(
					"flex h-[min(34rem,calc(100dvh-2rem))] gap-0 overflow-hidden p-0 max-sm:flex-col sm:max-w-3xl",
					over && "ring-2 ring-ring",
				)}
				onDragLeave={() => setOver(false)}
				onDragOver={(event) => {
					if (!event.dataTransfer.types.includes("Files")) return;
					event.preventDefault();
					event.stopPropagation();
					setOver(true);
				}}
				onDrop={(event) => {
					event.preventDefault();
					event.stopPropagation();
					setOver(false);
					void take(broughtByDrop(event.dataTransfer));
				}}
			>
				<nav className="flex w-52 shrink-0 flex-col gap-0.5 overflow-auto bg-muted p-2.5 max-sm:mr-14 max-sm:w-auto max-sm:flex-row max-sm:rounded-br-lg">
					{agent ? entry(["start", Sparkles]) : null}
					{group(t("add.own"))}
					{OWN.map(entry)}
					{group(t("add.sources"))}
					{SOURCES.map(entry)}
				</nav>
				<div className="flex min-h-0 min-w-0 flex-1 flex-col gap-5 overflow-y-auto p-6">
					<div className="pr-8">
						<DialogTitle className="font-heading font-semibold text-lg leading-tight">
							{t(way === "start" ? "add.startTitle" : `add.${way}`)}
						</DialogTitle>
						<p className="mt-1 text-muted-foreground text-sm">
							{t(`add.hints.${way}`)}
							{into === undefined ? null : ` ${t("add.into", { title: into })}`}
						</p>
					</div>
					{way === "start" ? (
						<AskAgent onSent={onClose} parent={parent} />
					) : way === "page" || way === "table" ? (
						<Named
							button={t("add.create")}
							key={way}
							label={t("pageTitle")}
							onDone={async (title) =>
								open(
									way === "page"
										? await addPage({ title, parent_id: parent })
										: (
												await told(
													records().act("make_table", undefined, {
														title,
														parent,
														columns: JSON.stringify([{ name: t("add.firstColumn") }]),
														rows: "[{}]",
													}),
												)
											)?.id,
								)
							}
						/>
					) : way === "upload" ? (
						<UploadBox left={upload.left} onFiles={(files) => void take(files)} />
					) : way === "website" ? (
						<Named
							button={t("add.addSource")}
							key="website"
							label={t("add.address")}
							onDone={async (address) => open(await addSource({ address, parent }))}
							placeholder="www.mueller.at"
						/>
					) : (
						<ChooseFolder
							onChosen={async (machine, address) => open(await addSource({ address, machine, parent }))}
						/>
					)}
				</div>
			</DialogContent>
		</Dialog>
	);
}

/** Adds a source and has it read; the folder it fills, before it is read. */
async function addSource(input: {
	readonly address: string;
	readonly machine?: string;
	readonly parent: string | null;
}): Promise<string | undefined> {
	const made = await told(records().act("add_source", undefined, input));
	if (made === undefined) return undefined;
	// What goes wrong stands on the source; the timer may be reading it already.
	void records()
		.act("refresh_source", made.id)
		.catch(() => {});
	const source = await told(records().record("source", made.id));
	return source == null ? undefined : String(source.row.page_id);
}

function Named({
	label,
	button,
	placeholder,
	onDone,
}: {
	readonly label: string;
	readonly button: string;
	readonly placeholder?: string;
	readonly onDone: (text: string) => Promise<unknown>;
}) {
	const [text, setText] = useState("");
	const [busy, setBusy] = useState(false);
	const send = async (event: FormEvent) => {
		event.preventDefault();
		if (text.trim() === "" || busy) return;
		setBusy(true);
		await onDone(text.trim());
		setBusy(false);
	};
	return (
		<form className="space-y-2" onSubmit={(event) => void send(event)}>
			<label className="font-medium text-sm" htmlFor="knowledge-add">
				{label}
			</label>
			<div className="flex gap-2">
				<Input
					autoCapitalize={placeholder === undefined ? undefined : "none"}
					autoFocus
					className="h-10"
					id="knowledge-add"
					maxLength={300}
					onChange={(event) => setText(event.target.value)}
					placeholder={placeholder}
					value={text}
				/>
				<Button className="h-10" disabled={busy || text.trim() === ""} type="submit">
					{busy ? <Loader2 className="size-4 animate-spin" /> : null}
					{button}
				</Button>
			</div>
		</form>
	);
}

function UploadBox({ left, onFiles }: { readonly left: number; readonly onFiles: (files: Brought[]) => void }) {
	const { t } = useTranslation("knowledge");
	const files = useRef<HTMLInputElement>(null);
	const folder = useRef<HTMLInputElement>(null);
	const field = (ref: typeof files, label: string, more: object): ReactNode => (
		<input
			aria-label={label}
			className="hidden"
			multiple
			onChange={(event) => {
				const brought = broughtBy(event.target.files ?? []);
				event.target.value = "";
				onFiles(brought);
			}}
			ref={ref}
			type="file"
			{...more}
		/>
	);
	return (
		<div className="flex flex-1 flex-col items-center justify-center gap-4 rounded-lg border border-input border-dashed p-6 text-center">
			{left > 0 ? (
				<p className="flex items-center gap-2 text-sm" role="status">
					<Loader2 className="size-4 animate-spin" />
					{t("reading", { count: left })}
				</p>
			) : (
				<>
					<Upload className="size-6 text-muted-foreground" />
					<p className="text-muted-foreground text-sm">{t("upload.drop")}</p>
					<div className="flex gap-2">
						<Button onClick={() => files.current?.click()} variant="outline">
							<FileText className="size-4" />
							{t("upload.files")}
						</Button>
						<Button onClick={() => folder.current?.click()} variant="outline">
							<FolderUp className="size-4" />
							{t("upload.folder")}
						</Button>
					</div>
				</>
			)}
			{field(files, t("upload.files"), {})}
			{field(folder, t("upload.folder"), { webkitdirectory: "" })}
		</div>
	);
}

function ChooseFolder({ onChosen }: { readonly onChosen: (machine: string, path: string) => Promise<unknown> }) {
	const { t } = useTranslation("knowledge");
	const here = useFoldersHere();
	const [chosen, setChosen] = useState<string>();
	const [busy, setBusy] = useState(false);
	const machine = here?.machines.find(({ id }) => id === chosen) ?? here?.machines[0];
	if (here === undefined || machine === undefined)
		return <p className="text-muted-foreground text-sm">{t("add.noMachine")}</p>;
	const { Picker } = here;
	return (
		<div className="flex min-h-0 flex-1 flex-col gap-3">
			{here.machines.length > 1 ? (
				<select
					aria-label={t("add.machine")}
					className="h-9 rounded-lg border border-input bg-background px-2 text-sm"
					onChange={(event) => setChosen(event.target.value)}
					value={machine.id}
				>
					{here.machines.map(({ id, name }) => (
						<option key={id} value={id}>
							{name}
						</option>
					))}
				</select>
			) : null}
			<fieldset className="min-h-0 flex-1 overflow-y-auto" disabled={busy}>
				<Picker
					key={machine.id}
					machine={machine.id}
					onPick={async (path) => {
						setBusy(true);
						await onChosen(machine.id, path);
						setBusy(false);
					}}
				/>
			</fieldset>
		</div>
	);
}

/** What someone wants to know in here, said to an agent. */
export function AskAgent({ parent, onSent }: { readonly parent: string | null; readonly onSent?: () => void }) {
	const { t } = useTranslation("knowledge");
	const chats = useChatsHere();
	const [text, setText] = useState("");
	const [busy, setBusy] = useState(false);
	const start = chats?.start;
	if (chats === undefined || start === undefined) return null;
	const send = async (said: string) => {
		if (said.trim() === "" || busy) return;
		setBusy(true);
		await told(
			(async () => {
				const chat = await start(said.trim().slice(0, 60));
				const at = parent === null ? [] : [{ entity: "page", id: parent }];
				await chats.send(chat, { at, text: t("add.prompt", { text: said.trim() }) }, crypto.randomUUID());
				onSent?.();
				chats.open(chat);
			})(),
		);
		setBusy(false);
	};
	return (
		<form
			className="space-y-3"
			onSubmit={(event) => {
				event.preventDefault();
				void send(text);
			}}
		>
			<Textarea
				aria-label={t("add.startTitle")}
				className="min-h-24 bg-background"
				maxLength={4_000}
				onChange={(event) => setText(event.target.value)}
				onKeyDown={(event) => {
					if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return;
					event.preventDefault();
					void send(text);
				}}
				placeholder={t("add.startExample")}
				value={text}
			/>
			<div className="flex flex-wrap items-center gap-1.5">
				{(["one", "two", "three"] as const).map((name) => (
					<Button
						className="h-auto max-w-full shrink whitespace-normal py-1.5 text-left"
						key={name}
						onClick={() => setText(t(`add.ideas.${name}`))}
						size="sm"
						type="button"
						variant="outline"
					>
						{t(`add.ideas.${name}`)}
					</Button>
				))}
				<Button className="ml-auto" disabled={busy || text.trim() === ""} type="submit">
					{busy ? <Loader2 className="size-4 animate-spin" /> : null}
					{t("add.send")}
					<ArrowRight className="size-4" />
				</Button>
			</div>
		</form>
	);
}
