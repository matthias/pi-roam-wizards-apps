// The offers' pages by their addresses.

import { addTexts } from "../../platform/i18n.ts";
import { Route, Routes } from "../../platform/router.tsx";
import contactsDe from "../contacts/locales/de.json" with { type: "json" };
import contactsEn from "../contacts/locales/en.json" with { type: "json" };
import de from "./locales/de.json" with { type: "json" };
import en from "./locales/en.json" with { type: "json" };
import { OfferDetailPage } from "./pages/offer-detail-page.tsx";
import { OfferEditPage } from "./pages/offer-edit-page.tsx";
import { OffersListPage } from "./pages/offers-list-page.tsx";
import { OffersSettingsPage } from "./pages/offers-settings-page.tsx";

addTexts({ offers: de, contacts: contactsDe }, { offers: en, contacts: contactsEn });

export const OfferPages = () => (
	<Routes>
		<Route element={<OffersListPage />} path="/mdl/offers" />
		<Route element={<OffersSettingsPage />} path="/mdl/offers/settings" />
		<Route element={<OfferDetailPage />} path="/mdl/offers/:id" />
		<Route element={<OfferEditPage />} path="/mdl/offers/:id/draft" />
	</Routes>
);
