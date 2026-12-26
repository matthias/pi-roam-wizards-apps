import { isEditable } from "../../../platform/editable.tsx";
import { useTranslation } from "../../../platform/i18n.ts";
import { LiveText, TITLE_IN_PLACE } from "../../../platform/live-text.tsx";
import type { ContactListItem } from "../src/schema/types.ts";

/** The contact's name as the page's title, changed right there. */
export function ContactTitle({ contact }: { contact: ContactListItem }) {
	const { t } = useTranslation("contacts");
	if (!isEditable("contacts")) return contact.display_name;
	const part = (field: "display_name_override" | "legal_name" | "first_name" | "last_name", label: string) => (
		<LiveText
			className={TITLE_IN_PLACE}
			entity="contact"
			field={field}
			id={contact.id}
			key={field}
			label={label}
			value={contact[field]}
		/>
	);
	return (
		<span className="flex flex-wrap gap-x-2">
			{contact.display_name_override
				? part("display_name_override", t("displayName"))
				: contact.type === "organisation"
					? part("legal_name", t("legalName"))
					: [part("first_name", t("firstName")), part("last_name", t("lastName"))]}
		</span>
	);
}
