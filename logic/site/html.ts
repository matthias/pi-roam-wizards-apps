// A page of a website taken apart: its tags, its structured data, its logos.

import { paletteOf } from "./css.ts";

export const attr = (tag: string, name: string) =>
	tag
		.match(new RegExp(`\\b${name}\\s*=\\s*("([^"]*)"|'([^']*)'|([^\\s>]+))`, "i"))
		?.slice(2)
		.find(Boolean) ?? "";

export function absolute(href: string, base: string): string | null {
	try {
		const url = new URL(href.trim(), base);
		return url.protocol === "http:" || url.protocol === "https:" ? url.toString() : null;
	} catch {
		return null;
	}
}
export const tagsOf = (html: string, name: string) =>
	[...html.matchAll(new RegExp(`<${name}\\b[^>]*>`, "gi"))].map((m) => m[0]);

/** A `<meta>` by its name or property. */
export function metaOf(html: string, key: string): string {
	const tag = tagsOf(html, "meta").find((t) =>
		[attr(t, "name"), attr(t, "property")].some((v) => v.toLowerCase() === key),
	);
	return tag ? attr(tag, "content") : "";
}

export const titleOf = (html: string) =>
	html
		.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1]
		.replace(/\s+/g, " ")
		.trim() ?? "";

/** The text of a link, as a reader sees it. */
export const linkText = (inner: string) =>
	inner
		.replace(/<[^>]+>/g, " ")
		.replace(/\s+/g, " ")
		.trim()
		.slice(0, 120);

