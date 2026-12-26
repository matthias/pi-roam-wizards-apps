// The texts people write with the page's editor, as a document may print them: a handful of plain tags, everything else
// as the text it is.

const KEPT = new Set(
	"p br strong b em i u s ul ol li h1 h2 h3 h4 blockquote code table thead tbody tr th td hr".split(" "),
);
const VOID = new Set(["br", "hr"]);
/** Gone with what is in them. */
const DROPPED = /<(script|style|template|iframe|svg|math|noscript|textarea|title)\b[\s\S]*?(?:<\/\1\s*>|$)/gi;
const ENTITY = /&(?!(?:[a-z]+|#\d+|#x[\da-f]+);)/gi;

export const escaped = (text: unknown): string =>
	String(text ?? "")
		.replaceAll("&", "&amp;")
		.replaceAll("<", "&lt;")
		.replaceAll(">", "&gt;")
		.replaceAll('"', "&quot;");

/** `html` with only the kept tags, none of their attributes, each closed. Lines of a plain text become breaks. */
export function printable(html: string): string {
	if (!/<[a-z/!]/i.test(html)) return escapedText(html.trim()).replaceAll("\n", "<br>");
	const open: string[] = [];
	const parts = html
		.replace(/<!--[\s\S]*?(?:-->|$)/g, "")
		.replace(DROPPED, "")
		.split(/(<\/?[a-z][^<>]*>)/i)
		.map((part) => {
			const tag = /^<(\/?)([a-z][a-z\d]*)[^<>]*>$/i.exec(part);
			if (tag === null) return escapedText(part);
			const name = tag[2]!.toLowerCase();
			if (!KEPT.has(name)) return "";
			if (VOID.has(name)) return `<${name}>`;
			if (tag[1] === "") {
				open.push(name);
				return `<${name}>`;
			}
			const at = open.lastIndexOf(name);
			if (at < 0) return "";
			return open
				.splice(at)
				.reverse()
				.map((one) => `</${one}>`)
				.join("");
		});
	return (
		parts.join("") +
		open
			.reverse()
			.map((name) => `</${name}>`)
			.join("")
	);
}

const escapedText = (text: string) =>
	text.replace(ENTITY, "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");

/** Whether a text says anything once its tags are gone. */
export const says = (html: unknown): html is string =>
	typeof html === "string" &&
	html
		.replace(/<[^>]*>/g, "")
		.replace(/&nbsp;/g, " ")
		.trim() !== "";
