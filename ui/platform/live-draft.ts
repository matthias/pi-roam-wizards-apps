// What a person edits while others edit it too: their changes are saved as they type, and everybody else's are taken
// in at once. Only what both change at the same moment is settled for the person typing.

import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";

const PAUSE_MS = 700;

export type LiveDraftParts<T> = {
	/** Whose draft it is. Another id starts over. */
	readonly id: string | null | undefined;
	/** What the records say now. */
	readonly server: T | undefined;
	readonly merge: (base: T, mine: T, theirs: T) => T;
	/** Saves what differs between the two. False when nothing did. */
	readonly save: (from: T, to: T) => Promise<boolean>;
	/** Reads the records again, after a save. */
	readonly read: () => Promise<T>;
};

export type LiveDraft<T> = {
	readonly draft: T | undefined;
	readonly change: (next: (now: T) => T) => void;
	/** Saves now, instead of at the next pause. */
	readonly flush: () => Promise<void>;
	readonly saving: boolean;
};

export function useLiveDraft<T>(parts: LiveDraftParts<T>): LiveDraft<T> {
	const { id, server } = parts;
	const [draft, setDraft] = useState<T>();
	const [saving, setSaving] = useState(false);
	const given = useRef(parts);
	given.current = parts;
	const state = useRef<{
		id: typeof id;
		base?: T;
		mine?: T;
		busy?: Promise<void>;
		timer?: ReturnType<typeof setTimeout>;
	}>({
		id,
	});

	const take = useCallback((theirs: T) => {
		const now = state.current;
		now.mine =
			now.base === undefined || now.mine === undefined ? theirs : given.current.merge(now.base, now.mine, theirs);
		now.base = theirs;
		setDraft(now.mine);
	}, []);

	const flush = useCallback(async (): Promise<void> => {
		const now = state.current;
		clearTimeout(now.timer);
		now.timer = undefined;
		while (now.busy !== undefined) await now.busy.catch(() => {});
		const { base: from, mine: to } = now;
		if (from === undefined || to === undefined || from === to) return;
		const { save, read } = given.current;
		const work = async () => {
			setSaving(true);
			try {
				if (!(await save(from, to))) return;
				now.base = to;
				const saved = await read();
				if (state.current === now) take(saved);
			} finally {
				now.busy = undefined;
				setSaving(false);
			}
		};
		now.busy = work();
		await now.busy;
	}, [take]);

	const flushQuietly = useCallback(() => {
		flush().catch((error: unknown) => toast.error(error instanceof Error ? error.message : String(error)));
	}, [flush]);

	const change = useCallback(
		(next: (now: T) => T) => {
			const now = state.current;
			if (now.mine === undefined) return;
			now.mine = next(now.mine);
			setDraft(now.mine);
			clearTimeout(now.timer);
			now.timer = setTimeout(flushQuietly, PAUSE_MS);
		},
		[flushQuietly],
	);

	useEffect(() => {
		if (state.current.id !== id) {
			if (state.current.timer !== undefined) flushQuietly();
			state.current = { id };
			setDraft(undefined);
		}
		if (server !== undefined && state.current.busy === undefined) take(server);
	}, [id, server, take, flushQuietly]);

	useEffect(
		() => () => {
			if (state.current.timer !== undefined) flushQuietly();
		},
		[flushQuietly],
	);

	return { draft, change, flush, saving };
}
