// Finds the passages that fit a question: texts cut at their headings, each passage weighed by how rare the words are
// that it shares with the question (BM25). Words also fit inside longer ones: "Montage" finds "Montageanleitung".

import { folded } from "../kit/define.ts";

export type Text = {
	readonly id: string;
	readonly kind: "page" | "question";
	readonly title: string;
	/** What it stands in, the outermost first. */
	readonly path: readonly string[];
	readonly text: string;
	/** Further words it is found by. */
	readonly also: string;
};
export type Passage = {
	readonly id: string;
	readonly kind: "page" | "question";
	readonly title: string;
	readonly path: string;
	readonly heading: string | null;
	readonly text: string;
};

const PASSAGE_MAX = 1_200;
const PER_TEXT = 2;
const QUIET = new Set(
	`a an and are as at be by can do does for from has have how i in is it its of on or our that the their there this to
	was we what when where which who why will with you your
	aber alle als am an auch auf aus bei bin bis das dass dem den der des die dies diese dieser du ein eine einem einen
	einer eines er es fur gibt hat haben ich ihr im in ist ja kann konnen man mein mit muss nach nicht noch oder ob
	sich sie sind so um und uns unser unsere vom von vor war was welche welcher welches wenn wer wie wieviel wir wird
	wo wofur zu zum zur`.split(/\s+/),
);

const wordsIn = (text: string) => folded(text).match(/[\p{L}\p{N}]+/gu) ?? [];

export function found(texts: readonly Text[], question: string, limit: number): Passage[] {
	const all = [...new Set(wordsIn(question))];
	const asked = all.filter((word) => !QUIET.has(word));
	const wanted = (asked.length === 0 ? all : asked).map(stem);
	const passages = texts.flatMap((text) =>
		cut(text.text).map(({ heading, text: passage }) => ({
			of: text,
			heading,
			text: passage,
			words: wordsIn(passage),
		})),
	);
	const usual = passages.reduce((sum, { words }) => sum + words.length, 0) / Math.max(1, passages.length) || 1;
	const counted = passages.map((passage) => {
		const head = wordsIn(`${passage.of.title} ${passage.heading ?? ""} ${passage.of.also}`);
		const around = wordsIn(passage.of.path.join(" "));
		return wanted.map((word) => 3 * times(word, head) + times(word, around) + times(word, passage.words));
	});
	const rare = wanted.map((_word, at) => {
		const having = counted.filter((counts) => counts[at]! > 0).length;
		return Math.log(1 + (passages.length - having + 0.5) / (having + 0.5));
	});
	const taken = new Map<string, number>();
	return passages
		.map((passage, at) => {
			const long = 0.4 + (0.6 * passage.words.length) / usual;
			const score = counted[at]!.reduce((sum, n, word) => sum + (rare[word]! * n * 2.2) / (n + 1.2 * long), 0);
			return { passage, score };
		})
		.filter(({ score }) => score > 0)
		.sort((a, b) => b.score - a.score)
		.filter(({ passage: { of } }) => {
			const before = taken.get(of.id) ?? 0;
			taken.set(of.id, before + 1);
			return before < PER_TEXT;
		})
		.slice(0, limit)
		.map(({ passage: { of, heading, text } }) => ({
			id: of.id,
			kind: of.kind,
			title: of.title,
			path: of.path.join(" › "),
			heading,
			text,
		}));
}

/** A word without the ending its cases and numbers give it. */
const stem = (word: string) => (word.length > 5 ? word.replace(/(?:ungen|ung|en|er|es|em|e|s|n)$/, "") : word);

/** How often a word is there: whole or as a beginning once, inside a longer one half. */
function times(word: string, words: readonly string[]): number {
	let n = 0;
	for (const one of words) {
		if (one === word || (word.length > 3 && one.startsWith(word))) n += 1;
		else if (word.length > 4 && one.includes(word)) n += 0.5;
	}
	return n;
}

/** A text in passages: one per heading, long ones cut between paragraphs. A text without any is one empty passage. */
function cut(text: string): { readonly heading: string | null; readonly text: string }[] {
	const passages: { heading: string | null; text: string }[] = [];
	let headings: string[] = [];
	let now = "";
	const end = () => {
		if (now.trim() !== "") passages.push({ heading: headings.filter(Boolean).join(" › ") || null, text: now.trim() });
		now = "";
	};
	for (const block of text.split(/\n{2,}/)) {
		const heading = /^(#{1,6})\s+(.+)/.exec(block);
		if (heading !== null) {
			end();
			const level = heading[1]!.length;
			headings = [...Array.from({ length: level - 1 }, (_, at) => headings[at] ?? ""), heading[2]!.trim()];
			now = block.slice(heading[0].length);
			continue;
		}
		if (now.length + block.length > PASSAGE_MAX) end();
		now += `\n\n${block.slice(0, 4 * PASSAGE_MAX)}`;
	}
	end();
	return passages.length === 0 ? [{ heading: null, text: "" }] : passages;
}
