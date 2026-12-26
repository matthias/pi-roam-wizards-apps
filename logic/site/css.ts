// What the CSS of a website says of its brand: its colours, and the fonts it uses.

const FONT_WEIGHTS = [100, 200, 300, 400, 500, 600, 700, 800, 900];

export function hex(value: string): string | null {
	const v = value.trim().toLowerCase();
	const short = v.match(/^#([0-9a-f])([0-9a-f])([0-9a-f])$/);
	if (short) {
		return `#${short[1]}${short[1]}${short[2]}${short[2]}${short[3]}${short[3]}`;
	}
	if (/^#[0-9a-f]{6}$/.test(v)) {
		return v;
	}
	if (/^#[0-9a-f]{8}$/.test(v)) {
		return v.slice(0, 7);
	}
	const rgb = v.match(/^rgba?\(\s*(\d{1,3})[\s,]+(\d{1,3})[\s,]+(\d{1,3})/);
	if (rgb) {
		return toHex(rgb.slice(1, 4).map(Number));
	}
	const hsl = v.match(/^hsla?\(\s*([\d.]+)(?:deg)?[\s,]+([\d.]+)%[\s,]+([\d.]+)%/);
	if (hsl) {
		const [h, sat, l] = [Number(hsl[1]), Number(hsl[2]) / 100, Number(hsl[3]) / 100];
		const f = (n: number) => {
			const k = (n + h / 30) % 12;
			return 255 * (l - sat * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1)));
		};
		return toHex([f(0), f(8), f(4)]);
	}
	const ok = v.match(/^oklch\(\s*([\d.]+)(%?)\s+([\d.]+)\s+([\d.]+)/);
	if (ok) {
		return toHex(oklchToRgb(Number(ok[1]) / (ok[2] ? 100 : 1), Number(ok[3]), Number(ok[4])));
	}
	return null;
}

const toHex = (rgb: number[]) =>
	`#${rgb
		.map((n) =>
			Math.round(Math.max(0, Math.min(255, n)))
				.toString(16)
				.padStart(2, "0"),
		)
		.join("")}`;

/** OKLCH (as CSS writes it, Tailwind 4 among others) in sRGB, 0–255. */
function oklchToRgb(l: number, c: number, h: number): number[] {
	const a = c * Math.cos((h * Math.PI) / 180);
	const b = c * Math.sin((h * Math.PI) / 180);
	const l_ = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3;
	const m_ = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3;
	const s_ = (l - 0.0894841775 * a - 1.291485548 * b) ** 3;
	const linear = [
		4.0767416621 * l_ - 3.3077115913 * m_ + 0.2309699292 * s_,
		-1.2684380046 * l_ + 2.6097574011 * m_ - 0.3413193965 * s_,
		-0.0041960863 * l_ - 0.7034186147 * m_ + 1.707614701 * s_,
	];
	return linear.map((x) => 255 * (x <= 0.0031308 ? 12.92 * x : 1.055 * Math.max(0, x) ** (1 / 2.4) - 0.055));
}

/** How far a colour is from grey, 0–255. */
export function chroma(color: string): number {
	const [r, g, b] = [1, 3, 5].map((i) => Number.parseInt(color.slice(i, i + 2), 16));
	return Math.max(r, g, b) - Math.min(r, g, b);
}

/** A colour as CSS writes it: hex, rgb(), hsl() or oklch(). */
const COLOUR = /#[0-9a-fA-F]{3,8}\b|rgba?\([^)]*\)|hsla?\([^)]*\)|oklch\([^)]*\)/;

/**
 * Variables that are machinery, not the site's colours: Tailwind's own, and the preset palette
 * WordPress puts on every page.
 */
const MACHINERY = /^--(tw-|wp--preset--)/;

/** A variable's definition, and whether it sits on the root (`:root`, `html`, …) or deeper. */
interface CssVariable {
	value: string;
	root: boolean;
}

/** Every custom property the CSS defines, in order. */
function variablesOf(css: string): Map<string, CssVariable[]> {
	const out = new Map<string, CssVariable[]>();
	for (const rule of css.replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/([^{}]*)\{([^{}]*)\}/g)) {
		const root = rule[1].split(",").some((s) => /^(:root|:host|html|body)$/i.test(s.trim()));
		for (const decl of rule[2].split(";")) {
			const m = decl.match(/^\s*(--[\w-]+)\s*:\s*([\s\S]*?)\s*$/);
			if (m?.[2]) {
				out.set(m[1], [...(out.get(m[1]) ?? []), { value: m[2], root }]);
			}
		}
	}
	return out;
}

/** The arguments of a CSS function, split at the commas outside parentheses. */
function argsOf(inner: string): string[] {
	const args: string[] = [];
	let depth = 0;
	let from = 0;
	for (let i = 0; i < inner.length; i++) {
		const c = inner[i];
		if (c === "(") {
			depth++;
		} else if (c === ")") {
			depth--;
		} else if (c === "," && depth === 0) {
			args.push(inner.slice(from, i).trim());
			from = i + 1;
		}
	}
	args.push(inner.slice(from).trim());
	return args;
}

/** `name(…)` when the whole value is that one call: its name and what is inside. */
function callOf(value: string): { name: string; inner: string } | null {
	const open = value.match(/^([\w-]+)\(/);
	if (!open || !value.endsWith(")")) {
		return null;
	}
	let depth = 0;
	for (let i = open[0].length - 1; i < value.length; i++) {
		depth += value[i] === "(" ? 1 : value[i] === ")" ? -1 : 0;
		if (depth === 0) {
			return i === value.length - 1 ? { name: open[1].toLowerCase(), inner: value.slice(open[0].length, -1) } : null;
		}
	}
	return null;
}

const rgbOf = (color: string) => [1, 3, 5].map((i) => Number.parseInt(color.slice(i, i + 2), 16));

/**
 * Colours as the page draws them: a value that refers to variables (`var(--accent)`, through
 * any number of them) or mixes colours (`color-mix(in oklch, var(--accent) 20%, white)`) is
 * followed to its colour. A variable counts as the page's root sets it, the last definition
 * winning as in the cascade; one only a part of the page sets counts where the root has none.
 */
export function paletteOf(css: string) {
	const variables = variablesOf(css);
	const definitions = (name: string) => {
		const all = variables.get(name) ?? [];
		return [...all.filter((d) => d.root).reverse(), ...all.filter((d) => !d.root).reverse()];
	};
	// The text a variable stands for, its own variables written out: for `hsl(var(--h) 50% 40%)`.
	const text = (value: string, seen: string[]): string =>
		seen.length > 16
			? value
			: value.replace(/var\(\s*(--[\w-]+)\s*(?:,([^()]*))?\)/g, (_, name: string, fallback) => {
					const own = seen.includes(name) ? undefined : definitions(name)[0];
					return own ? text(own.value, [...seen, name]) : (fallback?.trim() ?? "");
				});
	const known = new Map<string, string | null>();
	const variable = (name: string, seen: string[]): string | null => {
		if (seen.includes(name)) {
			return null;
		}
		if (!known.has(name)) {
			known.set(
				name,
				definitions(name).reduce<string | null>((found, d) => found ?? colour(d.value, [...seen, name]), null),
			);
		}
		return known.get(name) ?? null;
	};
	const colour = (raw: string, seen: string[]): string | null => {
		const value = raw.replace(/!important$/i, "").trim();
		if (seen.length > 16) {
			return null;
		}
		const call = callOf(value);
		if (call?.name === "var") {
			const [name, fallback] = argsOf(call.inner);
			return variable(name, seen) ?? (fallback ? colour(fallback, seen) : null);
		}
		if (call?.name === "color-mix") {
			return mixed(argsOf(call.inner).slice(1), seen);
		}
		if (value.includes("var(")) {
			return hex(text(value, seen));
		}
		return NAMED[value.toLowerCase()] ?? hex(value);
	};
	// Mixed as sRGB, as the colours a stylesheet compiles for browsers without color-mix() are.
	const mixed = (parts: string[], seen: string[]): string | null => {
		if (parts.length !== 2) {
			return null;
		}
		const [a, b] = parts.map((p) => {
			const m = p.match(/^([\s\S]*?)\s*(\d+(?:\.\d+)?)%$/);
			return { color: (m ? m[1] : p).trim(), share: m ? Number(m[2]) : null };
		});
		const pa = a.share ?? (b.share === null ? 50 : 100 - b.share);
		const pb = b.share ?? 100 - pa;
		if (/^transparent$/i.test(b.color)) {
			return colour(a.color, seen);
		}
		if (/^transparent$/i.test(a.color)) {
			return colour(b.color, seen);
		}
		const [ca, cb] = [colour(a.color, seen), colour(b.color, seen)];
		if (!ca || !cb || pa + pb <= 0) {
			return null;
		}
		const [ra, rb] = [rgbOf(ca), rgbOf(cb)];
		return toHex(ra.map((x, i) => (x * pa + rb[i] * pb) / (pa + pb)));
	};
	return { variables, colour };
}

const NAMED: Record<string, string> = { white: "#ffffff", black: "#000000" };

/** A step of a scale (`-200`, `-dark`): the base colour says more about the brand. */
const SHADE = /[-_](\d{2,3}|light(er)?|dark(er)?|muted|subtle|soft|hover|active)$/i;

export function coloursOf(css: string) {
	const { variables: defined, colour } = paletteOf(css);
	const variables: { name: string; value: string }[] = [];
	for (const name of defined.keys()) {
		const value = MACHINERY.test(name) ? null : colour(`var(${name})`, []);
		if (value) {
			variables.push({ name, value });
		}
	}
	const counts = new Map<string, number>();
	const own = css.replace(/--(?:tw-|wp--preset--)[\w-]*\s*:[^;}]*/g, "");
	for (const m of own.matchAll(new RegExp(COLOUR.source, "g"))) {
		const value = hex(m[0]);
		if (value) {
			counts.set(value, (counts.get(value) ?? 0) + 1);
		}
	}
	// A brand's own colours are the ones its stylesheet refers to again and again.
	const uses = new Map<string, number>();
	for (const m of css.matchAll(/var\(\s*(--[\w-]+)/g)) {
		uses.set(m[1], (uses.get(m[1]) ?? 0) + 1);
	}
	const rank = (name: string) =>
		(/brand|primary|accent|main|theme/i.test(name) ? 4 : /secondary|highlight|cta|link/i.test(name) ? 2 : 0) -
		Number(SHADE.test(name));
	return {
		variables: variables
			.sort((a, b) => rank(b.name) - rank(a.name) || (uses.get(b.name) ?? 0) - (uses.get(a.name) ?? 0))
			// Variables that are another one's colour by another name (`--color-accent` → `--accent`).
			.filter((v, i, all) => all.findIndex((x) => x.value === v.value) === i)
			.slice(0, 24),
		frequent: [...counts.entries()]
			.sort((a, b) => Number(chroma(b[0]) > 24) - Number(chroma(a[0]) > 24) || b[1] - a[1])
			.slice(0, 12)
			.map(([value]) => value),
	};
}

/** Family names that are no brand's own: generic and system faces. */
const GENERIC_FONT =
	/^(serif|sans-serif|monospace|cursive|fantasy|system-ui|ui-[a-z-]+|-apple-system|blinkmacsystemfont|inherit|initial|unset|revert|emoji|math|fangsong|segoe ui( emoji| symbol)?|helvetica( neue)?|arial|roboto|noto (sans|color emoji)|apple color emoji|courier( new)?|times( new roman)?|georgia|menlo|monaco|consolas|var\(.*|liberation mono|sfmono-regular|sf mono|sf pro( text| display)?|dejavu sans( mono)?)$/i;

/** Faces that draw icons, not text: "icons", Font Awesome, Dashicons, … */
const ICON_FONT = /icon|awesome|glyph|fontello|icomoon|^(slick|swiper|feather)$/i;

/**
 * No family at all: the object-fit polyfill's `font-family: "object-fit: cover;"`, and other
 * values that carry CSS rather than a name.
 */
const NO_FAMILY = /[:;=(){}]|^\d/;

/** "Geist Variable" is Geist: a variable font's file name, not another family. */
const familyName = (raw: string) =>
	raw
		.replace(/^[\s"'(]+|[\s"')]+$/g, "")
		.replace(/\s+variable$/i, "")
		.trim();

/** The weight a face's name carries: "Geomanist-Medium", "Inter Bold". */
const WEIGHT_WORDS: Record<string, number> = {
	thin: 100,
	hairline: 100,
	extralight: 200,
	ultralight: 200,
	light: 300,
	book: 400,
	regular: 400,
	normal: 400,
	medium: 500,
	semibold: 600,
	demibold: 600,
	bold: 700,
	extrabold: 800,
	ultrabold: 800,
	heavy: 900,
	black: 900,
};

const STYLED =
	/^(.+?)([-\s])((?:extra|ultra|semi|demi)?-?(?:thin|hairline|light|book|regular|normal|medium|bold|heavy|black))?\s?(italic|oblique)?$/i;

/** A `font-weight` as numbers: "400", "bold", "100 900". */
const weightsOf = (value: string) =>
	value
		.trim()
		.split(/\s+/)
		.map((w) => (/^normal$/i.test(w) ? 400 : /^bold$/i.test(w) ? 700 : Number(w)))
		.filter((n) => n >= 100 && n <= 900);

/**
 * The typefaces a page uses, most used first, with the weights its `@font-face` rules or its
 * Google / Bunny Fonts links name. A face named for its weight ("Geomanist-Medium") is a weight
 * of its family; icon fonts and values that are no names are left out. `headings`: the page sets
 * its headings in it.
 */
export function fontsOf(css: string, html: string): { family: string; weights: number[]; headings?: boolean }[] {
	const counts = new Map<string, number>();
	const faces: { family: string; weights: number[] | null }[] = [];
	const google = new Map<string, number[]>();
	const heading = new Set<string>();
	const count = (family: string, n = 1) => counts.set(family, (counts.get(family) ?? 0) + n);
	const first = (decl: string) =>
		decl
			.split(",")
			.map(familyName)
			.find((f) => /[a-z]/i.test(f) && !GENERIC_FONT.test(f));
	const own = (family: string | undefined) =>
		family && !NO_FAMILY.test(family) && !ICON_FONT.test(family) ? family : undefined;
	// --font-weight-…, --font-size-… and the like are no families.
	const DECL = /(?:font-family|--font-(?!weight|size|feature|variation|style|stretch)[\w-]+)\s*:\s*([^;}]+)/gi;
	for (const m of css.matchAll(DECL)) {
		const family = own(first(m[1]));
		if (family) {
			count(family);
		}
	}
	for (const rule of css.matchAll(/([^{}]*)\{([^{}]*)\}/g)) {
		if (/^\s*@font-face/i.test(rule[1])) {
			continue;
		}
		const forHeadings = /(^|[\s,>+~])h[1-3]\b|heading|headline|title|display/i.test(rule[1]);
		for (const m of rule[2].matchAll(DECL)) {
			const family = own(first(m[1]));
			if (family && (forHeadings || /^--font-(heading|headline|display|title)/i.test(m[0]))) {
				heading.add(family);
			}
		}
	}
	for (const m of css.matchAll(/@font-face\s*\{([^}]*)\}/gi)) {
		const family = own(first(m[1].match(/font-family\s*:\s*([^;]+)/i)?.[1] ?? ""));
		const weight = m[1].match(/font-weight\s*:\s*([^;]+)/i)?.[1];
		if (family) {
			faces.push({ family, weights: weight ? weightsOf(weight) : null });
		}
	}
	// fonts.googleapis.com/css2?family=Inter:wght@400;700 and fonts.bunny.net/css?family=inter:400,700
	for (const m of html.matchAll(/fonts\.(?:googleapis\.com|bunny\.net)\/css2?\?([^"'\s>]+)/gi)) {
		for (const part of m[1].replace(/&amp;/g, "&").split("&")) {
			if (!part.startsWith("family=")) {
				continue;
			}
			for (const one of decodeURIComponent(part.slice(7)).split("|")) {
				const [name, spec = ""] = one.split(":");
				const family = familyName(name.replace(/\+/g, " ").replace(/-/g, " ")).replace(/\b\w/g, (c) =>
					c.toUpperCase(),
				);
				count(family, 3);
				google.set(family, [
					...(google.get(family) ?? []),
					...(spec.match(/\d{3}/g) ?? []).map(Number).filter((w) => w >= 100 && w <= 900),
				]);
			}
		}
	}
	// A face named for its weight is that weight of its family: always with a hyphen, as font
	// files name them; with a space only where the family is used too ("Archivo Black" is one).
	const named = new Set([...counts.keys(), ...faces.map((f) => f.family)]);
	const fold = (name: string): { family: string; weight?: number } => {
		const m = name.match(STYLED);
		if (!(m && (m[3] || m[4])) || (m[2] !== "-" && !named.has(m[1]))) {
			return { family: name };
		}
		return { family: m[1], weight: m[3] ? WEIGHT_WORDS[m[3].toLowerCase().replace("-", "")] : 400 };
	};
	const total = new Map<string, number>();
	const weights = new Map<string, Set<number>>();
	const weigh = (family: string, list: number[]) =>
		weights.set(family, new Set([...(weights.get(family) ?? []), ...list]));
	for (const [name, n] of counts) {
		const { family } = fold(name);
		total.set(family, (total.get(family) ?? 0) + n);
	}
	for (const face of faces) {
		const { family, weight } = fold(face.family);
		const range = face.weights ?? [weight ?? 400];
		if (range.length) {
			const [lo, hi] = [Math.min(...range), Math.max(...range)];
			weigh(
				family,
				FONT_WEIGHTS.filter((w) => w >= lo && w <= hi),
			);
		}
	}
	for (const [family, list] of google) {
		weigh(family, list);
	}
	const headings = new Set([...heading].map((f) => fold(f).family));
	return [...total.entries()]
		.sort((a, b) => b[1] - a[1])
		.slice(0, 6)
		.map(([family]) => ({
			family,
			weights: [...(weights.get(family) ?? [])].sort((a, b) => a - b),
			...(headings.has(family) ? { headings: true } : {}),
		}));
}

/** Greys and near-whites say nothing about a brand. */
function telling(color: string): boolean {
	const r = Number.parseInt(color.slice(1, 3), 16);
	const g = Number.parseInt(color.slice(3, 5), 16);
	const b = Number.parseInt(color.slice(5, 7), 16);
	const spread = Math.max(r, g, b) - Math.min(r, g, b);
	const light = (r + g + b) / 3;
	return spread > 24 && light > 24 && light < 235;
}

/** A colour's hue, 0–360. */
function hue(color: string): number {
	const [r, g, b] = [1, 3, 5].map((i) => Number.parseInt(color.slice(i, i + 2), 16) / 255);
	const max = Math.max(r, g, b);
	const d = max - Math.min(r, g, b);
	if (d === 0) {
		return 0;
	}
	const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
	return (h * 60 + 360) % 360;
}

/** Two colours of one hue, a shade of the other: one brand colour, not two. */
function shadeOf(a: string, b: string): boolean {
	const d = Math.abs(hue(a) - hue(b));
	return Math.min(d, 360 - d) < 20;
}

/**
 * Up to three brand colours out of what the site declares and uses: the theme colour first, then
 * the stylesheet's named colours, then the most used ones; greys and near-whites left out, and
 * shades of a colour already taken.
 */
export function brandColors(brand: {
	themeColor: string | null;
	variables: { name: string; value: string }[];
	frequent: string[];
}): { name: string; value: string }[] {
	const candidates = [
		...(brand.themeColor ? [{ name: "Brand", value: brand.themeColor }] : []),
		...brand.variables,
		...brand.frequent.map((value, i) => ({ name: `Colour ${i + 1}`, value })),
	];
	const colors: { name: string; value: string }[] = [];
	for (const c of candidates) {
		const value = hex(c.value);
		if (value && telling(value) && !colors.some((x) => shadeOf(x.value, value))) {
			colors.push({ name: c.name.replace(/^--/, "").slice(0, 120) || "Colour", value });
		}
		if (colors.length === 3) {
			break;
		}
	}
	return colors;
}
