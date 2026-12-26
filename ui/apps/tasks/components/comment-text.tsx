import { type MarkedToken, marked, type Token } from "marked";
import { Fragment, type ReactNode, useMemo } from "react";

const SAFE = /^(https?:|mailto:)/i;

/** Markdown as elements of our own: raw HTML in it stays text, and a picture is only its description. */
function shown(tokens: readonly Token[] | undefined): ReactNode {
	return (tokens as readonly MarkedToken[] | undefined)?.map((token, index) => (
		// biome-ignore lint/suspicious/noArrayIndexKey: the parts of one text have nothing else to tell them apart
		<Fragment key={index}>{part(token)}</Fragment>
	));
}

function part(token: MarkedToken): ReactNode {
	switch (token.type) {
		case "space":
		case "def":
			return null;
		case "paragraph":
			return <p>{shown(token.tokens)}</p>;
		case "heading":
			return <p className="font-semibold">{shown(token.tokens)}</p>;
		case "strong":
			return <strong>{shown(token.tokens)}</strong>;
		case "em":
			return <em>{shown(token.tokens)}</em>;
		case "del":
			return <del>{shown(token.tokens)}</del>;
		case "codespan":
			return <code>{token.text}</code>;
		case "code":
			return (
				<pre className="my-1 overflow-x-auto rounded-md bg-muted p-2 text-xs">
					<code>{token.text}</code>
				</pre>
			);
		case "br":
			return <br />;
		case "hr":
			return <hr className="my-2" />;
		case "blockquote":
			return <blockquote className="border-l-2 pl-3 text-muted-foreground">{shown(token.tokens)}</blockquote>;
		case "list": {
			const items = token.items.map((item, index) => (
				// biome-ignore lint/suspicious/noArrayIndexKey: as above
				<li key={index}>
					{item.task ? (item.checked ? "☑ " : "☐ ") : null}
					{shown(item.tokens.filter(({ type }) => type !== "checkbox"))}
				</li>
			));
			return token.ordered ? <ol start={Number(token.start) || 1}>{items}</ol> : <ul>{items}</ul>;
		}
		case "link":
			return SAFE.test(token.href) ? (
				<a className="underline underline-offset-2" href={token.href} rel="noreferrer" target="_blank">
					{shown(token.tokens)}
				</a>
			) : (
				shown(token.tokens)
			);
		case "table":
			return (
				<table className="my-1 text-left text-xs [&_td]:border [&_td]:px-2 [&_td]:py-1 [&_th]:border [&_th]:px-2 [&_th]:py-1">
					<tbody>
						{[token.header, ...token.rows].map((row, line) => (
							// biome-ignore lint/suspicious/noArrayIndexKey: as above
							<tr key={line}>
								{row.map((cell, index) => {
									const Cell = line === 0 ? "th" : "td";
									// biome-ignore lint/suspicious/noArrayIndexKey: as above
									return <Cell key={index}>{shown(cell.tokens)}</Cell>;
								})}
							</tr>
						))}
					</tbody>
				</table>
			);
		case "text":
			return "tokens" in token && token.tokens ? shown(token.tokens) : unescaped(token.text);
		case "escape":
			return unescaped(token.text);
		case "image":
			return token.text;
		default:
			return token.raw;
	}
}

const NAMED: Readonly<Record<string, string>> = { amp: "&", lt: "<", gt: ">", quot: '"', "#39": "'" };
const unescaped = (text: string) => text.replace(/&(amp|lt|gt|quot|#39);/g, (_, name: string) => NAMED[name]!);

export function CommentText({ text }: { text: string }) {
	const content = useMemo(() => shown(marked.lexer(text, { breaks: true })), [text]);
	return (
		<div className="mt-1 break-words text-foreground/90 text-sm leading-relaxed [&_li]:my-0.5 [&_ol]:my-1 [&_ol]:list-decimal [&_ol]:pl-5 [&_p]:my-1 [&_ul]:my-1 [&_ul]:list-disc [&_ul]:pl-5 [&_:not(pre)>code]:rounded [&_:not(pre)>code]:bg-muted [&_:not(pre)>code]:px-1 [&_:not(pre)>code]:py-0.5 [&_:not(pre)>code]:text-xs">
			{content}
		</div>
	);
}
