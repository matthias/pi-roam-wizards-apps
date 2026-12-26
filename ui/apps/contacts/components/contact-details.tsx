import type { ReactNode } from "react";
import { contactsApp } from "../../../../plugins/contacts/app.ts";
import { isEditable } from "../../../platform/editable.tsx";
import { useTranslation } from "../../../platform/i18n.ts";
import { useAdding } from "../../../platform/lists.ts";
import { LiveFields } from "../../../platform/live-fields.tsx";
import { LiveText } from "../../../platform/live-text.tsx";
import { showsField } from "../../../platform/point.ts";
import { Card } from "../../../ui-core/components/ui/card.tsx";
import { cn } from "../../../ui-core/utils.ts";
import { FIXED_CONTACT_ROLES } from "../api/role-menu-settings.ts";
import { useContactsRoleOptions } from "../hooks/use-contacts-role-options.ts";
import type { ContactListItem } from "../src/schema/types.ts";
import { ContactChannels } from "./contact-channels.tsx";
import { ContactHistory } from "./contact-history.tsx";
import { ContactRelated } from "./contact-related.tsx";
import { ContactRelations } from "./contact-relations.tsx";

const isEmail = (text: string) => text === "" || /^\S+@\S+\.\S+$/.test(text);
const FITS = { email: isEmail, billing_email: isEmail };

const ADDRESS = ["address_street", "address_info", "address_zip", "address_city", "address_country"];
const TAX = ["vat_id", "tax_id"];
const REGISTER = ["legal_form", "registration_number", "court_of_registration"];
const NAMES = ["name_prefix", "middle_name", "name_suffix", "birth_name", "phonetic_name", "display_name_override"];

function leads(field: string, value: string): string | undefined {
	if (field.endsWith("email")) return `mailto:${value}`;
	if (field === "phone") return `tel:${value.replace(/[^\d+]/g, "")}`;
	if (field.startsWith("website")) return /^https?:\/\//i.test(value) ? value : `https://${value}`;
	return undefined;
}

function Part({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
	return (
		<section className="space-y-2">
			<div className="flex items-center justify-between gap-4">
				<h2 className="font-semibold text-base">{title}</h2>
				{action}
			</div>
			<Card variant="form">{children}</Card>
		</section>
	);
}

/** Whether it is an organisation or a person. */
export function ContactKind({ contact }: { contact: ContactListItem }) {
	const { t } = useTranslation("contacts");
	const { set } = useAdding("contact");
	return (
		<select
			aria-label={t("kind")}
			className="ui-in-place -ml-[9px] field-sizing-content cursor-pointer border px-2 [appearance:none] outline-none disabled:cursor-default disabled:opacity-100"
			onChange={(event) => void set(contact.id, { type: event.target.value })}
			value={contact.type}
			{...showsField("type")}
		>
			<option value="organisation">{t("organisation")}</option>
			<option value="person">{t("person")}</option>
		</select>
	);
}

/** What the contact is to the organization: pressed roles count. */
export function ContactRoles({ contact }: { contact: ContactListItem }) {
	const { t } = useTranslation("contacts");
	const { set } = useAdding("contact");
	const options = useContactsRoleOptions();
	const known = new Map(
		options.map(({ slug, title }) => [
			slug,
			title?.trim() || (FIXED_CONTACT_ROLES.some((role) => role === slug) ? t(`role.${slug}`) : slug),
		]),
	);
	const has: readonly string[] = contact.roles;
	const writes = isEditable("contacts");
	const shown = [...new Set([...known.keys(), ...has])].filter((slug) => writes || has.includes(slug));
	return (
		<fieldset aria-label={t("roles")} className="flex flex-wrap gap-1.5" disabled={!writes} {...showsField("roles")}>
			{shown.map((slug) => {
				const on = has.includes(slug);
				return (
					<button
						aria-pressed={on}
						className={cn(
							"rounded-full border px-2.5 py-0.5 text-xs transition-colors",
							on
								? "border-primary bg-primary text-primary-foreground"
								: "border-input text-muted-foreground hover:border-foreground/40 hover:text-foreground",
						)}
						key={slug}
						onClick={() =>
							void set(contact.id, {
								roles: (on ? has.filter((one) => one !== slug) : [...has, slug]).join(",") || null,
							})
						}
						type="button"
					>
						{known.get(slug) ?? slug}
					</button>
				);
			})}
		</fieldset>
	);
}

/** Everything about a contact, on one page and changed where it stands. */
export function ContactDetails({ contact }: { contact: ContactListItem }) {
	const { t } = useTranslation("contacts");
	const organisation = contact.type === "organisation";
	const row = contact as unknown as Parameters<typeof LiveFields>[0]["row"];
	const writes = isEditable("contacts");
	const place = ADDRESS.map((field) => row[field])
		.filter(Boolean)
		.join(", ");
	const fields = (names: readonly string[], always: readonly string[] = []) => (
		<LiveFields
			always={always}
			entity={contactsApp.entities.contact!}
			fields={names}
			fits={FITS}
			leads={leads}
			name="contact"
			row={row}
			writes={writes}
		/>
	);
	return (
		<div className="space-y-8 pt-3">
			<ContactRoles contact={contact} />
			<div className="grid items-start gap-x-6 gap-y-8 lg:grid-cols-2">
				<Part title={t("detail.overviewPersonContactHeading")}>
					<div>
						{fields(["email", "phone"], ["email", "phone"])}
						<ContactChannels contact={contact} fits={FITS} leads={leads} />
						{fields([
							...(organisation ? ["contact_name"] : []),
							"billing_email",
							"website_contact",
							"website_impress",
						])}
					</div>
				</Part>
				<Part
					action={
						place === "" ? null : (
							<a
								className="text-muted-foreground text-xs hover:text-foreground hover:underline"
								href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(place)}`}
								rel="noopener noreferrer"
								target="_blank"
							>
								{t("detail.directions")}
							</a>
						)
					}
					title={t("sectionAddress")}
				>
					{fields(ADDRESS, ["address_street", "address_zip", "address_city"])}
				</Part>
				<Part title={organisation ? t("sectionTaxLegal") : t("sectionTaxPerson")}>
					{fields(["reference_id", ...TAX, ...(organisation ? REGISTER : [])], ["reference_id", "vat_id"])}
				</Part>
				{organisation ? null : <Part title={t("nameSection")}>{fields(NAMES)}</Part>}
				<Part title={t("notes")}>
					<LiveText
						className="-mx-2 min-h-24 text-sm"
						entity="contact"
						field="notes"
						id={contact.id}
						label={t("notes")}
						long
						placeholder={t("detail.notesPlaceholder")}
						value={contact.notes}
					/>
				</Part>
			</div>
			<ContactRelated contact={contact} />
			<ContactRelations contact={contact} />
			<ContactHistory contact={contact} />
		</div>
	);
}
