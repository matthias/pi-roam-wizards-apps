/**
 * Styleguide: single-line text fields and aligned controls (input, select trigger,
 * date trigger, input group shell, number stepper).
 *
 * - Border radius: **8px** (`rounded-lg`).
 * - Height: Tailwind **`h-9`** / **`min-h-9`** (36px).
 */
export const formFieldRadiusClassName = "rounded-lg" as const;

export const formFieldSingleLineHeightClassName = "h-9 min-h-9" as const;

/** Combined height + corner radius for `Input` and similar. */
export const formFieldSingleLineMetricsClassName = "h-9 min-h-9 rounded-lg" as const;
