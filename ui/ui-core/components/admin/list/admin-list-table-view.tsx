"use client";

import { useRef } from "react";
import { cn } from "../../../utils.ts";
import { AdminListPagination, type AdminListPaginationProps } from "./admin-list-pagination.tsx";
import { useListScrollState } from "./use-list-scroll-state.ts";

export interface AdminListTableViewProps {
	/** Soft fade at the bottom edge when content overflows below the fold. */
	bottomFade?: boolean;
	children: React.ReactNode;
	/** The card stands in for one that loads: it shows only when that takes long. */
	loading?: boolean;
	/** Rendered above the elevated list card (inherits page canvas background). */
	header?: React.ReactNode;
	/** Extra classes on the header container. */
	headerClassName?: string;
	/** When set, renders the footer pagination bar. Omit for unpaginated tables. */
	pagination?: AdminListPaginationProps;
	/** Extra classes on the scroll container (e.g. scrollbar-none, overscroll). */
	scrollClassName?: string;
	/** Drop a soft shadow under the sticky header once the list is scrolled. */
	stickyHeaderShadow?: boolean;
	/** If true, renders without the elevated white card wrapper. */
	transparent?: boolean;
}

export function AdminListTableView({
	children,
	bottomFade = false,
	header,
	loading = false,
	headerClassName,
	scrollClassName,
	pagination,
	stickyHeaderShadow = false,
	transparent = false,
}: AdminListTableViewProps) {
	const scrollRef = useRef<HTMLDivElement>(null);
	const { scrolled, hasMoreBelow } = useListScrollState(scrollRef);
	const tableCard = (
		<div
			className={cn(
				loading && "wizards-late",
				transparent
					? "flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden"
					: "ui-card-elevated flex min-h-0 min-w-0 flex-initial flex-col overflow-hidden",
			)}
		>
			<div className="relative flex min-h-0 flex-auto flex-col">
				<div
					className={cn("min-h-0 flex-auto overflow-auto", scrollClassName)}
					data-list-scrolled={stickyHeaderShadow && scrolled ? "true" : undefined}
					ref={scrollRef}
				>
					<div className="min-w-full">{children}</div>
				</div>
				{bottomFade ? (
					<div
						aria-hidden
						className={cn(
							"pointer-events-none absolute inset-x-0 bottom-0 z-10 h-10 bg-gradient-to-t to-transparent transition-opacity duration-200",
							transparent ? "from-ground" : "from-card",
							hasMoreBelow ? "opacity-100" : "opacity-0",
						)}
					/>
				) : null}
			</div>
			{pagination ? (
				<div
					className={cn(
						"flex shrink-0 border-0 px-3 py-2",
						transparent ? "bg-transparent" : "ui-canvas-stack-top",
					)}
				>
					<AdminListPagination {...pagination} />
				</div>
			) : null}
		</div>
	);

	if (header == null) {
		return tableCard;
	}

	return (
		<div className="flex min-h-0 min-w-0 flex-1 flex-col gap-4 overflow-hidden">
			<div className={cn("flex shrink-0 flex-wrap items-center gap-2 py-2", headerClassName)}>{header}</div>
			{tableCard}
		</div>
	);
}
