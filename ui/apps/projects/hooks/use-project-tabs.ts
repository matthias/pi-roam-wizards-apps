import { useCallback, useMemo } from "react";
import { useSearchParams } from "../../../platform/router.tsx";

export type ProjectTab = string;

export interface ProjectTabMeta {
	id: ProjectTab;
	labelKey: string;
	required: boolean;
}

const PROJECT_TABS: readonly ProjectTabMeta[] = [
	{ id: "planning", labelKey: "detail.tabs.planning", required: true },
	// Not a choice of the tabs dialog: it is there while the project plans time.
	{ id: "timeplan", labelKey: "detail.tabs.timeplan", required: true },
	{ id: "notes", labelKey: "detail.tabs.notes", required: false },
];

/** The tabs a project can show. */
export const projectTabs = (plansTime: boolean): ProjectTabMeta[] =>
	PROJECT_TABS.filter(({ id }) => plansTime || id !== "timeplan");

const DEFAULT_TAB: ProjectTab = "planning";

/** Tabs shown when a project has no saved configuration (`enabled_tabs` null). */
export const DEFAULT_ENABLED_TABS: ProjectTab[] = ["planning", "notes"];

export function useProjectTabs() {
	const [searchParams, setSearchParams] = useSearchParams();

	// Any tab may be asked for; the page falls back when it does not show it.
	const activeTab = useMemo(() => {
		const t = searchParams.get("tab")?.trim();
		return t ? (t as ProjectTab) : DEFAULT_TAB;
	}, [searchParams]);

	const setActiveTab = useCallback(
		(tab: ProjectTab) => {
			setSearchParams(
				(prev) => {
					const next = new URLSearchParams(prev);
					if (tab === DEFAULT_TAB) {
						next.delete("tab");
					} else {
						next.set("tab", tab);
					}
					return next;
				},
				{ replace: true },
			);
		},
		[setSearchParams],
	);

	return {
		activeTab,
		setActiveTab,
	};
}
