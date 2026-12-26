// What the pages ask of the place around them: their title row, other apps' parts, and what they show right now.

import type { LucideIcon } from "lucide-react";
import type { ComponentType, ReactNode } from "react";
import { useEffect, useSyncExternalStore } from "react";

export { PdfPreviewSheet } from "./pdf-preview-sheet.tsx";

export type PageBreadcrumb = { label: string; to?: string };
export type UiIconComponent = LucideIcon | ComponentType<{ className?: string }>;

/** One of the pages next to each other under the same title. */
export type PageTab = { readonly label: string; readonly to: string; readonly current: boolean };

export type PageConfig = {
	actions?: ReactNode;
	breadcrumbs?: readonly PageBreadcrumb[];
	/** How many the page lists, beside the title. */
	count?: number;
	/** What is needed now and then: items of the title row's menu. */
	more?: ReactNode;
	/** What the page is doing right now: saving. */
	status?: ReactNode;
	tabs?: readonly PageTab[];
	contentStackBackground?: "paper" | "default";
	secondaryNavAfterItems?: ReactNode;
	secondaryNavHeaderSlot?: ReactNode;
};

/** A value one part of the page sets and another shows. */
export function shared<T>(start: T) {
	let value = start;
	const listeners = new Set<() => void>();
	return {
		set(next: T) {
			if (Object.is(next, value)) return;
			value = next;
			for (const listener of listeners) listener();
		},
		use: () =>
			useSyncExternalStore(
				(listener) => {
					listeners.add(listener);
					return () => listeners.delete(listener);
				},
				() => value,
			),
	};
}

const page = shared<PageConfig>({});
export const usePage = page.use;

/** Sets the title row over the page: where one is, and what can be done. */
export function usePageConfig(config: PageConfig): void {
	useEffect(() => page.set(config));
	useEffect(() => () => page.set({}), []);
}

/** Parts one app offers the pages of another. */
export interface PluginsApi {
	isPluginEnabled(name: string): boolean;
	get<T>(name: string): T | undefined;
}

const NO_NAV = { secondaryNavOpen: false };
export const useShellSecondaryNav = () => NO_NAV;
