// Pictures worked out pixel by pixel, for parts that are painted once and kept: land, clouds, water.

import { type Moment, type Pen, type Place, random } from "./kit.ts";

/** Goes on from where it stopped each time it is asked, so that long work can be done in short pieces. */
export type Work = Generator<void, void, void>;

export type Color = readonly [red: number, green: number, blue: number];

export const colorOf = (color: string): Color =>
	[1, 3, 5].map((from) => Number.parseInt(color.slice(from, from + 2), 16)) as unknown as Color;

/** What a pixel is made of so far. Only ever mixed towards another color of the palette, so it stays between them. */
export class Mix {
	red = 0;
	green = 0;
	blue = 0;
	set([red, green, blue]: Color): this {
		this.red = red;
		this.green = green;
		this.blue = blue;
		return this;
	}
	to([red, green, blue]: Color, share: number): this {
		if (share <= 0) return this;
		const much = share > 1 ? 1 : share;
		this.red += (red - this.red) * much;
		this.green += (green - this.green) * much;
		this.blue += (blue - this.blue) * much;
		return this;
	}
}

/** Gives a pixel its color, and returns how opaque it is, 0 to 1. */
type At = (x: number, y: number, mix: Mix) => number;

/** Pixels a picture has at most across where nobody looks at it (the tests). */
const ROUGH = 90;

/**
 * A picture `width` by `height` in `detail` of its pixels. `paint` is called once with how many there are, and returns
 * what gives each its color, and how opaque it is, 0 to 1.
 */
export function* raster(
	pen: Pen,
	width: number,
	height: number,
	detail: number,
	paint: (across: number, down: number) => Generator<void, At, void> | At,
): Work {
	const isSeen = typeof document !== "undefined";
	const { a, b } = isSeen ? pen.getTransform() : { a: 1, b: 0 };
	const scale = isSeen ? detail * Math.min(1, Math.hypot(a, b)) : Math.min(detail, ROUGH / width);
	const [across, down] = [Math.max(2, Math.round(width * scale)), Math.max(2, Math.round(height * scale))];
	const made = paint(across, down);
	const at = typeof made === "function" ? made : yield* made;
	const mix = new Mix();
	if (!isSeen) {
		for (let y = 0; y < down; y++)
			for (let x = 0; x < across; x++) {
				const opacity = at(x, y, mix);
				if (opacity <= 0) continue;
				const parts = [mix.red, mix.green, mix.blue, Math.min(1, opacity) * 255];
				pen.fillStyle = `#${parts.map((part) => Math.round(part).toString(16).padStart(2, "0")).join("")}`;
				pen.fillRect((x * width) / across, (y * height) / down, width / across, height / down);
			}
		return;
	}
	const own = document.createElement("canvas");
	own.width = across;
	own.height = down;
	const paper = own.getContext("2d")!;
	const picture = paper.createImageData(across, down);
	const { data } = picture;
	let grain = 1;
	for (let y = 0, to = 0; y < down; y++) {
		yield;
		for (let x = 0; x < across; x++, to += 4) {
			const opacity = at(x, y, mix);
			// Up or down by chance, not to the nearest: no bands in what changes slowly.
			grain = Math.imul(grain, 1_103_515_245) + 12_345;
			const chance = ((grain >>> 16) & 255) / 256;
			data[to] = Math.floor(mix.red + chance);
			data[to + 1] = Math.floor(mix.green + chance);
			data[to + 2] = Math.floor(mix.blue + chance);
			data[to + 3] = Math.floor(Math.min(1, Math.max(0, opacity)) * 255 + chance * 0.99);
		}
	}
	paper.putImageData(picture, 0, 0);
	pen.imageSmoothingEnabled = true;
	pen.imageSmoothingQuality = "high";
	pen.drawImage(own, 0, 0, width, height);
}

export type Noise = (x: number, y: number) => number;

