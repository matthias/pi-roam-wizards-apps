// The text of a file people drop into an app, as Markdown: a PDF's own, a Word file's, plain text. A scan has none.

import mammoth from "mammoth";
import { getDocumentProxy } from "unpdf";
import { markdownOf } from "../logic/markdown.ts";

type Line = { readonly text: string; readonly size: number; readonly y: number };

/** The text in a file, or `undefined` where it has none this reads. */
export async function textOf(name: string, bytes: Uint8Array): Promise<string | undefined> {
	const ending = /\.([a-z0-9]+)$/i.exec(name)?.[1]?.toLowerCase();
	const text = await (async () => {
		switch (ending) {
			case "md":
			case "markdown":
			case "txt":
				return new TextDecoder().decode(bytes);
			case "pdf":
				return pdfText(bytes);
			case "docx": {
				const { value } = await mammoth.convertToHtml({ buffer: Buffer.from(bytes) });
				return markdownOf(value);
			}
			default:
				return "";
		}
	})().catch(() => "");
	const plain = text.replaceAll("\r\n", "\n").replaceAll("\0", "").trim();
	return plain === "" ? undefined : plain;
}

/** A PDF's lines: larger ones as headings, a gap as a new paragraph, and where each page begins. */
async function pdfText(bytes: Uint8Array): Promise<string> {
	const pdf = await getDocumentProxy(new Uint8Array(bytes));
	const pages: Line[][] = [];
	for (let at = 1; at <= pdf.numPages; at++) {
		const { items } = await (await pdf.getPage(at)).getTextContent();
		const lines: Line[] = [];
		let text = "";
		let size = 0;
		let y = 0;
		const end = () => {
			if (text.trim() !== "") lines.push({ text: text.replace(/\s+/g, " ").trim(), size, y });
			text = "";
			size = 0;
		};
		for (const item of items) {
			if (!("str" in item)) continue;
			const top = item.transform[5] as number;
			if (text !== "" && Math.abs(top - y) > Math.max(size, item.height) / 2) end();
			if (item.str.trim() !== "") {
				size = Math.max(size, Math.round(item.height * 2) / 2);
				y = top;
			}
			text += item.str;
			if (item.hasEOL) end();
		}
		end();
		pages.push(lines);
	}
	const usual = usualSize(pages.flat());
	return pages
		.map((lines, page) => {
			const parts: string[] = page === 0 ? [] : [`*Seite ${page + 1}*`];
			let before: Line | undefined;
			for (const line of lines) {
				const heading = line.size >= usual * 1.15 && line.text.length < 120;
				const list = /^[•·▪–-]\s+/.test(line.text);
				const text = heading
					? `${line.size >= usual * 1.6 ? "#" : "##"} ${line.text}`
					: list
						? line.text.replace(/^[•·▪–-]\s+/, "- ")
						: line.text;
				const goesOn =
					before !== undefined &&
					!heading &&
					!list &&
					before.size === line.size &&
					before.y - line.y > 0 &&
					before.y - line.y < line.size * 1.7;
				if (goesOn) parts[parts.length - 1] += ` ${text}`;
				else parts.push(text);
				before = line;
			}
			return parts.join("\n\n");
		})
		.join("\n\n");
}

/** The size most of the letters have. */
function usualSize(lines: readonly Line[]): number {
	const letters = new Map<number, number>();
	for (const { size, text } of lines) letters.set(size, (letters.get(size) ?? 0) + text.length);
	return [...letters].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 0;
}
