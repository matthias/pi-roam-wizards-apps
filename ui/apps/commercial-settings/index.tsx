import { addTexts } from "../../platform/i18n.ts";
import de from "./locales/de.json" with { type: "json" };
import en from "./locales/en.json" with { type: "json" };

addTexts({ "commercial-settings": de }, { "commercial-settings": en });

export { CommercialSettingsPage } from "./pages/commercial-settings-page.tsx";