const NOISES = new Map<number, Noise>();
/** Hills and hollows without a pattern, about -1 to 1. */
export function noiseOf(seed: number): Noise {
	const known = NOISES.get(seed);
	if (known) return known;
	const across = new Float32Array(256);
	const down = new Float32Array(256);
	const order = Uint8Array.from({ length: 256 }, (_, n) => n);
	for (let n = 255; n >= 0; n--) {
		const other = Math.floor(random(seed, n, 978) * (n + 1));
		[order[n], order[other]] = [order[other]!, order[n]!];
		const way = random(seed, n, 977) * Math.PI * 2;
		across[n] = Math.cos(way);
		down[n] = Math.sin(way);
	}
	const noise: Noise = (x, y) => {
		const left = Math.floor(x);
		const top = Math.floor(y);
		const dx = x - left;
		const dy = y - top;
		const row = order[top & 255]!;
		const nextRow = order[(top + 1) & 255]!;
		const a = order[(row + left) & 255]!;
		const b = order[(row + left + 1) & 255]!;
		const c = order[(nextRow + left) & 255]!;
		const d = order[(nextRow + left + 1) & 255]!;
		const sx = dx * dx * dx * (dx * (dx * 6 - 15) + 10);
		const sy = dy * dy * dy * (dy * (dy * 6 - 15) + 10);
		const over = across[a]! * dx + down[a]! * dy;
		const overRight = across[b]! * (dx - 1) + down[b]! * dy;
		const under = across[c]! * dx + down[c]! * (dy - 1);
		const underRight = across[d]! * (dx - 1) + down[d]! * (dy - 1);
		const high = over + (overRight - over) * sx;
		return (high + (under + (underRight - under) * sx - high) * sy) * 1.5;
	};
	if (NOISES.size > 40) NOISES.clear();
	NOISES.set(seed, noise);
	return noise;
}

/** The same in ever finer steps, about -1 to 1. */
export function layered(noise: Noise, x: number, y: number, steps: number): number {
	let [sum, much] = [0, 0.5];
	for (let n = 0, often = 1; n < steps; n++, often *= 2.03, much *= 0.5)
		sum += noise(x * often + n * 17.3, y * often + n * 9.1) * much;
	return sum;
}

type Kept = { look: string; size: string; picture: HTMLCanvasElement };
const KEPT = new WeakMap<object, Map<string, Kept>>();
type Job = {
	readonly canvas: HTMLCanvasElement;
	readonly name: string;
	readonly work: Work;
	readonly done: () => void;
};
const jobs: Job[] = [];
let isWorking = false;
/** Milliseconds it works at a time. */
const SLICE = 7;

function goOn(): void {
	const end = performance.now() + SLICE;
	while (jobs.length > 0 && performance.now() < end) {
		const [job] = jobs as [Job];
		if (job.canvas.isConnected && !job.work.next().done) continue;
		jobs.shift();
		if (job.canvas.isConnected) job.done();
	}
	isWorking = jobs.length > 0;
	if (isWorking) window.setTimeout(goOn, SLICE);
}

/** How fine a picture is that has to be there at once. */
const COARSE = 0.2;

/**
 * As `stamp`, for what takes long to paint: it is there at once, but coarse, and fine as soon as that is done, in short
 * pieces between which the page goes on. In another size the one before is shown until then.
 */
export function layer(
	pen: Pen,
	moment: Moment,
	name: string,
	[across, down]: readonly [number, number],
	paint: (pen: Pen, fine: number) => Work,
	{ x, y, width = across, height = down, opacity = 1 }: Place = { x: 0, y: 0 },
): void {
	if (opacity <= 0) return;
	const finish = (work: Work) => {
		while (!work.next().done);
	};
	pen.globalAlpha = Math.min(1, opacity);
	if (typeof document === "undefined") {
		finish(paint(pen, 1));
		pen.globalAlpha = 1;
		return;
	}
	const { a, b } = pen.getTransform();
	const scale = Math.round(Math.hypot(a, b) * 1000) / 1000;
	const { ground, inks, shine, warm, deep } = moment.palette;
	const look = [moment.density, moment.seed, ground, ...inks, shine, warm, deep].join();
	const size = [scale, across, down].join();
	const all = KEPT.get(pen.canvas) ?? new Map<string, Kept>();
	KEPT.set(pen.canvas, all);
	const start = (fine: number) => {
		const picture = document.createElement("canvas");
		picture.width = Math.max(1, Math.ceil(across * scale));
		picture.height = Math.max(1, Math.ceil(down * scale));
		const own = picture.getContext("2d")!;
		own.setTransform(picture.width / across, 0, 0, picture.height / down, 0, 0);
		return { picture, work: paint(own, fine) };
	};
	let kept = all.get(name);
	if (kept?.look !== look || kept.size !== size) {
		const { again } = moment;
		if (kept === undefined || kept.look !== look || again === undefined) {
			const { picture, work } = start(again === undefined ? 1 : COARSE);
			finish(work);
			kept = { look, size, picture };
			all.set(name, kept);
		}
		kept.size = size;
		if (again !== undefined) {
			const at = jobs.findIndex((job) => job.canvas === pen.canvas && job.name === name);
			if (at >= 0) jobs.splice(at, 1);
			const { picture, work } = start(1);
			const mine = kept;
			const done = () => {
				mine.picture = picture;
				again();
			};
			jobs.push({ canvas: pen.canvas, name, work, done });
			if (!isWorking) window.setTimeout(goOn, SLICE);
			isWorking = true;
		}
	}
	pen.drawImage(kept.picture, x, y, width, height);
	pen.globalAlpha = 1;
}
