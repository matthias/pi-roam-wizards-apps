// The usual tax rates of a country.

import type { TaxRate } from "../api.ts";
import atTax from "../data/AT/tax-rates.json" with { type: "json" };
import chTax from "../data/CH/tax-rates.json" with { type: "json" };
import deTax from "../data/DE/tax-rates.json" with { type: "json" };
import gbTax from "../data/GB/tax-rates.json" with { type: "json" };

export type TaxPreset = Pick<TaxRate, "label" | "name" | "value">;

const taxPresets = (pack: { rates: readonly TaxPreset[] }): TaxPreset[] =>
	pack.rates.map(({ label, name, value }) => ({ label, name, value }));

/** By the country's two letters. */
export const STANDARD_TAX_PRESETS: Record<string, TaxPreset[]> = {
	AT: taxPresets(atTax),
	CH: taxPresets(chTax),
	DE: taxPresets(deTax),
	GB: taxPresets(gbTax),
	US: [],
};

/** `de-AT` → `AT`; `AT` → `AT`. */
function normalizeRegion(input: string | null | undefined): string {
	const trimmed = String(input ?? "").trim();
	if (!trimmed) {
		return "";
	}
	const localeMatch = trimmed.match(/^[a-z]{2}-([a-z]{2})$/i);
	if (localeMatch?.[1]) {
		return localeMatch[1].toUpperCase();
	}
	return trimmed.toUpperCase();
}

export function mergeStandardTaxRatesForRegion(current: TaxRate[], region: string): TaxRate[] {
	const presets = STANDARD_TAX_PRESETS[normalizeRegion(region)] ?? [];
	if (presets.length === 0) {
		return current;
	}

	const next: TaxRate[] = current.map((r) => ({ ...r }));
	const hadDefault = next.some((r) => r.is_default);

	for (const p of presets) {
		if (next.some((r) => r.value === p.value)) {
			continue;
		}
		next.push({
			label: p.label,
			name: p.name,
			value: p.value,
		});
	}

	if (!(hadDefault || next.some((r) => r.is_default))) {
		const firstPositive = next.find((r) => r.value > 0);
		if (firstPositive) {
			const idx = next.indexOf(firstPositive);
			next[idx] = { ...next[idx], is_default: true };
		}
	}

	return next;
}
