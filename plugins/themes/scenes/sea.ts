// The open sea: a swell that rolls in from the horizon, light on it, a boat that rides it, gulls, and now and then a
// whale. At night the moon and a lighthouse.

import { alpha } from "../tokens.ts";
import {
	blend,
	disc,
	downward,
	eased,
	glow,
	type Moment,
	type Pen,
	random,
	shape,
	stamp,
	TURN,
	wrapped,
} from "./kit.ts";

const ROWS = 24;
const HORIZON = 0.4;

/** One roller: how far down the picture it is, how high it goes and how long it is. */
function rollerOf({ width, height, seed }: Moment, n: number) {
	const near = (n / ROWS) ** 1.75;
	const unit = Math.max(700, Math.min(width, height * 1.7));
	return {
		near,
		y: height * (HORIZON + 0.008 + near * 0.62),
		high: height * (0.0025 + near * 0.052),
		long: unit * (0.05 + near * 0.62),
		phase: random(seed, n, 1) * TURN,
	};
}

/** The height of a roller at x: round in the hollows and pointed on the crests, as water is. */
function swell({ y, high, long, phase, near }: ReturnType<typeof rollerOf>, x: number, time: number): number {
	const at = (x / long) * TURN * 0.5 + phase + time * (0.34 + (1 - near) * 0.25);
	const wave = 1 - Math.abs(Math.sin(at)) ** 0.8;
	const chop = Math.sin((x / long) * TURN * 1.27 - time * 0.55 + phase * 2);
	const heave = Math.sin(time * 0.42 + phase + (x / long) * 0.8);
	return y - high * (wave * 0.95 + chop * 0.22 + heave * 0.4);
}

function cumulus(pen: Pen, { palette, seed }: Moment, n: number, wide: number): void {
	const { isDark, shine, inks } = palette;
	const [air, , light] = inks;
	const top = isDark ? blend(air, shine, 0.4) : shine;
	const low = isDark ? blend(air, light, 0.15) : blend(air, shine, 0.55);
	const base = wide * 0.3;
	pen.save();
	pen.beginPath();
	for (let puff = 0; puff < 13; puff++) {
		const at = (puff + 0.5) / 13;
		const size = wide * (0.035 + 0.095 * Math.sin(at * Math.PI) * (0.6 + random(seed + n, puff, 11) * 0.6));
		const [x, y] = [wide * (0.08 + at * 0.84), base - size * 0.55];
		pen.moveTo(x + size, y);
		pen.arc(x, y, size, 0, TURN);
	}
	pen.fillStyle = downward(pen, wide * 0.1, base + wide * 0.04, [top, top, low]);
	pen.fill();
	pen.restore();
}

function gull(pen: Pen, x: number, y: number, size: number, beat: number, color: string): void {
	const lift = Math.sin(beat) * 0.42;
	pen.strokeStyle = color;
	pen.lineWidth = Math.max(1.1, size * 0.13);
	pen.lineCap = "round";
	pen.beginPath();
	pen.moveTo(x - size, y - size * lift);
	pen.quadraticCurveTo(x - size * 0.5, y - size * (0.42 + lift * 0.7), x, y);
	pen.quadraticCurveTo(x + size * 0.5, y - size * (0.42 + lift * 0.7), x + size, y - size * lift);
	pen.stroke();
}

