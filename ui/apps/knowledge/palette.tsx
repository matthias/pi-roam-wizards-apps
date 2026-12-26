// The search of Knowledge: what changed last until something is typed, then titles, then the passages that answer.

import { CircleHelp, CornerDownLeft, type LucideIcon, Search, Sparkles, TextQuote } from "lucide-react";
import { type KeyboardEvent, useEffect, useMemo, useRef, useState } from "react";
import { folded } from "../../../kit/define.ts";
import type { Passage } from "../../../logic/search.ts";
import { useChatsHere } from "../../platform/ask.tsx";
import { useTranslation } from "../../platform/i18n.ts";
import { told } from "../../platform/lists.ts";
import { keepPreviousData, useQuery } from "../../platform/query.ts";
import { records } from "../../platform/records.ts";
import { useNavigate } from "../../platform/router.tsx";
import { Dialog, DialogContent, DialogTitle } from "../../ui-core/components/ui/dialog.tsx";
import { cn } from "../../ui-core/utils.ts";
import { addressOf, byChange, HOME, iconOf, type Tree } from "./data.ts";

const PAUSE_MS = 200;
const RECENT = 8;
const TITLES = 5;

type Row = {
	readonly key: string;
	readonly icon: LucideIcon;
	readonly title: string;
	readonly where: string;
	readonly text?: string;
	readonly open: () => void;
};

