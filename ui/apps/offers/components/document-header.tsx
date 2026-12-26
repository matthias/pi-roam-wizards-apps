import type { ReactNode } from "react";
import { Band } from "../../../platform/band.tsx";
import { cn } from "../../../ui-core/utils.ts";

interface DocumentHeaderProps {
	children: ReactNode;
	/** The document below is scrolled: only the title row stays, with the title and `compactStatus`. */
	collapsed?: boolean;
	/** Compact status (e.g. a badge) beside the title in the title row. */
	compactStatus?: ReactNode;
}

/** The head of an offer's or an invoice's page: recipient, title and status stepper. */
export function DocumentHeader({ children, collapsed = false, compactStatus }: DocumentHeaderProps) {
	return (
		<Band collapsed={collapsed} status={compactStatus}>
			{/* A single-row grid animates to the content's height without measuring it. */}
			<div
				aria-hidden={collapsed}
				className={cn(
					"grid w-full max-w-6xl px-page transition-all duration-300 ease-out",
					collapsed ? "grid-rows-[0fr] opacity-0" : "grid-rows-[1fr] opacity-100",
				)}
				inert={collapsed}
			>
				<div className="min-h-0 overflow-hidden">
					<div className="flex flex-col gap-2 pt-1 pb-4">{children}</div>
				</div>
			</div>
		</Band>
	);
}
