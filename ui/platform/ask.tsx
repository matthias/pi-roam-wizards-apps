// A prompt on what a person points at: right click a record, a field, ticked rows or a marked passage, or press Ask in
// the title row, say what should change, and it goes to the agent of a chat here.

import { ArrowUp, Sparkles } from "lucide-react";
import {
	createContext,
	type MouseEvent,
	type ReactNode,
	useCallback,
	useContext,
	useEffect,
	useId,
	useRef,
	useState,
} from "react";
import { toast } from "sonner";
import type { App, Words } from "../../kit/define.ts";
import { Button } from "../ui-core/components/ui/button.tsx";
import { Popover, PopoverContent } from "../ui-core/components/ui/popover.tsx";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../ui-core/components/ui/select.tsx";
import { Textarea } from "../ui-core/components/ui/textarea.tsx";
import { TITLE_ICON } from "./changes.tsx";
import { useTranslation } from "./i18n.ts";
import { type PointedAt, pointedFrom, tickedOn, useShown } from "./point.ts";
import { records } from "./records.ts";

/** A chat a prompt can go to. */
export type Chat = { readonly id: string; readonly name: string };

export type Prompt = { readonly at: readonly PointedAt[]; readonly passage?: string; readonly text: string };

/** The chats around an app, as the person looking may use them. */
export type Chats = {
	/** The last used first. */
	readonly here: readonly Chat[];
	/** Starts a chat, in `place` if one may there; none: the person may not start one here. */
	readonly start?: (name: string, place?: string) => Promise<Chat>;
	send(chat: Chat, prompt: Prompt, requestId: string): Promise<void>;
	open(chat: Chat): void;
	/** Adds a model provider; there while no model answers here. */
	readonly addModel?: () => void;
};

const ChatsHere = createContext<Chats | undefined>(undefined);
export const ChatsProvider = ChatsHere.Provider;
/** The chats around the app, for a page that starts one itself. */
export const useChatsHere = (): Chats | undefined => useContext(ChatsHere);

const NEW = "new";
const PASSAGE_MAX = 2_000;

type Asking = {
	readonly at: readonly PointedAt[];
	readonly passage?: string;
	/** Where the panel opens. */
	readonly spot: { getBoundingClientRect(): DOMRect };
	readonly element?: Element;
	readonly requestId: string;
};

/** The panel, and what opens it. */
export function useAsk(app: App, chats: Chats) {
	const [asking, setAsking] = useState<Asking>();
	const shown = useShown();
	const usable = chats.here.length > 0 || chats.start !== undefined;

	const askHere = useCallback(
		(button: Element) => {
			const page = button.closest(".wizards-app")!;
			const ticked = tickedOn(page);
			const at = ticked.length > 0 ? ticked : shown === undefined ? [] : [shown];
			setAsking({ at, spot: button, requestId: crypto.randomUUID() });
		},
		[shown],
	);

	/** What was being written in when the pointer went down: the press itself moves the focus. */
	const pressedIn = useRef<Element | null>(undefined);
	const onPointerDownCapture = useCallback(() => {
		pressedIn.current = document.activeElement;
	}, []);

	const onContextMenu = useCallback(
		(event: MouseEvent<HTMLElement>) => {
			const target = event.target as Element;
			// The browser's own menu: asked for with Shift, and in a text being written, for its spelling and paste.
			const writing = pressedIn.current ?? document.activeElement;
			pressedIn.current = undefined;
			if (!usable || event.shiftKey || (writing?.contains(target) && isText(writing))) return;
			if (target.closest(".wizards-portal")) return;
			const pointed = pointedFrom(target) ?? (shown === undefined ? undefined : { at: shown, element: undefined });
			if (pointed === undefined) return;
			event.preventDefault();
			const row = pointed.element?.closest('[data-record][data-state="selected"]');
			const passage = document.getSelection()?.toString().trim().slice(0, PASSAGE_MAX);
			const { clientX: x, clientY: y } = event;
			setAsking({
				at: row ? tickedOn(event.currentTarget) : [pointed.at],
				...(passage ? { passage } : {}),
				spot: { getBoundingClientRect: () => new DOMRect(x, y, 0, 0) },
				...(pointed.element === undefined || row ? {} : { element: pointed.element }),
				requestId: crypto.randomUUID(),
			});
		},
		[usable, shown],
	);

	useEffect(() => {
		const element = asking?.element;
		element?.setAttribute("data-asked", "");
		return () => element?.removeAttribute("data-asked");
	}, [asking]);

	const panel = asking ? (
		<AskPanel app={app} asking={asking} chats={chats} key={asking.requestId} onClose={() => setAsking(undefined)} />
	) : null;
	return { panel, onPointerDownCapture, onContextMenu, askHere: usable ? askHere : undefined };
}

/** A new chat is called by the prompt it starts with. */
const titleOf = (said: string) => {
	const [line = ""] = said.trim().split("\n");
	return line.length > 60 ? `${line.slice(0, 59).trimEnd()}…` : line;
};

const isText = (element: Element) =>
	element instanceof HTMLInputElement ||
	element instanceof HTMLTextAreaElement ||
	(element as HTMLElement).isContentEditable;

export function AskButton({ onAsk }: { readonly onAsk: (button: Element) => void }) {
	const { t } = useTranslation("common");
	return (
		<button
			aria-label={t("ask.title")}
			className={TITLE_ICON}
			onClick={(event) => onAsk(event.currentTarget)}
			title={t("ask.title")}
			type="button"
		>
			<Sparkles className="size-4" />
		</button>
	);
}

