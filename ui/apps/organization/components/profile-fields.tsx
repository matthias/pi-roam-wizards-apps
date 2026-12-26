import type { ReactNode } from "react";
import { organizationApp } from "../../../../plugins/organization/app.ts";
import { language, useTranslation } from "../../../platform/i18n.ts";
import { told } from "../../../platform/lists.ts";
import { LiveText } from "../../../platform/live-text.tsx";
import { showsField } from "../../../platform/point.ts";
import { ONLY, records } from "../../../platform/records.ts";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "../../../ui-core/components/ui/select.tsx";
import { cn } from "../../../ui-core/utils.ts";
import type { OrganizationProfileSettings } from "../api.ts";
import { COUNTRIES, getCountryName } from "../lib/countries.ts";
import { ROW } from "./section.tsx";

type Field = keyof OrganizationProfileSettings;
type Of = { readonly profile: OrganizationProfileSettings; readonly field: Field };

const FIELDS = organizationApp.entities.profile!.fields;
const labelOf = (field: Field) => FIELDS[field]?.label[language()] ?? field;

/** A field of the organization's own record, written where it stands. */
export const ProfileText = ({
	profile,
	field,
	long = false,
	placeholder = "–",
}: Of & { readonly long?: boolean; readonly placeholder?: string }) => (
	<LiveText
		className={cn("text-sm", long ? "min-h-16" : "min-h-8")}
		entity="profile"
		field={field}
		id={ONLY}
		label={labelOf(field)}
		long={long}
		placeholder={placeholder}
		value={profile[field]}
	/>
);

/** A row of the organization's own record: what it is, and its fields. */
export function ProfileRow({
	field,
	label = labelOf(field),
	hint,
	children,
	...text
}: Of & {
	readonly label?: string;
	readonly hint?: string;
	readonly long?: boolean;
	/** In place of the one text field. */
	readonly children?: ReactNode;
}) {
	return (
		<div className={ROW}>
			<div className="@xl:pt-1.5">
				<p className="font-medium text-sm">{label}</p>
				{hint === undefined ? null : <p className="mt-0.5 text-muted-foreground text-xs leading-snug">{hint}</p>}
			</div>
			{children ?? <ProfileText field={field} {...text} />}
		</div>
	);
}

const NONE = "none";

function ProfileChoice({
	field,
	value,
	options,
}: {
	readonly field: Field;
	readonly value: string | null | undefined;
	readonly options: readonly (readonly [value: string, label: string])[];
}) {
	return (
		<Select
			onValueChange={(next) =>
				void told(
					records().change([
						{ entity: "profile", id: ONLY, set: { [field]: next === NONE ? null : String(next) } },
					]),
				)
			}
			value={value || NONE}
		>
			<SelectTrigger aria-label={labelOf(field)} className="-ml-px h-8 w-full" {...showsField(field)}>
				<SelectValue>{options.find(([one]) => one === value)?.[1] ?? "–"}</SelectValue>
			</SelectTrigger>
			<SelectContent>
				<SelectItem value={NONE}>–</SelectItem>
				{options.map(([one, label]) => (
					<SelectItem key={one} value={one}>
						{label}
					</SelectItem>
				))}
			</SelectContent>
		</Select>
	);
}

export function CountryChoice({ profile }: { readonly profile: OrganizationProfileSettings }) {
	const { i18n } = useTranslation("organization");
	const german = i18n.language.startsWith("de") ? "de" : "en";
	return (
		<ProfileChoice
			field="address_country"
			options={COUNTRIES.map(({ code }) => [code, getCountryName(code, german)])}
			value={profile.address_country}
		/>
	);
}

export function KindChoice({ profile }: { readonly profile: OrganizationProfileSettings }) {
	const kind = FIELDS.company_type;
	const options = kind?.type === "choice" ? kind.options : {};
	return (
		<ProfileChoice
			field="company_type"
			options={Object.entries(options).map(([one, label]) => [one, label[language()]])}
			value={profile.company_type}
		/>
	);
}