function boat(pen: Pen, { palette }: Moment, x: number, y: number, size: number, tilt: number): void {
	const { isDark, shine, warm, deep, inks } = palette;
	pen.save();
	pen.translate(x, y);
	pen.rotate(tilt);
	pen.scale(size, size);
	const cloth = isDark ? blend(inks[1], shine, 0.8) : shine;
	pen.fillStyle = deep;
	pen.fillRect(-0.012, -1.32, 0.026, 1.2);
	// The sails, full of wind, each with a shaded side.
	pen.fillStyle = cloth;
	pen.beginPath();
	pen.moveTo(0.02, -1.28);
	pen.quadraticCurveTo(0.62, -0.72, 0.6, -0.24);
	pen.quadraticCurveTo(0.3, -0.18, 0.02, -0.24);
	pen.fill();
	pen.fillStyle = alpha(isDark ? inks[0] : inks[1], 0.22);
	pen.beginPath();
	pen.moveTo(0.02, -1.28);
	pen.quadraticCurveTo(0.28, -0.7, 0.2, -0.21);
	pen.lineTo(0.02, -0.24);
	pen.fill();
	pen.fillStyle = isDark ? blend(warm, inks[0], 0.35) : warm;
	pen.beginPath();
	pen.moveTo(-0.03, -1.16);
	pen.quadraticCurveTo(-0.2, -0.6, -0.62, -0.2);
	pen.quadraticCurveTo(-0.3, -0.2, -0.03, -0.26);
	pen.fill();
	pen.fillStyle = isDark ? blend(deep, shine, 0.35) : blend(deep, shine, 0.1);
	pen.beginPath();
	pen.moveTo(-0.68, -0.15);
	pen.quadraticCurveTo(0, -0.07, 0.74, -0.17);
	pen.quadraticCurveTo(0.6, 0.14, 0.36, 0.17);
	pen.lineTo(-0.42, 0.17);
	pen.quadraticCurveTo(-0.62, 0.1, -0.68, -0.15);
	pen.fill();
	pen.strokeStyle = isDark ? warm : shine;
	pen.lineWidth = 0.035;
	pen.beginPath();
	pen.moveTo(-0.65, -0.08);
	pen.quadraticCurveTo(0, 0, 0.7, -0.1);
	pen.stroke();
	pen.fillStyle = warm;
	pen.beginPath();
	pen.moveTo(0.01, -1.42);
	pen.lineTo(-0.2, -1.36 + 0.02 * Math.sin(tilt * 40));
	pen.lineTo(0.01, -1.3);
	pen.fill();
	pen.restore();
	if (isDark) glow(pen, x - size * 0.5, y - size * 0.24, size * 0.5, warm, 0.8);
}

/** A back that rises, blows, and goes down with its tail last. */
function whale(pen: Pen, moment: Moment, x: number, y: number, size: number, way: number): void {
	const { palette, seed } = moment;
	const { shine, deep, inks, isDark } = palette;
	const body = isDark ? blend(deep, inks[1], 0.45) : blend(deep, inks[1], 0.15);
	const up = eased(way, 0, 0.18) * (1 - eased(way, 0.55, 0.72));
	pen.fillStyle = body;
	pen.beginPath();
	const [back, high] = [x + way * size * 1.4, size * 0.42 * up];
	pen.moveTo(back - size * 1.15, y);
	pen.quadraticCurveTo(back - size * 0.5, y - high * 0.9, back - size * 0.32, y - high);
	pen.lineTo(back - size * 0.36, y - high - size * 0.13 * up);
	pen.quadraticCurveTo(back - size * 0.2, y - high - size * 0.03 * up, back - size * 0.12, y - high * 1.04);
	pen.quadraticCurveTo(back + size * 0.75, y - high * 1.15, back + size, y);
	pen.fill();
	const breath = eased(way, 0.14, 0.2) * (1 - eased(way, 0.32, 0.46));
	if (breath > 0)
		for (let n = 0; n < 16; n++) {
			const age = wrapped(way * 9 + random(seed, n, 21), 1);
			glow(
				pen,
				back + size * (0.55 + (random(seed, n, 22) - 0.5) * age * 0.7),
				y - high - size * (0.1 + 0.95 * Math.sin(age * 2.2)),
				size * (0.06 + age * 0.13),
				shine,
				0.85 * breath * (1 - age * 0.7),
			);
		}
	const tail = eased(way, 0.62, 0.76) * (1 - eased(way, 0.82, 0.97));
	if (tail > 0) {
		const [stem, top] = [back - size * 0.1, y - size * 0.72 * tail];
		pen.fillStyle = body;
		pen.beginPath();
		pen.moveTo(stem - size * 0.13, y);
		pen.quadraticCurveTo(stem - size * 0.05, y - size * 0.3 * tail, stem - size * 0.04, top + size * 0.16);
		pen.quadraticCurveTo(stem - size * 0.4, top + size * 0.12, stem - size * 0.55, top - size * 0.1);
		pen.quadraticCurveTo(stem - size * 0.2, top - size * 0.1, stem, top + size * 0.05);
		pen.quadraticCurveTo(stem + size * 0.2, top - size * 0.1, stem + size * 0.55, top - size * 0.1);
		pen.quadraticCurveTo(stem + size * 0.4, top + size * 0.12, stem + size * 0.04, top + size * 0.16);
		pen.quadraticCurveTo(stem + size * 0.05, y - size * 0.3 * tail, stem + size * 0.13, y);
		pen.fill();
	}
}

