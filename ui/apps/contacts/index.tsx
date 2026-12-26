// The contacts' pages by their addresses.

import { addTexts } from "../../platform/i18n.ts";
import { Route, Routes } from "../../platform/router.tsx";
import de from "./locales/de.json" with { type: "json" };
import en from "./locales/en.json" with { type: "json" };
import { ContactDetailPage } from "./pages/contact-detail-page.tsx";
import { ContactsListPage } from "./pages/contacts-list-page.tsx";
import { ContactsSettingsPage } from "./pages/contacts-settings-page.tsx";

addTexts({ contacts: de }, { contacts: en });

export const ContactPages = () => (
	<Routes>
		<Route element={<ContactsListPage />} path="/mdl/contacts" />
		<Route element={<ContactsSettingsPage />} path="/mdl/contacts/settings" />
		<Route element={<ContactDetailPage />} path="/mdl/contacts/:id" />
	</Routes>
);
