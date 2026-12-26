// An offer or invoice two sides changed since `base`, as one: field by field, block by block.

import type { CommercialBlock } from "./types.ts";

export type DocumentDraft<Head extends object> = { readonly head: Head; readonly blocks: CommercialBlock[] };

const plain = (value: unknown) => (value === undefined || value === "" ? null : value);
export const same = (a: unknown, b: unknown): boolean =>
	plain(a) === plain(b) || JSON.stringify(plain(a)) === JSON.stringify(plain(b));

export function mergeFields<T extends object>(base: T, mine: T, theirs: T): T {
	const merged = { ...theirs } as Record<string, unknown>;
	let changed = false;
	for (const [name, value] of Object.entries(mine)) {
		if (same(value, base[name as keyof T]) || same(value, merged[name])) continue;
		merged[name] = value;
		changed = true;
	}
	return changed ? (merged as T) : theirs;
}

export function mergeBlocks(base: CommercialBlock[], mine: CommercialBlock[], theirs: CommercialBlock[]) {
	const known = new Map(base.map((block) => [block.id, block]));
	const ours = new Map(mine.map((block) => [block.id, block]));
	const others = new Map(theirs.map((block) => [block.id, block]));
	const merged = new Map<string, CommercialBlock>();
	for (const [id, block] of ours) {
		const was = known.get(id);
		const their = others.get(id);
		if (their === undefined) {
			if (was === undefined) merged.set(id, block);
			continue;
		}
		const next = {
			...block,
			type: block.type === was?.type ? their.type : block.type,
			content: mergeFields(was?.content ?? {}, block.content, their.content),
		} as CommercialBlock;
		merged.set(id, next.type === block.type && same(next.content, block.content) ? block : next);
	}
	for (const [id, block] of others) if (!known.has(id) && !ours.has(id)) merged.set(id, block);

	const order = (blocks: readonly CommercialBlock[]) =>
		blocks.map(({ id }) => id).filter((id) => known.has(id) && merged.has(id));
	const moved = order(mine).join() !== order(base).join();
	const [first, second] = moved ? [mine, theirs] : [theirs, mine];
	const ids = first.map(({ id }) => id).filter((id) => merged.has(id));
	second.forEach(({ id }, at) => {
		if (!merged.has(id) || ids.includes(id)) return;
		const before = second.slice(0, at).findLast((block) => ids.includes(block.id));
		ids.splice(before === undefined ? 0 : ids.indexOf(before.id) + 1, 0, id);
	});
	return ids.map((id) => merged.get(id)!);
}

export const mergeDocument = <Head extends object>(
	base: DocumentDraft<Head>,
	mine: DocumentDraft<Head>,
	theirs: DocumentDraft<Head>,
): DocumentDraft<Head> => ({
	head: mergeFields(base.head, mine.head, theirs.head),
	blocks: mergeBlocks(base.blocks, mine.blocks, theirs.blocks),
});