/** Rocks on the horizon with a lighthouse. Gives where its lamp is. */
function lighthouse(pen: Pen, moment: Moment): { x: number; y: number } {
	const { width, height, seed, palette } = moment;
	const { isDark, shine, warm, deep, inks } = palette;
	const size = height * 0.13;
	const x = width * (0.3 + random(seed, 1, 31) * 0.08);
	const base = height * (HORIZON + 0.012);
	stamp(
		pen,
		moment,
		"lighthouse",
		[size * 4, size * 1.4],
		(own) => {
			const far = isDark ? inks[0] : blend(inks[0], shine, 0.4);
			const rock = blend(deep, far, isDark ? 0.35 : 0.3);
			own.translate(size * 2, size * 1.35);
			own.scale(size, size);
			own.fillStyle = rock;
			shape(
				own,
				[
					-1.7, 0, -1.2, -0.1, -0.8, -0.14, -0.5, -0.27, -0.2, -0.3, 0.25, -0.31, 0.5, -0.2, 0.8, -0.17, 1.1,
					-0.06, 1.5, 0,
				],
			);
			own.fillStyle = blend(rock, isDark ? shine : far, 0.35);
			shape(own, [-0.8, -0.14, -0.5, -0.27, -0.2, -0.3, -0.35, -0.12, -0.6, -0.04, -1.1, -0.04]);
			const wall = isDark ? blend(far, shine, 0.6) : shine;
			own.fillStyle = wall;
			shape(own, [-0.1, -0.29, -0.065, -0.95, 0.065, -0.95, 0.1, -0.29]);
			own.fillStyle = isDark ? blend(warm, far, 0.5) : warm;
			for (const up of [0.4, 0.62, 0.84])
				shape(own, [
					-0.094 + up * 0.03,
					-up,
					-0.09 + up * 0.03,
					-up - 0.1,
					0.09 - up * 0.03,
					-up - 0.1,
					0.094 - up * 0.03,
					-up,
				]);
			own.fillStyle = alpha(deep, 0.35);
			shape(own, [0.03, -0.29, 0.02, -0.95, 0.065, -0.95, 0.1, -0.29]);
			own.fillStyle = deep;
			own.fillRect(-0.095, -0.985, 0.19, 0.035);
			own.fillStyle = warm;
			own.fillRect(-0.045, -1.085, 0.09, 0.1);
			own.fillStyle = deep;
			shape(own, [-0.075, -1.085, 0, -1.19, 0.075, -1.085]);
		},
		{ x: x - size * 2, y: base - size * 1.35 },
	);
	return { x, y: base - size * 1.03 };
}