export function Palette({ tree, onClose }: { readonly tree: Tree; readonly onClose: () => void }) {
	const { t } = useTranslation("knowledge");
	const navigate = useNavigate();
	const chats = useChatsHere();
	const input = useRef<HTMLInputElement>(null);
	const list = useRef<HTMLDivElement>(null);
	const [typed, setTyped] = useState("");
	const [question, setQuestion] = useState("");
	const [at, setAt] = useState(0);
	useEffect(() => {
		const timer = setTimeout(() => setQuestion(typed.trim()), PAUSE_MS);
		return () => clearTimeout(timer);
	}, [typed]);
	const { data: found } = useQuery({
		queryKey: ["knowledge", "search", question],
		enabled: question !== "",
		placeholderData: keepPreviousData,
		queryFn: ({ signal }) => records().look<Passage[]>("search", { question, limit: 12 }, signal),
	});
	const go = (to: string) => () => {
		onClose();
		navigate(to);
	};
	const words = folded(typed).split(/\s+/).filter(Boolean);
	const pages = useMemo(() => tree.items.toSorted(byChange), [tree]);
	const named = (
		words.length === 0
			? pages.slice(0, RECENT)
			: pages.filter(({ title }) => words.every((word) => folded(title).includes(word))).slice(0, TITLES)
	).map(
		(item): Row => ({
			key: item.id,
			icon: iconOf(item, tree),
			title: item.title,
			where: tree
				.above(item.id)
				.map(({ title }) => title)
				.join(" › "),
			open: go(addressOf(item.id)),
		}),
	);
	const passages = (words.length === 0 ? [] : (found ?? [])).map(
		(passage, nr): Row => ({
			key: `${passage.id} ${nr}`,
			icon: passage.kind === "page" ? TextQuote : CircleHelp,
			title: [...new Set([passage.title, passage.heading])].filter(Boolean).join(" — "),
			where: passage.path,
			text: passage.text,
			open: go(passage.kind === "page" ? addressOf(passage.id) : `${HOME}/questions`),
		}),
	);
	const rows = [...named, ...passages];
	const marked = Math.min(at, rows.length - 1);
	const start = chats?.start;
	const ask = async () => {
		const text = typed.trim();
		if (start === undefined || chats === undefined || text === "") return;
		onClose();
		await told(
			(async () => {
				const chat = await start(text.slice(0, 60));
				await chats.send(chat, { at: [], text: t("palette.prompt", { question: text }) }, crypto.randomUUID());
				chats.open(chat);
			})(),
		);
	};
	const onKeyDown = (event: KeyboardEvent) => {
		if (event.nativeEvent.isComposing) return;
		if (event.key === "ArrowDown" || event.key === "ArrowUp") {
			event.preventDefault();
			const next = Math.max(0, Math.min(rows.length - 1, marked + (event.key === "ArrowDown" ? 1 : -1)));
			setAt(next);
			list.current?.querySelector(`[data-row="${next}"]`)?.scrollIntoView({ block: "nearest" });
		} else if (event.key === "Enter") {
			event.preventDefault();
			if (event.metaKey || event.ctrlKey) void ask();
			else rows[marked]?.open();
		}
	};
	const group = (label: string, some: readonly Row[], from: number) =>
		some.length === 0 ? null : (
			<div>
				<p className="px-3 pt-3 pb-1 font-medium text-muted-foreground text-xs">{label}</p>
				{some.map(({ key, icon: Icon, title, where, text, open }, nr) => (
					<button
						aria-selected={from + nr === marked}
						className={cn(
							"flex w-full items-start gap-3 rounded-md px-3 py-2 text-left",
							from + nr === marked && "bg-muted",
						)}
						data-row={from + nr}
						key={key}
						onClick={open}
						onMouseMove={() => setAt(from + nr)}
						role="option"
						tabIndex={-1}
						type="button"
					>
						<Icon className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
						<span className="min-w-0 flex-1">
							<span className="flex min-w-0 items-baseline gap-2">
								<span className="truncate font-medium text-sm">{title}</span>
								<span className="min-w-0 flex-1 truncate text-muted-foreground text-xs">{where}</span>
							</span>
							{text === undefined ? null : (
								<span className="line-clamp-2 text-muted-foreground text-sm">{text}</span>
							)}
						</span>
					</button>
				))}
			</div>
		);
	return (
		<Dialog onOpenChange={(open) => !open && onClose()} open>
			<DialogContent
				className="top-[12vh] flex max-h-[70vh] translate-y-0 flex-col gap-0 overflow-hidden p-0 sm:max-w-2xl"
				initialFocus={input}
				showCloseButton={false}
			>
				<DialogTitle className="sr-only">{t("search")}</DialogTitle>
				<label className="flex h-12 shrink-0 items-center gap-3 border-border-soft border-b px-4">
					<Search className="size-4 text-muted-foreground" />
					<input
						aria-label={t("search")}
						className="min-w-0 flex-1 bg-transparent text-base outline-none"
						onChange={(event) => {
							setTyped(event.target.value);
							setAt(0);
						}}
						onKeyDown={onKeyDown}
						placeholder={t("searchLong")}
						ref={input}
						type="text"
						value={typed}
					/>
				</label>
				<div className="min-h-24 flex-1 overflow-y-auto p-2" ref={list} role="listbox">
					{group(t(words.length === 0 ? "recent" : "pages"), named, 0)}
					{group(t("palette.passages"), passages, named.length)}
					{rows.length === 0 && question === typed.trim() && (question === "" || found !== undefined) ? (
						<p className="p-6 text-center text-muted-foreground text-sm">{t("nothing")}</p>
					) : null}
				</div>
				<div className="flex h-10 shrink-0 items-center gap-4 border-border-soft border-t px-4 text-muted-foreground text-xs">
					<span className="flex items-center gap-1.5">
						<CornerDownLeft className="size-3.5" />
						{t("open")}
					</span>
					{start === undefined || typed.trim() === "" ? null : (
						<button
							className="ml-auto flex items-center gap-1.5 hover:text-foreground"
							onClick={() => void ask()}
							type="button"
						>
							<Sparkles className="size-3.5" />
							{t("palette.ask")}
							<kbd className="font-sans">{/Mac|iP/.test(navigator.platform) ? "⌘↵" : "Ctrl ↵"}</kbd>
						</button>
					)}
				</div>
			</DialogContent>
		</Dialog>
	);
}
