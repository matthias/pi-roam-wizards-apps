// Files and whole folders on their way into Knowledge: each kept first, then all of them put into the tree in one
// change, their folders as they were.

import { useState } from "react";
import { toast } from "sonner";
import { FILE_MAX } from "../../../kit/kind.ts";
import { useTranslation } from "../../platform/i18n.ts";
import { told } from "../../platform/lists.ts";
import { records } from "../../platform/records.ts";

/** A file and where it stood: `Handbuch/Montage.pdf`. */
export type Brought = { readonly path: string; readonly file: File };

const AT_ONCE = 3;
/** What systems leave in folders. */
const isLeftover = (path: string) => /(^|\/)(\.|node_modules\/|__MACOSX\/|Thumbs\.db$|desktop\.ini$)/.test(path);

export const broughtBy = (files: Iterable<File>): Brought[] =>
	[...files].map((file) => ({ path: file.webkitRelativePath || file.name, file }));

/** What was dropped, the files in dropped folders too. Asked at once: a drop's things are gone after its event. */
export function broughtByDrop({ items, files }: DataTransfer): Promise<Brought[]> {
	const entries = [...items].map((item) => item.webkitGetAsEntry?.() ?? null);
	const plain = broughtBy(files);
	if (!entries.some((entry) => entry?.isDirectory)) return Promise.resolve(plain);
	return Promise.all(entries.map((entry) => (entry === null ? [] : filesIn(entry, "")))).then((all) => all.flat());
}

async function filesIn(entry: FileSystemEntry, above: string): Promise<Brought[]> {
	const path = above + entry.name;
	if (entry.isFile) {
		const file = await new Promise<File>((done, failed) => (entry as FileSystemFileEntry).file(done, failed));
		return [{ path, file }];
	}
	const reader = (entry as FileSystemDirectoryEntry).createReader();
	const inside: FileSystemEntry[] = [];
	for (;;) {
		// It gives a hundred at a time.
		const some = await new Promise<FileSystemEntry[]>((done, failed) => reader.readEntries(done, failed));
		if (some.length === 0) break;
		inside.push(...some);
	}
	return (await Promise.all(inside.map((one) => filesIn(one, `${path}/`)))).flat();
}

export type Upload = {
	/** So many files are still being read. */
	readonly left: number;
	/** Puts files into `parent`; the page made last. */
	readonly take: (brought: Promise<Brought[]> | Brought[], parent: string | null) => Promise<string | undefined>;
};

export function useUpload(): Upload {
	const { t } = useTranslation("knowledge");
	const [left, setLeft] = useState(0);
	const take: Upload["take"] = async (given, parent) => {
		const all = (await given).filter(({ path }) => !isLeftover(path));
		const fitting = all.filter(({ file }) => file.size <= FILE_MAX && file.size > 0);
		if (fitting.length < all.length) toast.error(t("upload.tooLarge", { count: all.length - fitting.length }));
		if (fitting.length === 0) return undefined;
		setLeft((now) => now + fitting.length);
		const kept: ({ path: string; file: string } | undefined)[] = [];
		const waiting = [...fitting.entries()];
		await Promise.all(
			Array.from({ length: AT_ONCE }, async () => {
				for (let next = waiting.shift(); next !== undefined; next = waiting.shift()) {
					const [at, { path, file }] = next;
					const one = await told(records().keep(file));
					if (one !== undefined) kept[at] = { path, file: one.id };
					setLeft((now) => now - 1);
				}
			}),
		);
		const files = kept.filter((one) => one !== undefined);
		if (files.length === 0) return undefined;
		return (await told(records().act("add_files", undefined, { files: JSON.stringify(files), parent })))?.id;
	};
	return { left, take };
}
