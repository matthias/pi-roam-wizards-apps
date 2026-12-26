// The pages' texts: one file per app and language, in the language Pi Roam shows.

import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import commercialDe from "../apps/commercial-settings/locales/de.json" with { type: "json" };
import commercialEn from "../apps/commercial-settings/locales/en.json" with { type: "json" };
import commonDe from "./locales/de.json" with { type: "json" };
import commonEn from "./locales/en.json" with { type: "json" };

export { useTranslation } from "react-i18next";

export type Texts = { readonly [namespace: string]: object };

const texts = i18n.createInstance();
void texts.use(initReactI18next).init({
	fallbackLng: "en",
	lng: "en",
	defaultNS: "common",
	interpolation: { escapeValue: false },
	react: { useSuspense: false },
	resources: {
		de: { common: commonDe, "commercial-settings": commercialDe },
		en: { common: commonEn, "commercial-settings": commercialEn },
	},
});

/** Adds an app's texts. */
export function addTexts(de: Texts, en: Texts): void {
	for (const [language, of] of [["de", de] as const, ["en", en] as const])
		for (const [namespace, resources] of Object.entries(of)) texts.addResourceBundle(language, namespace, resources);
}

/** The language the pages show now. */
export const language = (): "de" | "en" => (texts.language === "de" ? "de" : "en");

/** How amounts and dates are written in the language the pages show now. A printed document goes by the organization's setting. */
export const locale = (): "de-DE" | "en-GB" => (language() === "de" ? "de-DE" : "en-GB");

/** The language of the page around the app, as it is set there. */
export function followLanguage(): () => void {
	const root = document.documentElement;
	const follow = () => {
		const language = root.lang.split("-")[0] || "en";
		if (language !== texts.language) void texts.changeLanguage(language);
	};
	const watch = new MutationObserver(follow);
	watch.observe(root, { attributeFilter: ["lang"] });
	follow();
	return () => watch.disconnect();
}