/** Says that no agent can answer yet, and leads to what is missing. */
function NoModel({ add, onAdd }: { readonly add: () => void; readonly onAdd: () => void }) {
	const { t } = useTranslation("common");
	return (
		<div className="space-y-2">
			<p className="text-muted-foreground text-sm">{t("ask.noModel")}</p>
			<Button
				onClick={() => {
					onAdd();
					add();
				}}
				size="sm"
				variant="outline"
			>
				{t("ask.addModel")}
			</Button>
		</div>
	);
}

function AskPanel(props: {
	readonly app: App;
	readonly asking: Asking;
	readonly chats: Chats;
	readonly onClose: () => void;
}): ReactNode {
	const { app, asking, chats, onClose } = props;
	const { t, i18n } = useTranslation("common");
	const say = (words: Words) => (i18n.language.startsWith("de") ? words.de : words.en);
	const last = `wizards.chat.${app.name}`;
	const [to, setTo] = useState(() => {
		const used = localStorage.getItem(last);
		return chats.here.find(({ id }) => id === used)?.id ?? chats.here[0]?.id ?? NEW;
	});
	const [text, setText] = useState("");
	const [sending, setSending] = useState(false);
	// A chat started for a send that failed takes the next try.
	const started = useRef<Chat>(undefined);
	const field = useRef<HTMLTextAreaElement>(null);
	const title = useId();
	const { at, passage } = asking;
	const [first] = at;
	const entity = first === undefined ? undefined : app.entities[first.entity];
	const about =
		entity === undefined
			? say(app.label)
			: at.length > 1
				? `${at.length} ${say(entity.plural)}`
				: first?.field === undefined
					? say(entity.label)
					: `${say(entity.label)} · ${say(entity.fields[first.field]?.label ?? entity.label)}`;

	const [name, setName] = useState("");
	const only = at.length === 1 && !entity?.single ? first : undefined;
	useEffect(() => {
		if (only === undefined || entity === undefined) return;
		const read = new AbortController();
		records()
			.record(only.entity, only.id, read.signal)
			.then((page) => setName(String(page?.row[entity.title] ?? "")))
			// Its name is only shown: the prompt goes without it.
			.catch(() => {});
		return () => read.abort();
	}, [only, entity]);

	const send = async (said: string) => {
		if (said.trim() === "" || sending || chats.addModel !== undefined) return;
		setSending(true);
		try {
			const chat =
				to === NEW
					? (started.current ?? (await chats.start!(titleOf(said))))
					: chats.here.find(({ id }) => id === to)!;
			if (to === NEW) started.current = chat;
			await chats.send(
				chat,
				{ at, text: said.trim(), ...(passage === undefined ? {} : { passage }) },
				asking.requestId,
			);
			localStorage.setItem(last, chat.id);
			toast.success(t("ask.sent", { chat: chat.name }), {
				action: { label: t("ask.open"), onClick: () => chats.open(chat) },
			});
			onClose();
		} catch (error) {
			toast.error(error instanceof Error ? error.message : String(error));
			setSending(false);
		}
	};

	return (
		<Popover onOpenChange={(open) => !open && onClose()} open>
			<PopoverContent
				align="start"
				anchor={asking.spot}
				aria-labelledby={title}
				className="w-80 max-w-[calc(100vw-2rem)] space-y-3 p-3"
				initialFocus={field}
			>
				<div>
					<p className="font-medium text-sm first-letter:uppercase" id={title}>
						{about}
					</p>
					{name === "" ? null : <p className="truncate text-muted-foreground text-sm">{name}</p>}
					{passage === undefined ? null : (
						<p className="mt-1 line-clamp-3 border-l-2 pl-2 text-muted-foreground text-sm">{passage}</p>
					)}
				</div>
				{chats.addModel === undefined ? null : <NoModel add={chats.addModel} onAdd={onClose} />}
				<Textarea
					aria-labelledby={title}
					maxLength={4_000}
					onChange={(event) => setText(event.target.value)}
					onKeyDown={(event) => {
						if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return;
						event.preventDefault();
						void send(text);
					}}
					placeholder={t("ask.placeholder")}
					ref={field}
					rows={3}
					value={text}
				/>
				{text === "" && entity?.prompts !== undefined && first?.field === undefined ? (
					<div className="flex flex-wrap gap-1.5">
						{entity.prompts.map((prompt) => (
							<Button
								disabled={sending || chats.addModel !== undefined}
								key={prompt.en}
								onClick={() => void send(say(prompt))}
								size="sm"
								variant="outline"
							>
								{say(prompt)}
							</Button>
						))}
					</div>
				) : null}
				<div className="flex items-center justify-between gap-2">
					<Select onValueChange={(value) => setTo(String(value))} value={to}>
						<SelectTrigger aria-label={t("ask.chat")} className="h-8 min-w-0 flex-1 text-sm">
							<SelectValue>{chats.here.find(({ id }) => id === to)?.name ?? t("ask.newChat")}</SelectValue>
						</SelectTrigger>
						<SelectContent>
							{chats.here.map(({ id, name }) => (
								<SelectItem key={id} value={id}>
									{name}
								</SelectItem>
							))}
							{chats.start === undefined ? null : <SelectItem value={NEW}>{t("ask.newChat")}</SelectItem>}
						</SelectContent>
					</Select>
					<Button
						aria-label={t("ask.send")}
						disabled={sending || text.trim() === "" || chats.addModel !== undefined}
						onClick={() => void send(text)}
						size="icon"
					>
						<ArrowUp className="size-4" />
					</Button>
				</div>
			</PopoverContent>
		</Popover>
	);
}
