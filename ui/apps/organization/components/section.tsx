import { Plus } from "lucide-react";
import type { ReactNode } from "react";
import { useTranslation } from "../../../platform/i18n.ts";
import type { UiIconComponent } from "../../../platform/index.tsx";
import { Button } from "../../../ui-core/components/ui/button.tsx";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuTrigger,
} from "../../../ui-core/components/ui/dropdown-menu.tsx";

/** A part of a page: what it is, what can be added to it, and its card. */
export function Section({
	title,
	hint,
	actions,
	bare = false,
	children,
}: {
	readonly title: string;
	readonly hint: string;
	/** At the top right, by the title. */
	readonly actions?: ReactNode;
	/** Its things are cards themselves. */
	readonly bare?: boolean;
	readonly children: ReactNode;
}) {
	return (
		<section className="space-y-4">
			<div className="flex items-start justify-between gap-4">
				<div className="min-w-0">
					<h2 className="font-heading font-semibold text-lg leading-tight tracking-tight">{title}</h2>
					<p className="mt-1 text-muted-foreground text-sm leading-snug">{hint}</p>
				</div>
				<div className="flex shrink-0 items-center gap-2">{actions}</div>
			</div>
			{bare ? children : <div className="ui-card-panel @container space-y-7 p-4 sm:p-5">{children}</div>}
		</section>
	);
}

/** One row of a section: what it is on the left, its value on the right. */
export const ROW = "grid items-start gap-x-6 gap-y-1.5 py-4 first:pt-0 last:pb-0 @xl:grid-cols-[14rem_minmax(0,1fr)]";
export const ROWS = "divide-y divide-border-soft";

/** A thing with a picture inside a section's card. */
export const TILE = "group/one relative overflow-hidden rounded-lg border border-border-soft bg-background";

/** Said where a section has nothing yet. */
export const Nothing = ({ children }: { readonly children: ReactNode }) => (
	<p className="text-muted-foreground text-sm">{children}</p>
);

export type Addable = { readonly label: string; readonly icon: UiIconComponent; readonly onAdd: () => void };

/** All that can be added to a section, behind one button. */
export function AddMenu({ things }: { readonly things: readonly Addable[] }) {
	const { t } = useTranslation("organization");
	return (
		<DropdownMenu>
			<DropdownMenuTrigger asChild>
				<Button size="sm" variant="outline">
					<Plus className="size-4" />
					{t("add")}
				</Button>
			</DropdownMenuTrigger>
			<DropdownMenuContent align="end" className="min-w-48">
				{things.map(({ label, icon: Icon, onAdd }) => (
					<DropdownMenuItem key={label} onClick={onAdd}>
						<Icon className="size-4 text-muted-foreground" />
						{label}
					</DropdownMenuItem>
				))}
			</DropdownMenuContent>
		</DropdownMenu>
	);
}

/** Names offered to add, as small pills. */
export function Usual({ names, onAdd }: { readonly names: readonly string[]; readonly onAdd: (name: string) => void }) {
	return names.map((name) => (
		<button
			className="inline-flex h-8 items-center gap-1 rounded-full bg-muted px-3 text-muted-foreground text-sm transition-colors enabled:hover:text-foreground"
			key={name}
			onClick={() => onAdd(name)}
			type="button"
		>
			<Plus className="size-3.5" />
			{name}
		</button>
	));
}
