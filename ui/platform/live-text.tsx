// A record's text, changed where it stands: saved as it is typed, with what others write taken in.

import { useEffect, useRef } from "react";
import { cn } from "../ui-core/utils.ts";
import { useLiveDraft } from "./live-draft.ts";
import { showsField } from "./point.ts";
import { records, rowOf } from "./records.ts";

/** Text that can be changed where it stands. */
const IN_PLACE =
	"ui-in-place block w-full min-w-0 border px-2 py-1 outline-none transition-colors placeholder:text-muted-foreground/70";

/** For a title: as wide as its text, which starts where the page's other text does. */
export const TITLE_IN_PLACE = "-mx-[9px] inline-block w-auto max-w-[calc(100%+18px)] field-sizing-content";

export type InPlaceTextProps = {
	readonly field: string;
	readonly value: string;
	readonly onChange: (text: string) => void;
	readonly onBlur?: () => void;
	readonly label: string;
	readonly placeholder?: string | undefined;
	/** Grows with its text. */
	readonly long?: boolean;
	readonly autoFocus?: boolean;
	readonly className?: string | undefined;
	readonly disabled?: boolean;
	/** The text can't be kept as it is. */
	readonly wrong?: boolean;
};

export function InPlaceText(props: InPlaceTextProps) {
	const { field, value, label, long = false, autoFocus = false } = props;
	const area = useRef<HTMLTextAreaElement>(null);
	const line = useRef<HTMLInputElement>(null);
	// Also when what was added is on the page before anyone knows that it is the new one.
	useEffect(() => {
		const typedIn = area.current ?? line.current;
		if (!autoFocus || typedIn === null) return;
		typedIn.focus();
		typedIn.select();
	}, [autoFocus]);
	const shared = {
		"aria-invalid": props.wrong || undefined,
		"aria-label": label,
		className: cn(IN_PLACE, props.className),
		disabled: props.disabled,
		onBlur: props.onBlur,
		placeholder: props.placeholder ?? label,
		value,
		...showsField(field),
	};
	return long ? (
		<textarea
			{...shared}
			className={cn(shared.className, "field-sizing-content resize-none leading-relaxed")}
			onChange={(event) => props.onChange(event.target.value)}
			ref={area}
		/>
	) : (
		<input
			{...shared}
			onChange={(event) => props.onChange(event.target.value)}
			onKeyDown={(event) => {
				if (event.key === "Enter") event.currentTarget.blur();
			}}
			ref={line}
		/>
	);
}

export type LiveTextProps = Omit<InPlaceTextProps, "value" | "onChange" | "onBlur" | "disabled" | "wrong"> & {
	readonly entity: string;
	readonly id: string;
	readonly value: string | null | undefined;
	/** Whether the text can be kept as it is: one still being typed waits. */
	readonly fits?: (text: string) => boolean;
};

/** One field of a record. */
export function LiveText({ entity, id, value, fits, ...shown }: LiveTextProps) {
	const { field } = shown;
	const { draft = value ?? "", change } = useLiveDraft<string>({
		id: `${entity} ${id} ${field}`,
		server: value ?? "",
		merge: (base, mine, theirs) => (mine === base ? theirs : mine),
		save: async (from, to) => {
			if (from === to || fits?.(to) === false) return false;
			await records().change([{ entity, id, set: { [field]: to || null } }]);
			return true;
		},
		read: async () => String((await rowOf(entity, id))[field] ?? ""),
	});
	return (
		<InPlaceText {...shown} onChange={(text) => change(() => text)} value={draft} wrong={fits?.(draft) === false} />
	);
}
