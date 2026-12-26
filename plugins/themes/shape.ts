// The shape of the page: Pi Roam's own typefaces and corners, or those of the wizards apps on all of Pi Roam.

import { STYLE_ATTRIBUTE } from "./preference.ts";

const SHAPED = `:root[${STYLE_ATTRIBUTE}="rounded"]`;
const RADIUS = "border-radius: var(--semantic-dimension-radius-full)";

const headings = [1, 2, 3, 4, 5, 6]
	.map((level) => `--semantic-typography-heading-app-${level}-font-family: var(--wizards-font-heading);`)
	.join("");

/** The rows of the sidebar are buttons too, but stay rows. The rows of a list with lines between them fill the space from
 * line to line, so their corners are square. */
export const SHAPE_CSS = `${SHAPED} {
	--wizards-font-heading: "Space Grotesk", var(--primitive-font-family-sans-serif);
	--primitive-font-family-sans-serif: "Geist", "Helvetica Neue", "Arial", sans-serif;
	--semantic-font-family-prose: var(--primitive-font-family-sans-serif);
	--semantic-font-family-ui: var(--primitive-font-family-sans-serif);
	--semantic-dimension-radius-small: 0.5rem;
	--semantic-dimension-radius-medium: 0.625rem;
	--semantic-dimension-radius-large: 0.875rem;
	${headings}
}
${SHAPED} :is(button, a)[data-hierarchy]:not([data-coding-rail] *),
${SHAPED} :is(button, a)[data-icon-button],
${SHAPED} :is(button, a)[data-icon-button]::before { ${RADIUS}; }
${SHAPED} li > [class*="_rows_row"] { border-radius: 0; }`;
