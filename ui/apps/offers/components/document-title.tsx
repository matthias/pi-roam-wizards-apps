import { Input } from "../../../ui-core/components/ui/input.tsx";

interface DocumentTitleProps {
	isReadOnly?: boolean;
	onBlur?: () => void;
	onChange: (value: string) => void;
	placeholder?: string;
	value: string;
}

export function DocumentTitle({
	value,
	onChange,
	onBlur,
	placeholder = "Title",
	isReadOnly = false,
}: DocumentTitleProps) {
	return (
		<Input
			className="ui-in-place -mx-[9px] h-auto w-[calc(100%+18px)] px-2 py-0 font-heading font-semibold text-foreground text-xl tracking-tight disabled:opacity-100 md:text-2xl lg:text-3xl"
			disabled={isReadOnly}
			onBlur={onBlur}
			onChange={(e) => onChange(e.target.value)}
			placeholder={placeholder}
			value={value}
		/>
	);
}
