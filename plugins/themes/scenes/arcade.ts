// A space arcade: a shooter that plays itself, in large pixels. A ship moves under a fleet and takes it down one by one,
// a planet hangs behind it, and the score goes up.

import { alpha } from "../tokens.ts";
import { blend, downward, eased, glow, type Moment, type Pen, random, stamp, wrapped } from "./kit.ts";

export const SHIP = [
	".......o.......",
	"......o#o......",
	"......o#o......",
	".....o###o.....",
	".....#+++#.....",
	"..o..#+++#..o..",
	"..#.o#####o.#..",
	"..#o#######o#..",
	".###o##o##o###.",
	"##.###ooo###.##",
	"#...##...##...#",
];
/** The fleet: one kind a row, each in two poses. A drifting bell, a moth, and an eye. */
export const FLEET = [
	[
		["...####...", "..######..", ".##oo####.", ".#o######.", "##########", ".#.#.##.#.", ".#.#..#.#.", "#..#...#.."],
		["...####...", "..######..", ".##oo####.", ".#o######.", "##########", ".#.##.#.#.", "..#.#.#..#", "..#..#...#"],
	],
	[
		["#...##...#", "##..##..##", "###.##.###", "###o##o###", ".########.", "..######..", ".##.##.##.", ".#..##..#."],
		["....##....", "....##....", "##..##..##", "###o##o###", "##########", "########.#", "##..##..##", "#...##...#"],
	],
	[
		["#..####..#", ".########.", "###oooo###", "##oo##oo##", "##oo##oo##", "###oooo###", ".########.", "#..####..#"],
		["...####...", "#########.", "###oooo###", "##o##ooo##", "##o##ooo##", "###oooo###", ".#########", "...####..."],
	],
] as const;
export const SAUCER = [
	".....######.....",
	"...##########...",
	"..############..",
	".##o##o##o##o##.",
	"################",
	"..###..##..###..",
	"...#........#...",
];
const DIGITS = ["75557", "26227", "71747", "71717", "55711", "74717", "74757", "71122", "75757", "75717"];
/** Rows of a digit, three bits each. */
export const digitRows = (digit: number) => [...DIGITS[digit]!].map(Number);

const ACROSS = 9;
const DOWN = 4;
const COUNT = ACROSS * DOWN;
/** Seconds between two shots, and for a whole game: the last ones are the new fleet on its way in. */
const BEAT = 1.15;
const GAME = COUNT * BEAT + 9;
const FLIGHT = 0.5;

type Drawing = readonly string[];

/** A picture made of characters: `#` its color, `o` its light, `+` its glass. */
export function pixels(pen: Pen, rows: Drawing, colors: Readonly<Record<string, string>>): void {
	rows.forEach((row, y) => {
		for (let x = 0; x < row.length; x++) {
			const color = colors[row[x]!];
			if (color === undefined) continue;
			pen.fillStyle = color;
			pen.fillRect(x, y, 1, 1);
		}
	});
}

function planet(pen: Pen, { seed, palette }: Moment, size: number): void {
	const { inks, warm, deep, shine, isDark } = palette;
	const [space, blue, pink] = inks;
	const middle = size / 2;
	const radius = size * 0.3;
	const bands = [pink, blend(pink, warm, 0.5), warm, blend(pink, warm, 0.35), pink, blend(pink, blue, 0.45), blue];
	const night = isDark ? deep : blend(space, blue, 0.75);
	const ring = (x: number, y: number) => {
		const [across, up] = [x - middle, (y - middle - (x - middle) * -0.24) * 3.6];
		return Math.hypot(across, up) / radius;
	};
	const isRing = (far: number) => (far > 1.28 && far < 1.42) || (far > 1.47 && far < 1.62);
	for (let y = 0; y < size; y++)
		for (let x = 0; x < size; x++) {
			const [across, up] = [x + 0.5 - middle, y + 0.5 - middle];
			const isOn = Math.hypot(across, up) < radius;
			const isBefore = up > across * -0.24;
			const far = ring(x, y);
			if (isRing(far) && (!isOn || isBefore)) {
				pen.fillStyle = blend(far > 1.45 ? blue : warm, isDark ? space : shine, isDark ? 0.15 : 0.2);
				pen.fillRect(x, y, 1, 1);
			} else if (isOn) {
				const wave = Math.sin(across * 0.35 + seed) * 1.2 + Math.sin(across * 0.17 + up * 0.4) * 1.1;
				const band = Math.min(6, Math.max(0, Math.floor(((up + wave) / radius + 1) * 3.5)));
				// Shaded by a pattern of points, as it was done with few colors.
				const light =
					(-across - up * 0.9) / radius +
					0.55 +
					((x + y) % 2 === 0 ? 0.17 : -0.17) +
					((x + 2 * y) % 4 === 0 ? 0.08 : 0);
				pen.fillStyle =
					light < -0.35
						? night
						: light < 0.12
							? blend(bands[band]!, night, 0.5)
							: light > 1.35
								? blend(bands[band]!, shine, 0.35)
								: bands[band]!;
				pen.fillRect(x, y, 1, 1);
			}
		}
}

