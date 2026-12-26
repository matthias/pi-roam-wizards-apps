import type * as React from "react";
import { useState } from "react";
import { language } from "../../../platform/i18n.ts";
import { focusVisibleRingSubtle } from "../../lib/focus-visible.ts";
import { formFieldSingleLineMetricsClassName } from "../../lib/form-field-chrome.ts";
import { cn } from "../../utils.ts";

/** A typed number as code reads it: the last comma or dot is the decimal one, those before it group. */
function plainNumber(typed: string): string {
	const at = Math.max(typed.lastIndexOf(","), typed.lastIndexOf("."));
	return at === -1 ? typed : `${typed.slice(0, at).replace(/[.,]/g, "")}.${typed.slice(at + 1)}`;
}

/**
 * A number typed with a comma or a dot. The browser's own number field knows only the one of its language and drops the
 * other: "1,5" would become 15. `onChange` gets the value with a dot.
 */
function NumberInput({ value, onChange, onKeyDown, onBlur, ...props }: React.ComponentProps<"input">) {
	const [typed, setTyped] = useState<string>();
	const change = (event: React.SyntheticEvent<HTMLInputElement>, next: string) =>
		onChange?.({ ...event, target: { value: next } } as React.ChangeEvent<HTMLInputElement>);
	const isSame = typed !== undefined && (!/\d/.test(typed) || Number(plainNumber(typed)) === Number(value));
	return (
		<Input
			inputMode="decimal"
			{...props}
			onBlur={(event) => {
				setTyped(undefined);
				onBlur?.(event);
			}}
			onChange={(event) => {
				const next = event.target.value;
				if (!/^-?[\d.,]*$/.test(next)) return;
				setTyped(next);
				change(event, plainNumber(next));
			}}
			onKeyDown={(event) => {
				onKeyDown?.(event);
				const direction = event.key === "ArrowUp" ? 1 : event.key === "ArrowDown" ? -1 : 0;
				if (direction === 0 || event.defaultPrevented) return;
				event.preventDefault();
				const [step, min, max] = [
					Number(props.step) || 1,
					Number(props.min ?? -Infinity),
					Number(props.max ?? Infinity),
				];
				const next = (Number(value) || 0) + direction * step;
				change(event, String(Math.min(max, Math.max(min, Number(next.toFixed(6))))));
			}}
			type="text"
			value={isSame ? typed : String(value ?? "").replace(".", language() === "de" ? "," : ".")}
		/>
	);
}

function Input({ className, type = "text", ref, ...props }: React.ComponentProps<"input">) {
	if (type === "number") return <NumberInput className={className} ref={ref} {...props} />;
	return (
		<input
			className={cn(
				"ui-canvas-field flex w-full min-w-0 bg-background px-2.5 py-1.5 text-sm outline-none transition-[box-shadow,border-color] md:text-sm",
				formFieldSingleLineMetricsClassName,
				"placeholder:text-muted-foreground/60",
				focusVisibleRingSubtle,
				"disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50",
				className,
			)}
			data-slot="input"
			ref={ref}
			type={type}
			{...props}
		/>
	);
}

export { Input };
