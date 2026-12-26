// The head of a record's page: one surface with the title row above it, from edge to edge.

import { type ReactNode, useEffect, useRef, useState } from "react";
import { cn } from "../ui-core/utils.ts";
import { shared } from "./index.tsx";

type Shown = {
	/** The head's own title is out of sight. */
	readonly away: boolean;
	/** What stands beside the title in the title row then. */
	readonly status?: ReactNode;
};

const shown = shared<Shown | undefined>(undefined);
/** The head of the page, where it has one: its title moves into the title row while it is out of sight. */
export const useBand = shown.use;

/**
 * Holds a record's title and what belongs to it. `collapsed` is for a head outside the page's scroller; one inside it
 * notices itself that it was scrolled away. What is inside brings its own `px-page`.
 */
export function Band({
	children,
	className,
	collapsed = false,
	status,
}: {
	readonly children: ReactNode;
	readonly className?: string;
	readonly collapsed?: boolean;
	readonly status?: ReactNode;
}) {
	const band = useRef<HTMLElement>(null);
	const [scrolled, setScrolled] = useState(false);
	useEffect(() => {
		const watch = new IntersectionObserver((seen) => {
			const last = seen.at(-1);
			if (last) setScrolled(!last.isIntersecting && last.boundingClientRect.height > 0);
		});
		if (band.current) watch.observe(band.current);
		return () => watch.disconnect();
	}, []);
	const away = collapsed || scrolled;
	useEffect(() => shown.set({ away, status }), [away, status]);
	useEffect(() => () => shown.set(undefined), []);
	return (
		<header className={cn("wizards-band w-full shrink-0", className)} ref={band}>
			{children}
		</header>
	);
}
