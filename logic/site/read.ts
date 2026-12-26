// A company's website read for its setup: who it is, how it looks, and the pages worth keeping. Patterns only, no model:
// what the site doesn't state stays open. Fetching is the caller's (`Get`).

import { characterOf, markdownOf } from "../markdown.ts";
import { brandColors, coloursOf, fontsOf, hex } from "./css.ts";
import { absolute, attr, linkText, logosOf, metaOf, siteNameOf, tagsOf, titleOf } from "./html.ts";
import { ALL_KEYS, type CompanyContact, contactOf } from "./imprint.ts";
import { aboutOf, companyOf } from "./words.ts";

export type Get = (address: string) => Promise<{
	readonly url: string;
	readonly status: number;
	readonly type: string;
	readonly bytes: Uint8Array;
}>;

/** What a page of a website is about, as its address and the links to it say. */
export const TOPICS = [
	"home",
	"imprint",
	"contact",
	"about",
	"services",
	"prices",
	"references",
	"team",
	"questions",
	"terms",
	"other",
] as const;
export type Topic = (typeof TOPICS)[number];

export type SitePage = { readonly url: string; readonly title: string; readonly topic: Topic; readonly text: string };

export type Site = {
	readonly url: string;
	/** The language it is written in, two letters. */
	readonly language: string;
	/** Fields of the company's profile, by their names there. */
	readonly profile: Readonly<Record<string, string>>;
	readonly facts: readonly { readonly label: "court"; readonly value: string }[];
	readonly links: readonly { readonly label: string; readonly url: string }[];
	readonly colors: readonly { readonly name: string; readonly value: string }[];
	readonly fonts: readonly { readonly family: string; readonly weights: string; readonly headings: boolean }[];
	readonly pages: readonly SitePage[];
};

/** At most so many pages are read beside the first. */
const PAGES = 14;
const AT_ONCE = 4;
/** A logo is kept in the profile itself. */
const LOGO_MAX = 500_000;

const ABOUT: readonly (readonly [Topic, RegExp])[] = [
	["imprint", /impressum|imprint|legal-notice|offenlegung/],
	["contact", /kontakt|contact|anfahrt|standort|location/],
	["terms", /\bagb\b|geschaeftsbedingungen|geschäftsbedingungen|terms/],
	["prices", /preis|price|pricing|tarif/],
	["questions", /\bfaq|haeufige-fragen|häufige fragen|\bhilfe\b|\bhelp\b/],
	["team", /\bteam|mitarbeiter|people|ansprechpartner/],
	["references", /referenz|reference|portfolio|projekte|projects|case-stud|kunden|clients|arbeiten|\bwork\b/],
	["about", /ueber-uns|über uns|ueber|about|unternehmen|company|geschichte|history|philosophie|leitbild|wer-wir/],
	["services", /leistung|service|angebot|produkt|product|loesung|lösung|solution|sortiment|kompetenz/],
];
/** Pages that say nothing of the company. */
const SKIPPED =
	/datenschutz|privacy|cookie|login|anmelden|sign-?in|register|warenkorb|cart|checkout|kasse|account|konto\b|wp-admin|feed|\/tag\/|\/author\/|newsletter|suche|search|sitemap|\/20\d\d\//;
const FILES = /\.(pdf|jpe?g|png|gif|svg|webp|zip|docx?|xlsx?|pptx?|mp4|mp3|ics|vcf|xml|json)$/i;

export const topicOf = (path: string, text: string): Topic => {
	const said = `${path} ${text}`.toLowerCase();
	return ABOUT.find(([, says]) => says.test(said))?.[0] ?? "other";
};

export type Loaded = { readonly url: string; readonly html: string };

/** A page that answered it isn't there, or not for us. */
export class Answered extends Error {
	readonly status: number;
	constructor(url: string, status: number) {
		super(`${url}: ${status}`);
		this.status = status;
	}
}

export async function load(get: Get, address: string): Promise<Loaded> {
	const { url, status, type, bytes } = await get(address);
	if (status >= 400) throw new Answered(url, status);
	if (type !== "" && !/html|xml/i.test(type)) throw new Error(`${url} is no web page.`);
	return { url, html: textOf(bytes, type) };
}

