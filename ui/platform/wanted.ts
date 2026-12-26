// What Cmd+K asks an app's first page to do: the button that does it takes it up as soon as it is there.

import { useEffect, useSyncExternalStore } from "react";
import { useLocation } from "./router.tsx";

type What = "add" | "import";
type Wanted = { readonly what: What; readonly path: string };

/** A page that doesn't come within this time does nothing later. */
const WAITS_MS = 10_000;

let wanted: Wanted | undefined;
let timer: ReturnType<typeof setTimeout> | undefined;
const listeners = new Set<() => void>();

function set(next: Wanted | undefined): void {
	clearTimeout(timer);
	wanted = next;
	if (next !== undefined) timer = setTimeout(() => set(undefined), WAITS_MS);
	for (const listener of listeners) listener();
}

/** Asks the page at `path` for `what`. */
export const want = (what: What, path: string): void => set({ what, path });

const subscribe = (listener: () => void) => {
	listeners.add(listener);
	return () => void listeners.delete(listener);
};

/** Runs `run` when `what` is wanted of the page this is on. */
export function useWanted(what: What, run: () => void): void {
	const { pathname } = useLocation();
	const now = useSyncExternalStore(subscribe, () => wanted);
	useEffect(() => {
		if (now === undefined || now !== wanted || now.what !== what || now.path !== pathname) return;
		set(undefined);
		run();
	});
}