function beam(pen: Pen, { width, height, time, palette }: Moment, lamp: { x: number; y: number }): void {
	const turn = time * 0.42;
	for (const side of [0, Math.PI]) {
		// It turns round: long to the sides, short and wide towards us.
		const [across, towards] = [Math.cos(turn + side), Math.sin(turn + side)];
		const long = width * 0.75 * Math.abs(across) + height * 0.1;
		const spread = height * (0.03 + 0.1 * Math.max(0, towards));
		const [x, y] = [lamp.x + Math.sign(across) * long, lamp.y + height * 0.05 * towards];
		const light = pen.createLinearGradient(lamp.x, lamp.y, x, y);
		const strength = 0.12 + 0.5 * Math.abs(across);
		light.addColorStop(0, alpha(palette.warm, strength));
		light.addColorStop(0.35, alpha(palette.warm, strength * 0.4));
		light.addColorStop(1, alpha(palette.warm, 0));
		pen.fillStyle = light;
		shape(pen, [lamp.x, lamp.y - 1.5, x, y - spread, x, y + spread, lamp.x, lamp.y + 1.5]);
	}
	const flash = Math.max(0, Math.sin(turn), Math.sin(turn + Math.PI) * 1) ** 12;
	glow(pen, lamp.x, lamp.y, height * (0.035 + 0.06 * flash), palette.warm, 0.9);
}