/** The `<script type="application/ld+json">` blocks of a page, parsed; a `@graph` is spread out. */
export function jsonLdOf(html: string): unknown[] {
	const out: unknown[] = [];
	for (const m of html.matchAll(
		/<script\b[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi,
	)) {
		let parsed: unknown;
		try {
			parsed = JSON.parse(m[1].trim());
		} catch {
			continue;
		}
		for (const item of Array.isArray(parsed) ? parsed : [parsed]) {
			const graph = (item as { "@graph"?: unknown } | null)?.["@graph"];
			out.push(...(Array.isArray(graph) ? graph : [item]));
		}
		if (out.length >= 50) {
			break;
		}
	}
	return out.slice(0, 50);
}

/** A picture, or what holds it, that calls itself a logo. */
const saysLogo = (tag: string) =>
	/logo/i.test(
		[attr(tag, "src"), attr(tag, "alt"), attr(tag, "class"), attr(tag, "id"), attr(tag, "aria-label")]
			.filter(Boolean)
			.join(" "),
	);

/** The page's big picture: the one it loads first, or one drawn wide as a hero or banner. */
const hero = (tag: string) =>
	attr(tag, "fetchpriority").toLowerCase() === "high" ||
	Number(attr(tag, "width")) >= 1200 ||
	/\b(hero|banner|slider)\b/i.test(`${attr(tag, "class")} ${attr(tag, "id")}`);

/** A picture drawn as a photo (a hero, a teaser, anything cropped to fill its box): no logo. */
const large = (tag: string) =>
	hero(tag) ||
	Number(attr(tag, "width")) >= 800 ||
	Number(attr(tag, "height")) >= 500 ||
	/\bobject-cover\b/i.test(attr(tag, "class"));

/** A picture that is a logo: it says so and is no photo that merely names one. */
const isLogo = (tag: string) => saysLogo(tag) && !large(tag);

/**
 * The colours a drawing inherits from where it sits: `fill` and `color` that the classes of its
 * link (and its own) give it, followed through the stylesheet's variables.
 */
function inheritedPaint(
	classes: string,
	css: string,
	colour: (value: string, seen: string[]) => string | null,
): { fill?: string; color?: string } {
	const paint: { fill?: string; color?: string } = {};
	for (const cls of classes.split(/\s+/).filter((c) => /^[\w-]+$/.test(c))) {
		const rule = css.match(new RegExp(`(?:^|[}\\s,])\\.${cls}\\s*\\{([^{}]*)\\}`))?.[1] ?? "";
		for (const prop of ["fill", "color"] as const) {
			const value = rule.match(new RegExp(`(?:^|;)\\s*${prop}\\s*:\\s*([^;]+)`))?.[1];
			const found = value && !paint[prop] ? colour(value, []) : null;
			if (found) {
				paint[prop] = found;
			}
		}
	}
	return paint;
}

/** An inline drawing with the colours it inherits written onto it, where it sets none itself. */
function painted(svg: string, paint: { fill?: string; color?: string }): string {
	const open = svg.match(/^<svg\b[^>]*>/i)?.[0] ?? "";
	const add = [
		paint.fill && !/\sfill\s*=/i.test(open) ? ` fill="${paint.fill}"` : "",
		paint.color && !/\scolor\s*=/i.test(open) ? ` color="${paint.color}"` : "",
	].join("");
	return add ? svg.replace(/^<svg\b/i, `<svg${add}`) : svg;
}

/**
 * The logos a page shows, best first: the logo its structured data names, what its home link
 * shows (the header's logo, an inline drawing too, in the colours the page gives it), pictures
 * that say "logo" without being big pictures, and its icons. `inline`: SVGs drawn into the page
 * count, as `data:` addresses — for a person to pick from and for the setup to keep, too long
 * for a model to read. `css`: the page's CSS, for the colours an inline drawing inherits.
 */
export function logosOf(html: string, base: string, inline = false, css = ""): { url: string; hint: string }[] {
	const logos: { url: string; hint: string }[] = [];
	const add = (href: string, hint: string) => {
		const url = href.startsWith("data:image/svg+xml") ? href : absolute(href, base);
		if (url && !logos.some((l) => l.url === url)) {
			logos.push({ url, hint });
		}
	};
	for (const item of jsonLdOf(html)) {
		const logo = (item as { logo?: unknown } | null)?.logo;
		const href = typeof logo === "string" ? logo : (logo as { url?: unknown } | null)?.url;
		if (typeof href === "string") {
			add(href, "the logo the page names in its structured data");
		}
	}
	const { colour } = paletteOf(css);
	// What the link home shows is the logo on most sites, said so or not: the first one that
	// shows a picture (the header's), and others only where they say "logo".
	let shown = false;
	for (const m of html.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi)) {
		const href = absolute(attr(`<a ${m[1]}>`, "href"), base);
		if (!href || new URL(href).pathname !== "/" || new URL(href).host !== new URL(base).host) {
			continue;
		}
		if (shown && !saysLogo(`<a ${m[1]}>`)) {
			continue;
		}
		const img = tagsOf(m[2], "img")[0];
		const src = img && (attr(img, "src") || attr(img, "data-src"));
		if (src && !src.startsWith("data:") && !large(img)) {
			add(src, "image in the link to the home page");
		}
		const svg = inline ? m[2].match(/<svg\b[\s\S]*?<\/svg>/i)?.[0] : undefined;
		if (svg) {
			const classes = `${attr(`<a ${m[1]}>`, "class")} ${attr(svg, "class")}`;
			add(svgUrl(painted(svg, inheritedPaint(classes, css, colour))), "drawing in the link to the home page");
		}
		shown ||= Boolean(img) || Boolean(svg) || /<svg\b/i.test(m[2]);
	}
	for (const tag of tagsOf(html, "img")) {
		const src = attr(tag, "src") || attr(tag, "data-src");
		if (src && !src.startsWith("data:") && isLogo(tag)) {
			const alt = attr(tag, "alt");
			add(src, `image on the page${alt ? `, alt "${alt}"` : ""}`);
		}
	}
	if (inline) {
		for (const m of html.matchAll(/<svg\b[^>]*>[\s\S]*?<\/svg>/gi)) {
			const open = m[0].match(/^<svg\b[^>]*>/i)?.[0] ?? "";
			const title = m[0].match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? "";
			if (saysLogo(open) || /logo/i.test(title)) {
				add(svgUrl(painted(m[0], inheritedPaint(attr(open, "class"), css, colour))), "drawing on the page");
			}
		}
	}
	for (const tag of tagsOf(html, "link")) {
		const rel = attr(tag, "rel").toLowerCase();
		if (/apple-touch-icon|mask-icon|(^|\s)icon/.test(rel)) {
			add(attr(tag, "href"), `${rel} ${attr(tag, "sizes")}`.trim());
		}
	}
	return logos;
}

/** An inline SVG as a picture of its own: with its namespace, as a `data:` address. */
function svgUrl(svg: string): string {
	const own = /\bxmlns\s*=/.test(svg.match(/^<svg\b[^>]*>/i)?.[0] ?? "")
		? svg
		: svg.replace(/^<svg\b/i, '<svg xmlns="http://www.w3.org/2000/svg"');
	return `data:image/svg+xml;base64,${Buffer.from(own).toString("base64")}`;
}

/** The name a site gives itself, where it says so apart from its title. */
export function siteNameOf(html: string): string {
	const website = jsonLdOf(html).find((item) =>
		/WebSite/.test([(item as { "@type"?: unknown } | null)?.["@type"]].flat().join(" ")),
	) as { name?: unknown } | undefined;
	return (
		[
			metaOf(html, "og:site_name"),
			metaOf(html, "application-name"),
			typeof website?.name === "string" ? website.name : "",
		]
			.map((name) => name.replace(/\s+/g, " ").trim())
			.find(Boolean) ?? ""
	);
}
