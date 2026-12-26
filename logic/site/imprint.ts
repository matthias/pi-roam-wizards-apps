// What a page states of the company behind it, the way an imprint or a contact page says it.

import { attr, jsonLdOf } from "./html.ts";

/** What a site states about the company behind it, as the setup fills the space's facts. */
export interface CompanyContact {
	street?: string;
	postcode?: string;
	city?: string;
	phone?: string;
	email?: string;
	vatId?: string;
	/** The company's name with its legal form, as its imprint gives it. */
	company?: string;
	/** Its number in the company register: "FN 44903 i", "HRB 12345". */
	register?: string;
	/** The court that keeps the register. */
	court?: string;
	/** Who manages it: "Christoph Ludwig". */
	management?: string;
	/** What the company does, as the imprint's "Unternehmensgegenstand" says it. */
	purpose?: string;
	linkedin?: string;
	facebook?: string;
	instagram?: string;
	youtube?: string;
	xing?: string;
	x?: string;
	tiktok?: string;
}

/** What makes the facts every space has; with them all, the contact page is not read. */
const CONTACT_KEYS = ["street", "postcode", "city", "phone", "email", "vatId"] as const;

/** The company's profiles on social networks, as their links show them. */
export const SOCIAL_PROFILES = [
	["linkedin", /^https?:\/\/(?:[a-z]{2,3}\.)?linkedin\.com\/(?:company|school|showcase|in)\/[^/?#]+/i],
	["facebook", /^https?:\/\/(?:www\.|m\.)?facebook\.com\/(?!sharer|share|dialog|plugins|tr\b|login)[^/?#]+/i],
	["instagram", /^https?:\/\/(?:www\.)?instagram\.com\/(?!p\/|reels?\/|explore\/)[^/?#]+/i],
	["youtube", /^https?:\/\/(?:www\.)?youtube\.com\/(?:@|channel\/|c\/|user\/)[^/?#]+/i],
	["xing", /^https?:\/\/(?:www\.)?xing\.com\/(?:pages|companies)\/[^/?#]+/i],
	["x", /^https?:\/\/(?:www\.)?(?:twitter|x)\.com\/(?!intent|share|home|hashtag|search)[^/?#]+/i],
	["tiktok", /^https?:\/\/(?:www\.)?tiktok\.com\/@[^/?#]+/i],
] as const satisfies readonly (readonly [keyof CompanyContact, RegExp])[];

export const ALL_KEYS = [
	...CONTACT_KEYS,
	"company",
	"register",
	"court",
	"management",
	"purpose",
	...SOCIAL_PROFILES.map(([key]) => key),
] as const;

/** Text as a browser reads it: one block or line break per line, character references resolved. */
function linesOf(html: string): string[] {
	return html
		.replace(/<(script|style|svg|noscript|template|select)\b[\s\S]*?<\/\1>/gi, " ")
		.replace(/<!--[\s\S]*?-->/g, " ")
		.replace(
			/<br\s*\/?>|<\/?(p|div|li|ul|ol|h[1-6]|tr|td|th|dd|dt|address|section|article|header|footer|span class="?line)\b[^>]*>/gi,
			"\n",
		)
		.replace(/<[^>]+>/g, " ")
		.replace(/&#x([0-9a-f]+);?/gi, (_, h: string) => String.fromCodePoint(Number.parseInt(h, 16)))
		.replace(/&#(\d+);?/g, (_, d: string) => String.fromCodePoint(Number(d)))
		.replace(/&nbsp;/gi, " ")
		.replace(/&shy;/gi, "")
		.replace(/&amp;/gi, "&")
		.replace(/&(lt|gt|quot|apos);/gi, "")
		.replace(/\u00ad/g, "")
		.split("\n")
		.map((l) => l.replace(/\s+/g, " ").trim())
		.filter(Boolean);
}

/** "Hauptstraße 12", "Am Bahnhof 3a/2": a street and its number, the way an address starts. */
const STREET = /^(\p{L}[\p{L}.' -]{1,60}?\s\d{1,4}\s?[a-z]?(?:\s?[/-]\s?\d{1,4}[a-z]?){0,3})$/u;
/** "8020 Graz", "A-8020 Graz", "D-10115 Berlin". */
const TOWN = /^(?:[A-Z]{1,2}-)?(\d{4,5})\s+(\p{Lu}[\p{L}. -]{1,40}?)(?:\s*[,|/–-]\s*.*)?$/u;

/**
 * The first street and town that follow each other: on one line ("…, 8020 Graz") or two. `above`:
 * what comes before the street, where an imprint names the company.
 */
function addressOf(lines: string[]): Pick<CompanyContact, "street" | "postcode" | "city"> & { above?: string } {
	for (let i = 0; i < lines.length; i++) {
		const parts = lines[i].split(/\s*[,|·•]\s*/).filter(Boolean);
		for (let j = 0; j < parts.length; j++) {
			const town = parts[j].match(TOWN);
			if (!town) {
				continue;
			}
			const before = j > 0 ? parts[j - 1] : lines[i - 1]?.split(/\s*[,|·•]\s*/).pop();
			const street = before?.match(STREET)?.[1];
			if (street) {
				const above = j > 1 ? parts.slice(0, j - 1).join(", ") : lines[j > 0 ? i - 1 : i - 2];
				return { street, postcode: town[1], city: town[2].trim(), above };
			}
		}
	}
	return {};
}

/** A label, then the value: "Tel. +43 316 …", "E-Mail: office@…". */
function labelled(lines: string[], label: RegExp, value: RegExp): string | undefined {
	for (const line of lines) {
		const m = line.match(new RegExp(`(?:^|\\s|\\|)(?:${label.source})\\s*[.:]?\\s*:?\\s*(${value.source})`, "i"));
		if (m) {
			return m[1].trim();
		}
	}
	return undefined;
}

const PHONE = /\+?\(?\d[\d ()/.-]{5,22}\d/;
const EMAIL = /[\w.+-]+@[\w-]+(?:\.[\w-]+)*\.[a-z]{2,}/;

/** The legal forms a company's name ends in: "GmbH", "m.b.H.", "AG", "e.U.", "Ltd." … */
const LEGAL_FORM =
	/(?:GmbH(?:\s?&\s?Co\.?\s?KG)?|Ges\.?\s?m\.?\s?b\.?\s?H\.?|m\.?\s?b\.?\s?H\.?|AG|KG|OG|e\.\s?U\.|GesbR|KEG|eG|e\.\s?V\.|UG(?:\s\(haftungsbeschränkt\))?|SE|Ltd\.?|Limited|Inc\.?|LLC|S\.\s?A\.|S\.\s?r\.\s?l\.|Sàrl|B\.\s?V\.|N\.\s?V\.)/
		.source;
/** "Steirische Wirtschaftsförderungsgesellschaft m.b.H.": a name and its legal form, no more. */
const LEGAL_NAME = new RegExp(`^(\\p{Lu}[\\p{L}\\d&.,'’ -]{1,90}?\\s${LEGAL_FORM})$`, "u");

/** "FN 44903 i" (Austria's company register), "HRB 12345 B" (Germany's). */
const REGISTER = /\bFN\s?\d{1,7}\s?[a-z]\b|\bHR[AB]\s?\d{1,7}(?:\s[A-Z](?=$|[\s,;]))?/;
const COURT_LABEL =
	/(?:^|\s)(?:Firmenbuchgericht|Firmenbuch-Gericht|Handelsregistergericht|Registergericht|Gericht|Register court|Registration court)\s*:\s*(.{4,100})$/i;
const COURT = /(?:Landes-?\s(?:als\s)?)?(?:Landes|Handels|Amts)gericht(?:\s(?:für\s)?\p{Lu}[\p{L}.-]*){1,3}/u;
const MANAGEMENT =
	/^(?:Vertretungsberechtigte[rn]?\s)?(?:Geschäftsführ(?:ung|er(?:in)?(?:innen|nen)?)|Managing Directors?)\s*:?\s*(.*)$/i;
const PURPOSE =
	/^(?:Unternehmensgegenstand|Gegenstand des Unternehmens|Geschäftszweck|Firmenzweck|Tätigkeitsbereich|Business purpose|Purpose of the company)\s*:?\s*(.*)$/i;

/** "Christoph Ludwig", "Mag. Anna Berger und DI Max Muster": people's names, nothing else. */
function names(value: string | undefined): string | undefined {
	const v = value?.trim();
	if (!v || v.length > 160 || /[\d@:]/.test(v)) {
		return undefined;
	}
	const people = v.split(/\s*(?:,|;|\sund\s|\sand\s|\s&\s)\s*/).filter(Boolean);
	const word = /^(?:\p{Lu}[\p{L}.'’-]*|\([\p{L}.]+\)|von|van|de|der|den|zu|di|da|le)$/u;
	return people.every((p) => {
		const words = p.split(/\s+/);
		return words.length >= 2 && words.length <= 6 && words.every((w) => word.test(w));
	})
		? v
		: undefined;
}

/** What follows a label: on its line, or the next line when the label stands alone. */
function after(lines: string[], label: RegExp): { value: string; next?: string } | undefined {
	for (let i = 0; i < lines.length; i++) {
		const m = lines[i].match(label);
		if (m) {
			return { value: m[1].trim(), next: lines[i + 1] };
		}
	}
	return undefined;
}

/** A link to a profile, as the address a person opens: without its query, readable. */
function profileOf(href: string): [keyof CompanyContact, string] | undefined {
	for (const [key, pattern] of SOCIAL_PROFILES) {
		const m = href.trim().match(pattern);
		if (m) {
			let url = m[0].replace(/^http:/i, "https:");
			try {
				url = decodeURI(url);
			} catch {
				// Kept as written.
			}
			return [key, url];
		}
	}
	return undefined;
}

/**
 * What a page states about the company: its structured data (an Organization, a LocalBusiness)
 * first, then what its text says the way an imprint or a contact page says it.
 */
export function contactOf(html: string, base: string): CompanyContact {
	const contact: CompanyContact = {};
	const put = (key: keyof CompanyContact, value: unknown, max = 200) => {
		if (typeof value === "string" && value.trim() && !contact[key]) {
			contact[key] = value.replace(/\s+/g, " ").trim().slice(0, max);
		}
	};
	for (const item of jsonLdOf(html)) {
		const o = item as Record<string, unknown> | null;
		const type = [o?.["@type"]].flat().join(" ");
		if (!o || !/Organization|Corporation|LocalBusiness|Store|Company|Office|Agency/i.test(type)) {
			continue;
		}
		const address = [o.address].flat()[0] as Record<string, unknown> | undefined;
		if (address && typeof address === "object") {
			put("street", address.streetAddress);
			put("postcode", address.postalCode);
			put("city", address.addressLocality);
		}
		put("phone", o.telephone);
		put("email", typeof o.email === "string" ? o.email.replace(/^mailto:/i, "") : undefined);
		put("vatId", o.vatID ?? o.taxID);
		put("company", o.legalName);
		for (const href of [o.sameAs].flat()) {
			const profile = typeof href === "string" ? profileOf(href) : undefined;
			if (profile) {
				put(...profile);
			}
		}
	}
	const lines = linesOf(html.match(/<body\b[\s\S]*/i)?.[0] ?? html);
	const address = addressOf(lines);
	for (const key of ["street", "postcode", "city"] as const) {
		put(key, address[key]);
	}
	put("phone", labelled(lines, /tel(?:efon)?|phone|fon|t/, PHONE));
	const site = new URL(base).hostname.replace(/^www\./, "");
	const mails = [
		labelled(
			lines.map((l) => l.replace(/\s*[[(]at[\])]\s*/gi, "@")),
			/e-?mail|mail/,
			EMAIL,
		),
		...[...html.matchAll(/href\s*=\s*["']mailto:([^"'?]+)/gi)].map((m) => m[1]),
	].filter((m): m is string => Boolean(m && EMAIL.test(m)));
	put("email", mails.find((m) => m.toLowerCase().endsWith(`@${site}`)) ?? mails[0]);
	const vat = labelled(
		lines,
		/UID(?:[- ]?Nr\.?|[- ]?Nummer)?|USt\.?[- ]?Id(?:Nr\.?|[- ]?Nummer)?|Umsatzsteuer[- ]?Identifikationsnummer|VAT(?: ID| No\.?| number)?|MWST|TVA/,
		/[A-Z]{2,3}[ -]?[\dA-Z][\dA-Z .-]{6,16}[\dA-Z]/,
	);
	put("vatId", vat?.replace(/[\s.-]/g, "").match(/^[A-Z]{2,3}[\dA-Z]{8,13}$/)?.[0]);
	// Who the company is, as an imprint says it: its name above its address, its register entry,
	// who runs it and what it does.
	put("company", address.above?.match(LEGAL_NAME)?.[1]);
	const registered = lines.find((l) => REGISTER.test(l));
	put("register", registered?.match(REGISTER)?.[0]);
	put("court", after(lines, COURT_LABEL)?.value.replace(/[,;|].*$/, ""));
	put("court", registered?.replace(REGISTER, "").match(COURT)?.[0]);
	const managed = after(lines, MANAGEMENT);
	put("management", names(managed?.value) ?? (managed?.value ? undefined : names(managed?.next)));
	const purpose = after(lines, PURPOSE);
	put(
		"purpose",
		// A link's text ends where the tag did: "… Landesrechnungshofs</a>." reads "… Landesrechnungshofs ."
		(purpose && purpose.value.length >= 3 ? purpose.value : purpose?.next)?.replace(/\s+([.,;:!?])(?=\s|$)/g, "$1"),
		1200,
	);
	for (const m of html.matchAll(/<a\b([^>]*)>/gi)) {
		const profile = profileOf(attr(`<a ${m[1]}>`, "href"));
		if (profile) {
			put(...profile);
		}
	}
	return contact;
}
