// Takes one thing out of a list; a mistake is taken back with Undo, so nothing asks first.

import { Trash2 } from "lucide-react";
import { Button } from "../ui-core/components/ui/button.tsx";
import { cn } from "../ui-core/utils.ts";
import { language } from "./i18n.ts";

/** Shows while the pointer is over what it deletes (`group/one`). */
export function RemoveButton({ onClick, className }: { readonly onClick: () => void; readonly className?: string }) {
	const label = language() === "de" ? "Entfernen" : "Remove";
	return (
		<Button
			aria-label={label}
			className={cn(
				"size-7 shrink-0 text-muted-foreground opacity-0 transition-opacity hover:text-destructive focus-visible:opacity-100 group-hover/one:opacity-100 pointer-coarse:opacity-100",
				className,
			)}
			onClick={onClick}
			size="icon"
			title={label}
			variant="ghost"
		>
			<Trash2 className="size-3.5" />
		</Button>
	);
}
