// What the organization's documents are priced with: currency, tax rates, units and disciplines, as the pages read and write them.

import type { Plain, PlainRow } from "../../../kit/define.ts";
import type { Wanted } from "../../../kit/shapes.ts";
import { REGIONS } from "../../../logic/commercial/index.ts";
import { language } from "../../platform/i18n.ts";
import { allOf, isThere, listChanges, ONLY, records, rowOf } from "../../platform/records.ts";

export interface TaxRate {
	is_default?: boolean;
	label: string;
	name: string;
	value: number;
}

export interface Unit {
	label: string;
	name: string;
	singular?: string;
}

export interface Discipline {
	name: string;
	rate: number;
	short: string;
}

export interface CommercialSettings {
	currency?: string | null;
	currency_symbol?: string | null;
	default_locale?: string | null;
	disciplines?: Discipline[] | null;
	no_tax_reason?: string | null;
	number_locale?: string | null;
	tax_rates?: TaxRate[] | null;
	units?: Unit[] | null;
}

const called = (entity: string) => (records().app === "organization" ? entity : `organization.${entity}`);

/** What the app shown says itself, while there is no Organization: its usual rate, with the others invoices often have. */
async function getOwnSettings(signal?: AbortSignal): Promise<CommercialSettings> {
	const { currency, no_tax_reason, default_tax_rate } = await rowOf("settings", ONLY, signal);
	const usual = Number(default_tax_rate ?? 20);
	const rates = [...new Set([usual, ...REGIONS.AT.rates.map((rate) => rate / 100)])].sort((a, b) => b - a);
	const [hour, hours, day, days] = language() === "de" ? ["Std.", "Std.", "Tag", "Tage"] : ["h", "h", "day", "days"];
	return {
		currency: String(currency ?? "EUR"),
		no_tax_reason: no_tax_reason === null ? null : String(no_tax_reason),
		tax_rates: rates.map((value) => {
			const label = `${value.toLocaleString(language())} %`;
			return { label, name: label, value, is_default: value === usual };
		}),
		units: [
			{ name: "h", label: hours!, singular: hour! },
			{ name: "d", label: days!, singular: day! },
		],
		disciplines: [],
	};
}

export async function getCommercialSettings(signal?: AbortSignal): Promise<CommercialSettings> {
	if (!isThere("organization")) return getOwnSettings(signal);
	const [pricing, rates, units, disciplines] = await Promise.all([
		rowOf(called("commercial"), ONLY, signal),
		allOf({ entity: called("tax_rate") }, signal),
		allOf({ entity: called("unit") }, signal),
		getDisciplines(signal),
	]);
	return {
		...(pricing as CommercialSettings),
		tax_rates: rates.map(({ label, name, value, is_default }) => ({
			label: String(label),
			name: String(name ?? label),
			value: Number(value),
			is_default: is_default === true,
		})),
		units: units.map(({ label, name, singular }) => ({
			label: String(label),
			name: String(name),
			...(singular ? { singular: String(singular) } : {}),
		})),
		disciplines,
	};
}

export async function getDisciplines(signal?: AbortSignal): Promise<Discipline[]> {
	const rows = await allOf({ entity: called("discipline"), sort: { field: "order_index" } }, signal);
	return rows.map(({ name, short, rate }) => ({
		name: String(name),
		short: String(short ?? ""),
		rate: Number(rate ?? 0),
	}));
}

/** The rows a list becomes: what stays in its place keeps its id. */
async function listed(entity: string, list: readonly object[]): Promise<Wanted[]> {
	const now = await allOf({ entity });
	const next = list.map(
		(one, at) =>
			({ ...one, order_index: at, id: now[at]?.id ?? `${entity}-${crypto.randomUUID().slice(0, 12)}` }) as PlainRow,
	);
	return listChanges(entity, now, next);
}

export async function setCommercialSettings({ tax_rates, units, disciplines, ...pricing }: CommercialSettings) {
	const now = await rowOf("commercial", ONLY);
	const set = Object.fromEntries(
		Object.entries(pricing).filter(([field, value]) => field in now && now[field] !== (value || null)),
	) as Record<string, Plain>;
	const changes = [
		...(Object.keys(set).length > 0 ? [{ entity: "commercial", id: ONLY, set }] : []),
		...(tax_rates ? await listed("tax_rate", tax_rates) : []),
		...(units ? await listed("unit", units) : []),
		...(disciplines ? await listed("discipline", disciplines) : []),
	];
	if (changes.length > 0) await records().change(changes);
	return getCommercialSettings();
}
