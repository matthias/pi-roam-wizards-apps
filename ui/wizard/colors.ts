// SPDX-License-Identifier: CC-BY-4.0
/**
 * Fills, one per kind of wizard. Fixed, high-chroma
 * colours rather than the semantic accents (`--moss` is the success green,
 * `--rose` the danger red), which sit muted on purpose and turned the jelly
 * coat into a dull gummy. A theme can still repaint any of them through its
 * `--wizards-<fill>` property.
 */
export const WIZARD_FILL = {
	cobalt: "var(--wizards-cobalt, oklch(60% 0.23 262))",
	amber: "var(--wizards-amber, oklch(82% 0.17 78))",
	moss: "var(--wizards-moss, oklch(72% 0.22 145))",
	rose: "var(--wizards-rose, oklch(64% 0.25 18))",
	ember: "var(--wizards-ember, oklch(70% 0.21 42))",
	teal: "var(--wizards-teal, oklch(74% 0.16 192))",
	violet: "var(--wizards-violet, oklch(60% 0.25 300))",
	magenta: "var(--wizards-magenta, oklch(65% 0.28 345))",
	citron: "var(--wizards-citron, oklch(89% 0.2 118))",
	slate: "var(--wizards-slate, oklch(66% 0.13 235))",
} as const;

export type WizardKind =
	| "round"
	| "drop"
	| "dome"
	| "flame"
	| "oval"
	| "bean"
	| "pebble"
	| "sprout"
	| "tower"
	| "wedge";
