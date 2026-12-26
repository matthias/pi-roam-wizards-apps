// The button in the title row that makes a new one of what the page lists.

import { Plus } from "lucide-react";
import { type ComponentProps, type ReactNode, useCallback, useRef } from "react";
import { Button } from "../ui-core/components/ui/button.tsx";
import { useTranslation } from "./i18n.ts";
import { useWanted } from "./wanted.ts";

/** Shows "New"; `label` says what, to whoever points at it or has it read out. */
export function NewButton({
	label,
	children,
	className,
	ref,
	...props
}: Omit<ComponentProps<typeof Button>, "children"> & { readonly label: string; readonly children?: ReactNode }) {
	const { t } = useTranslation("common");
	const button = useRef<HTMLButtonElement>(null);
	useWanted("add", () => button.current?.click());
	// A menu it opens holds the button too.
	const hold = useCallback(
		(element: HTMLButtonElement | null) => {
			button.current = element;
			if (typeof ref === "function") return ref(element);
			if (ref) ref.current = element;
		},
		[ref],
	);
	return (
		<Button aria-label={label} className={className} ref={hold} size="sm" title={label} {...props}>
			<Plus className="size-3.5" />
			{t("new")}
			{children}
		</Button>
	);
}
