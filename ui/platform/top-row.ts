// The window's top row, which Pi Roam keeps empty above an app's page: where the page's title row stands in it, and
// whether there is room.

import type { TitleRow } from "@earendil-works/pi-roam/v1/web/chrome";
import { useLayoutEffect, useState } from "react";

/** Narrower than this, title, tabs and buttons don't fit beside each other. */
const LEAST = 560;

export type Place = { readonly left: number; readonly width: number };

/**
 * Where in the window's top row the title row of `page` goes; none where Pi Roam shares no row (a phone, its desktop
 * apps), where the page isn't right below it (beside a chat, under tabs) and where other things leave too little of it.
 */
export function useTopRow(row: TitleRow | null, page: HTMLElement | null): Place | undefined {
	const [place, setPlace] = useState<Place>();
	useLayoutEffect(() => {
		const pane = page?.closest("[data-coding-hosted-view]");
		if (row === null || !page || !pane) {
			setPlace(undefined);
			return;
		}
		const measure = () => {
			const { left, right } = page.getBoundingClientRect();
			const [widest] = row
				.free()
				.map((span) => ({ left: Math.max(span.left, left), right: Math.min(span.right, right) }))
				.sort((one, other) => other.right - other.left - (one.right - one.left));
			const width = widest === undefined ? 0 : widest.right - widest.left;
			setPlace((now) => {
				if (widest === undefined || width < LEAST) return;
				return now?.left === widest.left && now.width === width ? now : { left: widest.left, width };
			});
		};
		const unwatch = row.watch(measure);
		const sized = new ResizeObserver(measure);
		sized.observe(page);
		measure();
		return () => {
			unwatch();
			sized.disconnect();
		};
	}, [row, page]);
	return place;
}
