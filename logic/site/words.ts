// What a company is called and what it does, out of the words of its website.

/** A page title is often "Company – Slogan" or "Home | Company": the company's part of it. */
export function companyOf(title: string): string {
	const parts = title
		.split(/\s+[–—|·-]\s+|:\s+/)
		.map((p) => p.trim())
		.filter(Boolean);
	if (parts.length < 2) {
		return title.trim().slice(0, 120);
	}
	const generic = /^(home|start|startseite|willkommen|welcome)$/i;
	const named = parts.filter((p) => !generic.test(p));
	// The shortest telling part is the name; a slogan is longer.
	return (named.sort((a, b) => a.length - b.length)[0] ?? parts[0]).slice(0, 120);
}

/** A paragraph of Markdown as words: links and emphasis as their text, pictures left out. */
const plain = (p: string) =>
	p
		.replace(/!\[[^\]]*\]\([^)]*\)/g, "")
		.replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
		.replace(/[*_`]+/g, "")
		.replace(/\s+/g, " ")
		.trim();

/** Sentences about the company, not a teaser, a menu or a cookie notice. */
const prose = (p: string) =>
	/[.!?…]$|[.!?]\s/.test(p) &&
	p.split(" ").length >= 8 &&
	!/cookie|datenschutz|privacy|einwilligung|consent|zustimmung/i.test(p);

/** At most `max` characters, cut after a sentence where it is longer. */
function cut(text: string, max = 600): string {
	if (text.length <= max) {
		return text;
	}
	const part = text.slice(0, max);
	const end = Math.max(part.lastIndexOf(". "), part.lastIndexOf("! "), part.lastIndexOf("? "));
	return end > max / 2 ? part.slice(0, end + 1) : part;
}

/**
 * The about text: a description that says something, else a paragraph of the home page, else
 * what the imprint gives as the company's purpose (its "Unternehmensgegenstand"); a slogan only
 * where nothing longer is there.
 */
export function aboutOf(description: string, text: string, purpose = ""): string {
	// A heading, a list or a paragraph that is mostly links (a menu, a footer) is no account.
	const linked = (p: string) =>
		[...p.matchAll(/\[([^\]]*)\]\([^)]*\)/g)].reduce((n, m) => n + m[1].length, 0) > plain(p).length / 2;
	const paragraphs = text
		.split(/\n{2,}/)
		.filter((p) => !(/^\s*(#|!?\[|[-*+] |\d+\. )/.test(p) || linked(p)))
		.map((p) => plain(p.replace(/^>\s*/, "")))
		.filter(prose);
	const [desc, does] = [description.trim(), purpose.trim()];
	return cut(
		[
			desc.length >= 120 ? desc : "",
			paragraphs.find((p) => p.length >= 120),
			does.length >= 120 ? does : "",
			desc.length >= 40 ? desc : "",
			paragraphs.find((p) => p.length >= 80),
			desc,
			does,
		].find(Boolean) ?? "",
	);
}
