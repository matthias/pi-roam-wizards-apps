// The invoices' pages by their addresses.

import { isEditable } from "../../platform/editable.tsx";
import { addTexts } from "../../platform/i18n.ts";
import { Route, Routes } from "../../platform/router.tsx";
import offersDe from "../offers/locales/de.json" with { type: "json" };
import offersEn from "../offers/locales/en.json" with { type: "json" };
import de from "./locales/de.json" with { type: "json" };
import en from "./locales/en.json" with { type: "json" };
import { InvoiceDetailPage } from "./pages/invoice-detail-page.tsx";
import { InvoiceEditPage } from "./pages/invoice-edit-page.tsx";
import { InvoicesListPage } from "./pages/invoices-list-page.tsx";
import { InvoicesSettingsPage } from "./pages/invoices-settings-page.tsx";

// The block editor's texts are the offers'.
addTexts({ invoices: de, offers: offersDe }, { invoices: en, offers: offersEn });

export const InvoicePages = () => (
	<Routes>
		<Route element={<InvoicesListPage />} path="/mdl/invoices" />
		<Route element={<InvoicesSettingsPage />} path="/mdl/invoices/settings" />
		<Route element={<InvoiceDetailPage />} path="/mdl/invoices/:id" />
		<Route
			element={isEditable("invoices") ? <InvoiceEditPage /> : <InvoiceDetailPage />}
			path="/mdl/invoices/:id/draft"
		/>
	</Routes>
);