/** Bytes as text, in the character set the answer or the page itself names. */
function textOf(bytes: Uint8Array, type: string): string {
	const head = new TextDecoder("latin1").decode(bytes.subarray(0, 2_000));
	const named = /charset=["']?([\w-]+)/i.exec(type)?.[1] ?? /<meta[^>]+charset=["']?([\w-]+)/i.exec(head)?.[1];
	try {
		return new TextDecoder(named ?? "utf-8").decode(bytes);
	} catch {
		return new TextDecoder().decode(bytes);
	}
}

/** The first page at an address as people write it: `mueller.at`. */
export async function first(get: Get, address: string): Promise<Loaded> {
	const given = address.trim();
	if (/^https?:\/\//i.test(given)) return load(get, given);
	const bare = given.replace(/^\/+/, "");
	const tries = [`https://${bare}`, ...(bare.startsWith("www.") ? [] : [`https://www.${bare}`]), `http://${bare}`];
	let failed: unknown;
	for (const one of tries) {
		try {
			return await load(get, one);
		} catch (error) {
			failed ??= error;
		}
	}
	throw failed;
}

const hostOf = (url: string) => new URL(url).host.replace(/^www\./, "");
/** The same for every way to write a page's address. */
export const samePage = (url: string) => {
	const { host, pathname } = new URL(url);
	return `${host.replace(/^www\./, "")}${pathname.replace(/\/(index\.\w+)?$/, "")}`.toLowerCase();
};

type Link = { readonly url: string; readonly text: string; readonly topic: Topic };

const languageOf = (html: string) => /<html\b[^>]*\blang=["']?([a-z]{2})/i.exec(html)?.[1]?.toLowerCase();

/** The pages of the same site a page links to, the telling ones first. */
export function linksOf({ url: base, html }: Loaded, skipped = SKIPPED): Link[] {
	const language = languageOf(html);
	const links = new Map<string, Link>();
	for (const [, open, inner] of html.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi)) {
		const url = absolute(attr(`<a ${open}>`, "href").replaceAll("&amp;", "&"), base)?.replace(/[#?].*$/, "");
		if (url === undefined || hostOf(url) !== hostOf(base) || links.has(samePage(url))) continue;
		if (samePage(url) === samePage(base)) continue;
		const { pathname } = new URL(url);
		const text = plain(linkText(inner!));
		if (FILES.test(pathname) || skipped.test(`${pathname} ${text}`.toLowerCase())) continue;
		// The same page in another language.
		const other = /^\/([a-z]{2})(-[a-z]{2})?(\/|$)/i.exec(pathname)?.[1]?.toLowerCase();
		if (other !== undefined && language !== undefined && other !== language) continue;
		links.set(samePage(url), { url, text, topic: topicOf(pathname, text) });
	}
	const deep = ({ url }: Link) => new URL(url).pathname.split("/").filter(Boolean).length;
	return [...links.values()].sort((a, b) => TOPICS.indexOf(a.topic) - TOPICS.indexOf(b.topic) || deep(a) - deep(b));
}

export const plain = (text: string) =>
	text
		.replace(/&[^;\s]{2,10};/g, characterOf)
		.replace(/\s+/g, " ")
		.trim();

const without = (html: string, tags: string) =>
	html.replace(new RegExp(`<(${tags})\\b[^>]*>[\\s\\S]*?<\\/\\1>`, "gi"), " ");

/** What a page says, without its menus, forms and scripts, as Markdown. */
export function wordsOf({ url, html }: Loaded): string {
	const body = without(html, "script|style|svg|noscript|template|iframe|select|button|form|dialog").replace(
		/<!--[\s\S]*?-->/g,
		"",
	);
	const main = /<main\b[^>]*>([\s\S]*)<\/main>/i.exec(body)?.[1];
	const part = main ?? without(/<body\b[^>]*>([\s\S]*)/i.exec(body)?.[1] ?? body, "nav|header|footer|aside");
	const simple = part
		.replace(/\s+/g, " ")
		.replace(/<(\/?)([a-z][a-z0-9]*)\b([^>]*)>/gi, (_all, end: string, name: string, attributes: string) => {
			const tag = name.toLowerCase();
			if (/^(div|section|article|address|dl|dd|dt|figure|figcaption|blockquote|header|footer|nav|aside)$/.test(tag))
				return "<p>";
			if (/^t(head|body|foot)$/.test(tag)) return "";
			if (tag !== "a" || end !== "") return `<${end}${tag}>`;
			const href = attr(`<a ${attributes}>`, "href");
			// A place on the same page is a menu or a button.
			const to = href.startsWith("#") ? null : absolute(href, url);
			return `<a href="${to === null ? "" : to.replaceAll('"', "%22")}">`;
		});
	return markdownOf(simple)
		.replace(/\[\s*([^\]]*?)\s*\]\(\)/g, "$1")
		.replace(/\[[\s*]*\]\([^)]*\)/g, "")
		.replace(/\*\*\s*\*\*/g, "")
		.replace(/^(#{1,6} |- |\*\*)\s*$/gm, "")
		.replace(/^[ \t]+|[ \t]+$/gm, "")
		.replace(/ {2,}/g, " ")
		.replace(/\n{3,}/g, "\n\n")
		.trim();
}

async function cssOf(get: Get, { url: base, html }: Loaded): Promise<string> {
	const sheets = tagsOf(html, "link")
		.filter((tag) => /stylesheet/i.test(attr(tag, "rel")))
		.flatMap((tag) => absolute(attr(tag, "href").replaceAll("&amp;", "&"), base) ?? [])
		.slice(0, 5);
	const own = [...html.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)].map(([, css]) => css!);
	const styled = [...html.matchAll(/\bstyle\s*=\s*"([^"]*)"/gi)].map(([, css]) => css!);
	const read = await Promise.all(
		sheets.map(async (sheet) => {
			try {
				const { status, bytes } = await get(sheet);
				return status < 400 ? new TextDecoder().decode(bytes).slice(0, 400_000) : "";
			} catch {
				return "";
			}
		}),
	);
	return [...own, ...styled, ...read].join("\n");
}

const BASE64_PART = 0x80_00;
function dataOf(type: string, bytes: Uint8Array): string {
	let text = "";
	for (let at = 0; at < bytes.length; at += BASE64_PART)
		text += String.fromCharCode(...bytes.subarray(at, at + BASE64_PART));
	return `data:${type};base64,${btoa(text)}`;
}

/** The best logo that can be loaded, as a data URL. */
async function logoOf(get: Get, { url, html }: Loaded, css: string): Promise<string | undefined> {
	for (const { url: address } of logosOf(html, url, true, css).slice(0, 5)) {
		if (address.startsWith("data:")) {
			if (address.length < LOGO_MAX) return address;
			continue;
		}
		try {
			const { status, type, bytes } = await get(address);
			const kind = /^image\/[\w.+-]+/i.exec(type)?.[0]?.toLowerCase();
			if (status < 400 && kind !== undefined && bytes.length > 0 && bytes.length < LOGO_MAX)
				return dataOf(kind, bytes);
		} catch {
			// The next one.
		}
	}
	return undefined;
}

const NETWORKS: readonly (readonly [keyof CompanyContact, string])[] = [
	["linkedin", "LinkedIn"],
	["facebook", "Facebook"],
	["instagram", "Instagram"],
	["youtube", "YouTube"],
	["xing", "XING"],
	["x", "X"],
	["tiktok", "TikTok"],
];

/** Where the company is: its VAT ID says it, else the end of its domain. */
function countryOf({ vatId = "" }: CompanyContact, url: string): string | undefined {
	const by = /^(AT|DE|CH|LI|IT|FR|NL|BE|LU|ES|PT|PL|CZ|SK|SI|HR|HU|GB|DK|SE|FI|IE)/.exec(vatId)?.[1];
	return by ?? /\.(at|de|ch|li|it|fr|nl|be|lu|es|pl|cz|sk|si|hr|hu)$/.exec(new URL(url).hostname)?.[1]?.toUpperCase();
}

/** The first line of an imprint that is a firm's name with its legal form. */
const firmIn = (words: string): string | undefined =>
	words
		.split("\n")
		.map((line) => line.replace(/[*#|]/g, "").trim())
		.find(
			(line) =>
				line.length < 80 && /[\s-](GmbH|AG|KG|OG|OHG|UG|SE|e\.\s?U\.|e\.\s?V\.|Ltd\.?|Inc\.?|LLC)$/.test(line),
		);

function legalKindOf(name: string): string | undefined {
	if (/\be\.\s?U\.?$/.test(name)) return "sole_proprietorship";
	if (/\be\.\s?V\.?$|\bVerein\b/.test(name)) return "association";
	return /\b(GmbH|AG|KG|OG|UG|SE|Ltd|Limited|Inc|LLC|GesbR)\b|m\.?\s?b\.?\s?H/.test(name) ? "company" : undefined;
}

export async function readSite(address: string, get: Get): Promise<Site> {
	const home = await first(get, address);
	const links = linksOf(home).slice(0, PAGES);
	const css = await cssOf(get, home);
	const logo = await logoOf(get, home, css);
	const read: (Loaded & Link)[] = [];
	for (let at = 0; at < links.length; at += AT_ONCE) {
		const some = await Promise.all(
			links.slice(at, at + AT_ONCE).map(async (link) => {
				try {
					return { ...link, ...(await load(get, link.url)) };
				} catch {
					return undefined;
				}
			}),
		);
		read.push(...some.filter((page) => page !== undefined));
	}

	const contact: CompanyContact = { ...contactOf(home.html, home.url) };
	for (const page of read) {
		if (page.topic !== "imprint" && page.topic !== "contact") continue;
		const said = contactOf(page.html, page.url);
		for (const key of ALL_KEYS) if (contact[key] === undefined && said[key] !== undefined) contact[key] = said[key];
	}

	const words = wordsOf(home);
	const title = plain(titleOf(home.html));
	const called = companyOf(plain(siteNameOf(home.html)) || title || hostOf(home.url));
	const description = plain(metaOf(home.html, "description") || metaOf(home.html, "og:description"));
	const imprint = read.find(({ topic }) => topic === "imprint");
	const name = contact.company ?? (imprint === undefined ? undefined : firmIn(wordsOf(imprint))) ?? called;
	const profile: Record<string, string | undefined> = {
		name,
		brand_name: called === name ? undefined : called,
		about: aboutOf(description, words, contact.purpose),
		company_type: legalKindOf(name),
		managing_director: contact.management,
		address_street: contact.street,
		address_zip: contact.postcode,
		address_city: contact.city,
		address_country: countryOf(contact, home.url),
		email: contact.email,
		phone: contact.phone,
		website: new URL(home.url).origin,
		imprint_url: imprint?.url,
		vat_id: contact.vatId,
		company_registration_number: contact.register,
		logo_url: logo,
	};

	const pages: SitePage[] = [];
	const seen = new Set<string>();
	for (const page of [{ ...home, text: "", topic: "home" as const }, ...read]) {
		const text = page.topic === "home" ? words : wordsOf(page);
		// An empty page, or one that answers with another's words.
		if (text.length < 80 || seen.has(text)) continue;
		seen.add(text);
		const own = companyOwnTitle(plain(titleOf(page.html)), called) || page.text || new URL(page.url).pathname;
		pages.push({ url: page.url, topic: page.topic, title: own.slice(0, 200), text: text.slice(0, 200_000) });
	}
	return {
		url: home.url,
		language: languageOf(home.html) ?? "de",
		profile: Object.fromEntries(Object.entries(profile).filter((one): one is [string, string] => Boolean(one[1]))),
		facts: contact.court === undefined ? [] : [{ label: "court", value: contact.court }],
		links: NETWORKS.flatMap(([key, label]) => (contact[key] === undefined ? [] : [{ label, url: contact[key] }])),
		colors: brandColors({ themeColor: hex(metaOf(home.html, "theme-color")), ...coloursOf(css) }),
		fonts: fontsOf(css, home.html)
			.filter(({ weights }) => weights.length > 0)
			.slice(0, 2)
			.map(({ family, weights, headings }) => ({ family, weights: weights.join(","), headings: headings === true })),
		pages,
	};
}

/** A page's title without the company's name the site puts on each: "Leistungen – Müller" is "Leistungen". */
export function companyOwnTitle(title: string, called: string): string {
	const parts = title.split(/\s+[–—|·»-]\s+/).filter((part) => part.toLowerCase() !== called.toLowerCase());
	return parts[0] ?? title;
}