export function sea(pen: Pen, moment: Moment): void {
	const { width, height, time, density, seed, palette } = moment;
	const { shine, inks, isDark, ground, warm, deep } = palette;
	const [air, water, light] = inks;
	const horizon = height * HORIZON;
	const sun = { x: width * (0.64 + random(seed, 3, 1) * 0.1), y: height * (isDark ? 0.17 : 0.2) };
	const glare = isDark ? shine : blend(shine, warm, 0.18);
	stamp(pen, moment, "sky", [width, height], (own) => {
		own.fillStyle = isDark
			? downward(own, 0, horizon, [blend(ground, air, 0.35), air, blend(air, light, 0.5)])
			: downward(own, 0, horizon, [air, blend(air, shine, 0.45), blend(shine, warm, 0.16)]);
		own.fillRect(0, 0, width, horizon + 2);
		if (isDark)
			for (let n = 0; n < 150; n++) {
				own.fillStyle = alpha(shine, 0.2 + random(seed, n, 43) * 0.8);
				disc(
					own,
					random(seed, n, 41) * width,
					random(seed, n, 42) * horizon * 0.95,
					0.5 + random(seed, n, 44) ** 3 * 1.2,
				);
			}
		glow(own, sun.x, sun.y, height * 0.42, glare, isDark ? 0.5 : 0.95);
		own.fillStyle = glare;
		disc(own, sun.x, sun.y, height * 0.042);
		own.fillStyle = downward(own, horizon, height, [
			isDark ? blend(water, light, 0.7) : blend(water, shine, 0.55),
			water,
			isDark ? blend(water, deep, 0.6) : blend(water, deep, 0.35),
		]);
		own.fillRect(0, horizon, width, height - horizon);
	});
	for (let n = 0; n < 5; n++) {
		const wide = Math.max(200, width * (0.13 + random(seed, n, 51) * 0.16));
		const way = width + wide * 1.4;
		const far = random(seed, n, 52);
		stamp(pen, moment, `cloud ${n}`, [wide, wide * 0.36], (own) => cumulus(own, moment, n, wide), {
			x: wrapped(((n + far) / 5) * way + time * (1.2 + far * 2), way) - wide * 1.2,
			y: height * (0.03 + (n % 3) * 0.1 + far * 0.04),
			opacity: isDark ? 0.5 : 0.92,
		});
	}
	const lamp = lighthouse(pen, moment);
	if (isDark) beam(pen, moment, lamp);

	const ridden = 13;
	const roller = rollerOf(moment, ridden);
	const size = height * 0.088;
	const sailed = wrapped(width * 0.42 + time * 5, width + size * 6) - size * 3;
	const every = 95;
	const turn = Math.floor((time + 62) / every);
	const dive = wrapped(time + 62, every) / 17;
	const dived = 8 + Math.floor(random(seed, turn, 61) * 3);
	const step = Math.max(9, width / 130);
	for (let n = 1; n <= ROWS; n++) {
		const row = rollerOf(moment, n);
		const bottom = n === ROWS ? height : rollerOf(moment, n + 1).y + row.high * 0.6;
		if (n === dived + 1 && dive < 1) {
			const at = rollerOf(moment, dived);
			whale(pen, moment, width * (0.2 + random(seed, turn, 62) * 0.55), at.y + at.high * 0.7, height * 0.075, dive);
		}
		if (n === ridden + 1) {
			const [behind, ahead] = [swell(roller, sailed - size * 0.6, time), swell(roller, sailed + size * 0.6, time)];
			const y = (behind + ahead) / 2;
			boat(pen, moment, sailed, y - size * 0.04, size, Math.atan2(ahead - behind, size * 1.2) * 0.75 + 0.05);
			pen.fillStyle = alpha(shine, isDark ? 0.4 : 0.8);
			for (let foam = 0; foam < 12; foam++) {
				const age = wrapped(time * 0.5 + foam / 12, 1);
				pen.beginPath();
				pen.ellipse(
					sailed - size * (0.55 + age * 1.6),
					y + size * (0.13 + age * 0.08),
					size * 0.12 * (1 - age * 0.5),
					size * 0.022,
					0,
					0,
					TURN,
				);
				pen.fill();
			}
		}
		const crest = [];
		for (let x = -step; x <= width + step; x += step) crest.push(x, swell(row, x, time));
		const far = 1 - row.near;
		const face = isDark ? blend(water, light, 0.12 + far * 0.55) : blend(water, shine, 0.04 + far ** 1.6 * 0.5);
		const foot = isDark ? blend(water, deep, 0.3 + row.near * 0.5) : blend(water, deep, 0.08 + row.near * 0.5);
		pen.fillStyle = downward(pen, row.y - row.high * 1.4, Math.max(bottom, row.y + 2), [
			blend(face, light, isDark ? 0.45 : 0.5 * (0.35 + row.near)),
			face,
			foot,
		]);
		pen.beginPath();
		pen.moveTo(-step, bottom);
		for (let at = 0; at < crest.length; at += 2) pen.lineTo(crest[at]!, crest[at + 1]!);
		pen.lineTo(width + step, bottom);
		pen.fill();
		pen.strokeStyle = alpha(isDark ? blend(light, shine, 0.6) : shine, 0.2 + row.near * 0.45);
		pen.lineWidth = 0.7 + row.near * 2.2;
		pen.beginPath();
		for (let at = 0; at < crest.length; at += 2) pen.lineTo(crest[at]!, crest[at + 1]!);
		pen.stroke();
		// The light lies on the water below it, broken by every wave.
		pen.fillStyle = glare;
		const sparks = 4 + Math.round(density * 16);
		for (let spark = 0; spark < sparks; spark++) {
			const side = random(seed + n, spark, 71) + random(seed + n, spark, 72) - 1;
			const x = sun.x + side * width * (0.035 + row.near * 0.24);
			const shown = Math.sin(time * (0.9 + random(seed + n, spark, 73) * 1.6) + random(seed + n, spark, 74) * TURN);
			if (shown < 0) continue;
			pen.globalAlpha = shown * (1 - Math.abs(side) * 0.7) * (isDark ? 0.9 : 0.95);
			pen.beginPath();
			pen.ellipse(
				x,
				swell(row, x, time) + row.high * (0.25 + random(seed + n, spark, 75) * 1.3) + 1,
				(2 + row.near * 24) * (0.4 + random(seed + n, spark, 76) * 0.8) * shown,
				0.6 + row.near * 2.3,
				0,
				0,
				TURN,
			);
			pen.fill();
		}
		pen.globalAlpha = 1;
	}
	for (let n = 0; n < 4; n++) {
		const bird = height * (0.011 + random(seed, n, 81) * 0.013);
		const way = width * 1.5;
		const flown = random(seed, n, 82) * 90 + time;
		gull(
			pen,
			wrapped(random(seed, n, 83) * way + time * (13 + n * 3), way) - width * 0.25,
			height * (0.16 + random(seed, n, 84) * 0.17 + 0.03 * Math.sin(flown * 0.23)),
			bird,
			// It beats its wings for a while, and glides for longer.
			Math.sin(flown * 0.4) > 0.25 ? flown * 5.5 : 0.6 + 0.15 * Math.sin(flown),
			isDark ? alpha(shine, 0.6) : blend(deep, air, 0.15),
		);
	}
}