/** Which of the fleet is shot at a turn: those further down first, without an order one could see. */
function orderOf(seed: number, game: number): number[] {
	return Array.from({ length: COUNT }, (_, n) => n).toSorted(
		(one, other) =>
			Math.floor(other / ACROSS) * 0.55 +
			random(seed + game, other, 1) -
			(Math.floor(one / ACROSS) * 0.55 + random(seed + game, one, 1)),
	);
}

export function arcade(pen: Pen, moment: Moment): void {
	const { height, time, density, seed, palette } = moment;
	const { inks, warm, deep, shine, isDark, ground } = palette;
	const [space, blue, pink] = inks;
	/** One large pixel. Everything stands on their grid. */
	const pixel = Math.max(2, Math.round(Math.min(height / 170, moment.width / 190)));
	const [width, tall] = [Math.ceil(moment.width / pixel), Math.ceil(height / pixel)];
	stamp(pen, moment, "space", [moment.width, height], (own) => {
		own.fillStyle = isDark
			? downward(own, 0, height, [blend(ground, space, 0.35), space, blend(space, blue, 0.35)])
			: downward(own, 0, height, [space, blend(space, shine, 0.5), blend(space, pink, 0.35)]);
		own.fillRect(0, 0, moment.width, height);
		glow(own, moment.width * 0.25, height * 0.75, height * 0.75, pink, isDark ? 0.32 : 0.45);
		glow(own, moment.width * 0.85, height * 0.3, height * 0.8, blue, isDark ? 0.4 : 0.4);
	});
	pen.save();
	pen.scale(pixel, pixel);
	pen.imageSmoothingEnabled = false;
	const star = isDark ? shine : blend(blue, deep, 0.2);
	for (let n = 0; n < 60 + density * 170; n++) {
		const near = random(seed, n, 11) ** 2;
		const way = wrapped(random(seed, n, 12) * (tall + 4) + time * (1.2 + near * 13), tall + 4) - 2;
		const [x, y] = [Math.floor(random(seed, n, 13) * width), Math.floor(way)];
		pen.fillStyle = alpha(n % 9 === 0 ? warm : n % 7 === 0 ? pink : star, (isDark ? 0.35 : 0.3) + near * 0.6);
		pen.fillRect(x, y, 1, near > 0.55 ? 3 : near > 0.25 ? 2 : 1);
	}
	const world = 96;
	stamp(pen, moment, "planet", [world, world], (own) => planet(own, moment, world), {
		x: Math.round(width * 0.8 - world / 2 + 4 * Math.sin(time * 0.02)),
		y: Math.round(tall * 0.62 - world / 2),
	});

	// The ship and the fleet of the play mode take over.
	if (moment.isPlayed) {
		pen.restore();
		return;
	}
	const game = Math.floor(time / GAME);
	const now = time - game * GAME;
	const order = orderOf(seed, game);
	const gap = Math.min(18, (width * 0.62) / ACROSS);
	const fleetWide = gap * (ACROSS - 1) + 10;
	const swing = Math.max(4, Math.min(width * 0.14, (width - fleetWide) / 2 - 2));
	/** Where one of the fleet is: it steps aside together, and comes in from above at the start. */
	const placeOf = (n: number, at: number): readonly [number, number] => {
		const step = Math.floor(at * 2.5) / 2.5;
		const side = Math.abs(wrapped(step / 11, 2) - 1) * 2 - 1;
		const enter = 1 - eased(at, 0, 3.2);
		return [
			Math.round(width * 0.54 - fleetWide / 2 + (n % ACROSS) * gap + side * swing),
			Math.round(tall * 0.22 + Math.floor(n / ACROSS) * 13 + Math.floor(step / 11) * 3 - enter * (tall * 0.22 + 60)),
		];
	};
	const hitAt = (turn: number) => 4.2 + turn * BEAT;
	const shotsDone = Math.floor((now - 4.2) / BEAT) + 1;
	const dead = Math.min(COUNT, Math.max(0, shotsDone));
	const gone = new Set(order.slice(0, dead));
	const colors = [pink, warm, isDark ? blend(blue, shine, 0.35) : blue, blend(pink, blue, 0.5)];
	const pose = Math.floor(now * 2.5) % 2;
	for (let n = 0; n < COUNT; n++) {
		if (gone.has(n)) continue;
		const row = Math.floor(n / ACROSS);
		const kind = row % FLEET.length;
		const [x, y] = placeOf(n, now);
		stamp(
			pen,
			moment,
			`fleet ${row} ${pose}`,
			[10, 8],
			(own) => pixels(own, FLEET[kind]![pose]!, { "#": colors[row]!, o: isDark ? deep : shine }),
			{ x, y },
		);
	}
	const shipY = tall - Math.max(24, Math.round(tall * 0.13));
	/** The ship is under its next one when it shoots. */
	const aimOf = (turn: number) => {
		if (turn < 0) return width * 0.54;
		if (turn >= COUNT) return width * 0.54;
		return placeOf(order[turn]!, hitAt(turn))[0] + 5;
	};
	const turn = Math.floor((now - 4.2 + FLIGHT) / BEAT) + 1;
	const since = now - (hitAt(turn - 1) - FLIGHT);
	const from = aimOf(Math.min(COUNT, turn - 1));
	const to = aimOf(Math.min(COUNT, turn));
	const shipX = Math.round(from + (to - from) * eased(turn <= 0 ? 0 : since / BEAT, 0.12, 0.85));
	for (let shot = Math.max(0, turn - 1); shot <= Math.min(COUNT - 1, turn); shot++) {
		const flown = 1 - (hitAt(shot) - now) / FLIGHT;
		if (flown < 0 || flown > 1) continue;
		const aim = placeOf(order[shot]!, hitAt(shot));
		const y = Math.round(shipY - 2 + (aim[1] + 6 - shipY + 2) * flown);
		pen.fillStyle = isDark ? blend(warm, shine, 0.2) : warm;
		pen.fillRect(aim[0] + 5, y, 1, 6);
		pen.fillStyle = alpha(warm, 0.35);
		pen.fillRect(aim[0] + 4, y + 1, 3, 6);
	}
	// What was hit flies apart.
	for (let shot = Math.max(0, dead - 2); shot < dead; shot++) {
		const age = (now - hitAt(shot)) / 0.9;
		if (age < 0 || age > 1) continue;
		const n = order[shot]!;
		const [x, y] = placeOf(n, hitAt(shot));
		for (let bit = 0; bit < 18; bit++) {
			const way = random(seed + n, bit, 21) * 6.283;
			const out = (3 + random(seed + n, bit, 22) * 9) * Math.sqrt(age);
			pen.fillStyle = alpha(bit % 3 === 0 ? warm : bit % 3 === 1 ? colors[Math.floor(n / ACROSS)]! : shine, 1 - age);
			const size = age < 0.45 && bit % 2 === 0 ? 2 : 1;
			pen.fillRect(Math.round(x + 5 + Math.cos(way) * out), Math.round(y + 4 + Math.sin(way) * out), size, size);
		}
	}
	// A saucer crosses high up, once in a long while.
	const cross = wrapped(time + 40, 83) / 15;
	if (cross < 1)
		stamp(pen, moment, "saucer", [16, 7], (own) => pixels(own, SAUCER, { "#": pink, o: warm }), {
			x: Math.round(-20 + cross * (width + 40)),
			y: Math.round(tall * 0.1),
		});
	const flame = Math.floor(time * 8) % 3;
	pen.fillStyle = warm;
	pen.fillRect(shipX - 1, shipY + 11, 3, 2 + flame);
	pen.fillStyle = pink;
	pen.fillRect(shipX, shipY + 11, 1, 4 + flame);
	stamp(
		pen,
		moment,
		"ship",
		[15, 11],
		(own) =>
			pixels(own, SHIP, {
				"#": isDark ? blend(space, shine, 0.85) : blend(blue, deep, 0.45),
				o: isDark ? blend(blue, shine, 0.4) : pink,
				"+": warm,
			}),
		{ x: shipX - 7, y: shipY },
	);
	const score = String((game * COUNT + dead) * 10).padStart(6, "0");
	pen.fillStyle = alpha(isDark ? shine : deep, 0.85);
	[...score].forEach((digit, at) => {
		digitRows(Number(digit)).forEach((bits, row) => {
			for (let bit = 0; bit < 3; bit++)
				if (bits & (4 >> bit)) pen.fillRect(width - 32 + at * 4 + bit, tall - 12 + row, 1, 1);
		});
	});
	pen.restore();
}
