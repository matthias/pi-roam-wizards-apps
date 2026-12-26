import { Button as ButtonPrimitive } from "base-ui/button";
import { cva, type VariantProps } from "class-variance-authority";
import * as React from "react";

import { mergeClassNameOntoRender } from "../../lib/as-child.tsx";
import { focusVisibleRingSubtle } from "../../lib/focus-visible.ts";
import { cn } from "../../utils.ts";
import { TopbarActionLabel } from "../layout/shell/topbar-action-label.tsx";

function isNativeButtonElement(element: React.ReactElement): boolean {
	return element.type === "button";
}

const buttonVariants = cva(
	`group/button inline-flex shrink-0 items-center justify-center gap-1.5 rounded-full border border-transparent bg-clip-padding text-sm font-medium whitespace-nowrap transition-all outline-none select-none disabled:pointer-events-none disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-1 aria-invalid:ring-destructive/35 dark:aria-invalid:ring-destructive/40 [&>svg:not([class*='auto'])]:mx-0 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4 ${focusVisibleRingSubtle}`,
	{
		variants: {
			variant: {
				default: "bg-primary text-primary-foreground hover:bg-primary/90",
				destructive:
					"bg-destructive text-white hover:bg-destructive/90 focus-visible:ring-destructive/40 dark:bg-destructive/60 dark:focus-visible:ring-destructive/50",
				outline:
					"border border-border bg-background text-foreground shadow-none hover:bg-muted hover:border-border hover:text-foreground active:bg-muted aria-pressed:border-border aria-pressed:bg-accent aria-pressed:text-accent-foreground aria-pressed:hover:bg-accent aria-pressed:hover:text-accent-foreground dark:border-border dark:bg-card dark:text-foreground dark:hover:bg-accent dark:hover:text-foreground dark:active:bg-input/65 dark:aria-pressed:bg-accent dark:aria-pressed:text-accent-foreground dark:aria-pressed:hover:bg-accent dark:aria-pressed:hover:text-accent-foreground",
				secondary: "bg-secondary text-secondary-foreground hover:bg-secondary/80 active:bg-secondary/65",
				ghost: "hover:bg-accent hover:text-accent-foreground active:bg-accent/85 dark:hover:bg-accent/50 dark:active:bg-accent/65",
				link: "text-link underline-offset-4 hover:underline",
				ai: "bg-gradient-to-br from-ember via-primary to-ember-strong text-primary-foreground shadow-sm hover:from-[color-mix(in_oklch,var(--ember)_92%,black)] hover:via-primary hover:to-[color-mix(in_oklch,var(--ember-strong)_88%,black)] hover:shadow-md dark:from-primary dark:via-ember dark:to-ember-strong dark:hover:from-ember dark:hover:via-primary dark:hover:to-ember-strong",
			},
			size: {
				default: "h-9 px-4 py-2",
				xs: "h-6 gap-1 rounded-full px-2.5 text-xs [&_svg:not([class*='size-'])]:size-3",
				sm: "h-8 gap-1.5 rounded-full px-3.5",
				lg: "h-10 rounded-full px-6",
				icon: "size-9",
				"icon-xs": "size-6 rounded-full [&_svg:not([class*='size-'])]:size-3",
				"icon-sm": "size-8",
				"icon-lg": "size-10",
			},
		},
		defaultVariants: {
			variant: "default",
			size: "default",
		},
	},
);

/** An icon has air of its own: beside it a round button needs less padding than beside its text. */
const ICON_SIDE = {
	default: { start: "pl-3", end: "pr-3" },
	xs: { start: "pl-1.5", end: "pr-1.5" },
	sm: { start: "pl-2.5", end: "pr-2.5" },
	lg: { start: "pl-4.5", end: "pr-4.5" },
} as const;

const isIcon = (node: React.ReactNode) =>
	React.isValidElement(node) &&
	typeof node.type !== "string" &&
	node.type !== React.Fragment &&
	node.type !== TopbarActionLabel;

/** The paddings beside the icons the button starts and ends with. */
function iconSides(size: string | null | undefined, content: React.ReactNode): string | undefined {
	const sides = ICON_SIDE[size as keyof typeof ICON_SIDE];
	let parts = React.Children.toArray(content);
	while (parts.length === 1 && React.isValidElement<React.PropsWithChildren>(parts[0]) && !isIcon(parts[0]))
		parts = React.Children.toArray(parts[0].props.children);
	if (sides === undefined || parts.length < 2) return undefined;
	return cn(isIcon(parts[0]) && sides.start, isIcon(parts.at(-1)) && sides.end);
}

function Button({
	className,
	variant = "default",
	size = "default",
	asChild = false,
	children,
	render,
	nativeButton,
	onClick,
	...props
}: Omit<ButtonPrimitive.Props, "onClick"> &
	VariantProps<typeof buttonVariants> & {
		asChild?: boolean;
		onClick?: React.MouseEventHandler<HTMLElement>;
	}) {
	const content =
		asChild && React.isValidElement<React.PropsWithChildren>(children) ? children.props.children : children;
	const classes = cn(buttonVariants({ variant, size }), iconSides(size, content), className);
	const handleClick = onClick
		? (event: Parameters<NonNullable<ButtonPrimitive.Props["onClick"]>>[0]) => {
				onClick(event as unknown as React.MouseEvent<HTMLElement>);
			}
		: undefined;

	if (asChild && React.isValidElement<{ className?: string }>(children)) {
		return (
			<ButtonPrimitive
				data-slot="button"
				data-variant={variant}
				data-size={size}
				nativeButton={nativeButton ?? isNativeButtonElement(children)}
				render={mergeClassNameOntoRender(children, classes)}
				onClick={handleClick}
				{...props}
			/>
		);
	}

	if (render) {
		return (
			<ButtonPrimitive
				data-slot="button"
				data-variant={variant}
				data-size={size}
				className={classes}
				nativeButton={nativeButton ?? false}
				render={render}
				onClick={handleClick}
				{...props}
			/>
		);
	}

	return (
		<ButtonPrimitive
			data-slot="button"
			data-variant={variant}
			data-size={size}
			className={classes}
			onClick={handleClick}
			{...props}
		>
			{children}
		</ButtonPrimitive>
	);
}

export { Button, buttonVariants };
