// HTML as Markdown: what a Word file becomes, and the pages of a website.

const NAMED: Readonly<Record<string, string>> = {
	amp: "&",
	lt: "<",
	gt: ">",
	quot: '"',
	apos: "'",
	nbsp: " ",
	shy: "",
	auml: "ä",
	ouml: "ö",
	uuml: "ü",
	Auml: "Ä",
	Ouml: "Ö",
	Uuml: "Ü",
	szlig: "ß",
	eacute: "é",
	egrave: "è",
	agrave: "à",
	ccedil: "ç",
	euro: "€",
	copy: "©",
	reg: "®",
	trade: "™",
	sect: "§",
	deg: "°",
	middot: "·",
	bull: "•",
	hellip: "…",
	ndash: "–",
	mdash: "—",
	laquo: "«",
	raquo: "»",
	bdquo: "„",
	ldquo: "“",
	rdquo: "”",
	sbquo: "‚",
	lsquo: "‘",
	rsquo: "’",
	times: "×",
};

/** The character a reference (`&uuml;`, `&#252;`, `&#xfc;`) stands for; one that is none stays as written. */
export function characterOf(reference: string): string {
	const name = reference.slice(1, -1);
	const code = /^#(?:x([0-9a-f]+)|(\d+))$/i.exec(name);
	if (code === null) return NAMED[name] ?? reference;
	const at = code[1] === undefined ? Number(code[2]) : Number.parseInt(code[1], 16);
	return at > 0 && at <= 0x10ffff ? String.fromCodePoint(at) : "";
}

/** Plain HTML, its tags without attributes but a link's `href`, as Markdown. */
export function markdownOf(html: string): string {
	return html
		.replace(/<img[^>]*>/g, "")
		.replace(/<table>([\s\S]*?)<\/table>/g, (_all, table: string) => tableOf(table))
		.replace(
			/<h([1-6])>([\s\S]*?)<\/h\1>/g,
			(_all, level: string, text: string) => `\n\n${"#".repeat(+level)} ${text}\n\n`,
		)
		.replace(/<(strong|b)>([\s\S]*?)<\/\1>/g, "**$2**")
		.replace(/<(em|i)>([\s\S]*?)<\/\1>/g, "*$2*")
		.replace(/<a href="([^"]*)">([\s\S]*?)<\/a>/g, "[$2]($1)")
		.replace(/<li>/g, "\n- ")
		.replace(/<br\s*\/?>/g, "\n")
		.replace(/<\/?(p|ul|ol)>/g, "\n\n")
		.replace(/<[^>]+>/g, "")
		.replace(/&[^;\s]{2,10};/g, characterOf)
		.replace(/\n{3,}/g, "\n\n");
}

function tableOf(html: string): string {
	const rows = [...html.matchAll(/<tr>([\s\S]*?)<\/tr>/g)].map(([, row]) =>
		[...row!.matchAll(/<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/g)].map(([, cell]) =>
			cell!
				.replace(/<[^>]+>/g, " ")
				.replaceAll("|", "\\|")
				.replace(/\s+/g, " ")
				.trim(),
		),
	);
	if (rows.length === 0) return "";
	const width = Math.max(...rows.map((row) => row.length));
	const line = (row: readonly string[]) =>
		`| ${Array.from({ length: width }, (_, at) => row[at] ?? "").join(" | ")} |`;
	return `\n\n${[line(rows[0]!), `|${" --- |".repeat(width)}`, ...rows.slice(1).map(line)].join("\n")}\n\n`;
}
