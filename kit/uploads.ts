// A file on its way in, piece by piece: Pi closes a connection that sends more than 1 MB at once.

import { Refused } from "./define.ts";
import { PIECE } from "./kind.ts";

export type Piece = {
	/** The sender's own name for the file while it is on its way. */
	readonly upload: string;
	/** The whole file's size in bytes, and where in it this piece begins. */
	readonly size: number;
	readonly from: number;
	readonly bytes: Uint8Array;
};

/** At most so many files are on their way at once, of one person into one app; the oldest goes first. */
const AT_ONCE = 4;

export class Uploads {
	readonly #open = new Map<string, { readonly bytes: Uint8Array; got: number }>();

	/** Takes the next piece; the whole file with the last one. */
	add({ upload, size, from, bytes }: Piece): Uint8Array | undefined {
		if (from === 0) {
			this.#open.delete(upload);
			const [oldest] = this.#open.keys();
			if (this.#open.size >= AT_ONCE) this.#open.delete(oldest!);
			this.#open.set(upload, { bytes: new Uint8Array(size), got: 0 });
		}
		const file = this.#open.get(upload);
		if (file === undefined || file.got !== from || file.bytes.length !== size || from + bytes.length > size)
			throw new Refused("The file did not arrive whole. Try again.");
		file.bytes.set(bytes, from);
		file.got += bytes.length;
		if (file.got < size) return undefined;
		this.#open.delete(upload);
		return file.bytes;
	}
}

/** `file` in the pieces it is sent in, one after the other; what the last one answers. */
export async function inPieces<T>(
	file: Uint8Array,
	send: (piece: { upload: string; size: number; from: number; base64: string }) => Promise<T>,
): Promise<T> {
	const upload = crypto.randomUUID();
	let from = 0;
	for (;;) {
		const piece = file.subarray(from, from + PIECE);
		const answer = await send({ upload, size: file.length, from, base64: base64Of(piece) });
		from += piece.length;
		if (from >= file.length) return answer;
	}
}

function base64Of(bytes: Uint8Array): string {
	let text = "";
	for (let at = 0; at < bytes.length; at += 0x80_00) text += String.fromCharCode(...bytes.subarray(at, at + 0x80_00));
	return btoa(text);
}
