// The pages of a website as a source of knowledge: from one address on, link by link, as long as they stand below it.

import { metaOf, siteNameOf, titleOf } from "./html.ts";
import {
	Answered,
	companyOwnTitle,
	first,
	type Get,
	type Loaded,
	linksOf,
	load,
	plain,
	samePage,
	wordsOf,
} from "./read.ts";

export type WebPage = { readonly url: string; readonly title: string; readonly text: string };
export type WebPages = {
	/** What the site calls itself. */
	readonly name: string;
	readonly pages: readonly WebPage[];
	/** Known addresses that couldn't be read this time. */
	readonly unread: readonly string[];
	/** Pages linked to but not read: there were too many. */
	readonly more: number;
};

const AT_ONCE = 4;
const TEXT_MAX = 200_000;
/** Pages of the site's own machinery. */
const SKIPPED =
	/cookie|\/(log|sign)-?in\b|anmelden|warenkorb|\/cart\b|checkout|\/kasse\b|wp-admin|\/feed\b|\/tag\/|\/author\//;

/** The folder an address stands in: a site's own, or `/docs/` for `/docs` and `/docs/start.html`. */
function below(url: string): (other: string) => boolean {
	const { pathname } = new URL(url);
	const folder = /\.\w+$/.test(pathname) ? pathname.replace(/[^/]*$/, "") : pathname.replace(/\/?$/, "/");
	return (other) => `${new URL(other).pathname}/`.startsWith(folder);
}

export async function readPages(
	get: Get,
	address: string,
	{
		known = [],
		skip = () => false,
		most = 200,
	}: {
		/** Pages read before: looked at again even where nothing links to them any more. */
		readonly known?: readonly string[];
		readonly skip?: (url: string) => boolean;
		readonly most?: number;
	} = {},
): Promise<WebPages> {
	const start = await first(get, address);
	const inside = below(start.url);
	const called = plain(siteNameOf(start.html));
	const name = called || plain(titleOf(start.html)) || new URL(start.url).host;
	const seen = new Set([samePage(start.url)]);
	const said = new Set<string>();
	const pages: WebPage[] = [];
	const unread: string[] = [];
	const waiting: { readonly url: string; readonly text: string; readonly known: boolean }[] = [];
	const queue = (url: string, text: string, before: boolean) => {
		if (seen.has(samePage(url)) || skip(url)) return;
		seen.add(samePage(url));
		waiting.push({ url, text, known: before });
	};
	const take = (page: Loaded, linked: string, url: string) => {
		for (const link of linksOf(page, SKIPPED)) if (inside(link.url)) queue(link.url, link.text, false);
		const text = wordsOf(page).slice(0, TEXT_MAX);
		// An empty page, or one that answers with another's words.
		if (text.length < 40 || said.has(text) || /noindex/i.test(metaOf(page.html, "robots"))) return;
		said.add(text);
		const title = companyOwnTitle(plain(titleOf(page.html)), called) || linked || new URL(url).pathname;
		pages.push({ url, title: title.slice(0, 200), text });
	};
	if (!skip(start.url)) take(start, name, start.url);
	for (const url of known) queue(url, "", true);
	let read = 1;
	while (waiting.length > 0 && read < most) {
		const some = waiting.splice(0, Math.min(AT_ONCE, most - read));
		read += some.length;
		const loaded = await Promise.all(some.map(({ url }) => load(get, url).catch((error: unknown) => error)));
		for (const [at, page] of loaded.entries()) {
			const { url, text, known: before } = some[at]!;
			if (page instanceof Error || page === undefined) {
				const gone = page instanceof Answered && (page.status === 404 || page.status === 410);
				if (before && !gone) unread.push(url);
				continue;
			}
			const { url: led, html } = page as Loaded;
			// Led elsewhere: a page read under its own address, or one of another site.
			if (samePage(led) !== samePage(url)) {
				if (seen.has(samePage(led)) || !inside(led) || new URL(led).host !== new URL(start.url).host) continue;
				seen.add(samePage(led));
			}
			take({ url: led, html }, text, url);
		}
	}
	// Those left waiting keep what was read before.
	unread.push(...waiting.filter((one) => one.known).map(({ url }) => url));
	return { name, pages, unread, more: waiting.filter((one) => !one.known).length };
}
