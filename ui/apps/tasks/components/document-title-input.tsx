import { Input } from "../../../ui-core/components/ui/input.tsx";

interface DocumentTitleInputProps {
	disabled?: boolean;
	onBlur?: () => void;
	onChange: (value: string) => void;
	placeholder?: string;
	value: string;
}

export function DocumentTitleInput({
	value,
	onChange,
	onBlur,
	placeholder = "Title",
	disabled = false,
}: DocumentTitleInputProps) {
	return (
		<Input
			className="ui-in-place -mx-[9px] h-auto w-[calc(100%+18px)] px-2 py-0 font-heading font-semibold text-foreground text-xl tracking-tight disabled:opacity-100 md:text-2xl"
			disabled={disabled}
			onBlur={onBlur}
			onChange={(event) => onChange(event.target.value)}
			placeholder={placeholder}
			value={value}
		/>
	);
}
