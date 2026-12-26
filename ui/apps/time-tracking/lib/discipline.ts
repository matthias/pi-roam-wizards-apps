/** Picker sentinel for unspecified — not a catalog name (Select forbids ""). */
export const UNSPECIFIED_PICKER_VALUE = "NONE";

const UNSPECIFIED_KEYS = new Set(["", "none", "gen", "general", "allgemein"]);

export interface DisciplineCatalogItem {
	name: string;
	short: string;
}

/** Collapse catalog “General” / NONE / empty into null so rows merge. */
export function normalizeDiscipline(value: string | null | undefined): string | null {
	if (value == null) {
		return null;
	}
	const trimmed = value.trim();
	if (!trimmed || UNSPECIFIED_KEYS.has(trimmed.toLowerCase())) {
		return null;
	}
	return trimmed;
}

/** Value for the discipline picker — unspecified maps to NONE, not a catalog row. */
export function disciplinePickerValue(value: string | null | undefined): string {
	return normalizeDiscipline(value) ?? UNSPECIFIED_PICKER_VALUE;
}

/**
 * Commercial-settings catalog for time-tracking pickers.
 * Drops unspecified names (those collapse to null on save) and appends
 * leftover names still present on rows/entries so historical values stay selectable.
 */
export function catalogDisciplines(
	catalog: DisciplineCatalogItem[],
	extraNames: Array<string | null | undefined> = [],
): DisciplineCatalogItem[] {
	const byName = new Map<string, DisciplineCatalogItem>();
	for (const item of catalog) {
		const name = normalizeDiscipline(item.name);
		if (!name || byName.has(name)) {
			continue;
		}
		const short = item.short.trim() || name;
		byName.set(name, { name, short });
	}
	for (const extra of extraNames) {
		const name = normalizeDiscipline(extra);
		if (!name || byName.has(name)) {
			continue;
		}
		byName.set(name, { name, short: name });
	}
	return [...byName.values()];
}
