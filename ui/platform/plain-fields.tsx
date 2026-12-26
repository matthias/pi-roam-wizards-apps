// A few of a record's fields as plain inputs, named as its app names them.

import type { Entity, Plain } from "../../kit/define.ts";
import { Input } from "../ui-core/components/ui/input.tsx";
import { Label } from "../ui-core/components/ui/label.tsx";
import { Textarea } from "../ui-core/components/ui/textarea.tsx";
import { language } from "./i18n.ts";

export type FieldValues = Readonly<Record<string, Plain>>;

export function PlainFields({
	entity,
	fields,
	values,
	disabled = false,
	onChange,
}: {
	readonly entity: Entity;
	readonly fields: readonly string[];
	readonly values: FieldValues;
	readonly disabled?: boolean;
	readonly onChange: (name: string, value: Plain) => void;
}) {
	return (
		<div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
			{fields.map((name) => {
				const field = entity.fields[name]!;
				const long = field.type === "text" && field.long === true;
				const shown = {
					"data-field": name,
					disabled,
					id: `field-${name}`,
					value: String(values[name] ?? ""),
				};
				return (
					<div className={long ? "space-y-1.5 sm:col-span-2" : "space-y-1.5"} key={name}>
						<Label htmlFor={shown.id}>{field.label[language()]}</Label>
						{long ? (
							<Textarea {...shown} onChange={(event) => onChange(name, event.target.value)} rows={3} />
						) : (
							<Input
								{...shown}
								{...(field.type === "decimal" ? { type: "number", min: 0, step: "any" } : {})}
								{...(field.type === "text" && field.max !== undefined ? { maxLength: field.max } : {})}
								onChange={({ target: { value } }) =>
									onChange(name, field.type === "decimal" ? (value === "" ? null : Number(value)) : value)
								}
							/>
						)}
					</div>
				);
			})}
		</div>
	);
}
