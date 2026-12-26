import { Input } from "../../../../ui-core/components/ui/input.tsx";
import { Textarea } from "../../../../ui-core/components/ui/textarea.tsx";

interface ReportDocumentTitleProps {
	onChange: (value: string) => void;
	placeholder?: string;
	value: string;
}

/** Inline-editable headline for the report document. */
export function ReportDocumentTitle({ value, onChange, placeholder = "Title" }: ReportDocumentTitleProps) {
	return (
		<Input
			aria-label={placeholder}
			// `md:text-5xl` is not redundant: Input's base carries `md:text-sm`, and
			// tailwind-merge only dedupes within a variant group — an unqualified
			// size cannot displace a `md:`-qualified one, and `md:` sorts after
			// `sm:`, so without this the headline collapses to 14px above 768px.
			className="ui-in-place -mx-[9px] h-auto w-[calc(100%+18px)] px-2 py-0 font-semibold text-4xl text-foreground leading-tight sm:text-5xl md:text-5xl"
			onChange={(e) => onChange(e.target.value)}
			placeholder={placeholder}
			value={value}
		/>
	);
}

interface ReportDocumentNotesProps {
	onChange: (value: string) => void;
	placeholder?: string;
	value: string;
}

/**
 * Inline-editable notes under the headline. Auto-grows with its content so the
 * document has no inner scrollbar and prints in full — a fixed-height textarea
 * would clip the note on paper.
 */
export function ReportDocumentNotes({ value, onChange, placeholder = "Notes" }: ReportDocumentNotesProps) {
	return (
		<Textarea
			aria-label={placeholder}
			// Same `md:text-sm` override caveat as the title above — pinned here so
			// the note keeps one size instead of shifting at the md breakpoint.
			className="ui-in-place -mx-[9px] field-sizing-content mt-1 min-h-0 w-[calc(100%+18px)] resize-none overflow-hidden px-2 py-0.5 text-muted-foreground text-sm md:text-sm"
			onChange={(e) => onChange(e.target.value)}
			placeholder={placeholder}
			rows={1}
			value={value}
		/>
	);
}
