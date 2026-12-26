// Totals, taxes and document numbers. Every amount is a whole number of minor units (cents), every quantity a whole
// number of thousandths, every percentage a whole number of hundredths: nothing here is a fraction, so nothing drifts.
// Imports nothing of Pi Roam.

/** What a line of an offer or an invoice is counted from. */
export type Line = {
	/** Thousandths: 2.5 days are 2500. */
	readonly quantity: number;
	/** Minor units per 1 of the quantity. */
	readonly price: number;
	/** Hundredths of a percent point: 10 % are 1000. */
	readonly discount: number;
	/** Hundredths of a percent point: 20 % are 2000. */
	readonly tax: number;
};

/** The tax of one rate: the net it is counted on, and what it comes to. */
export type TaxPart = { readonly rate: number; readonly net: number; readonly tax: number };

export type Totals = {
	readonly net: number;
	readonly taxes: readonly TaxPart[];
	readonly tax: number;
	readonly gross: number;
};

/** `a × b ÷ c`, rounded half away from zero, exact however large the product is. */
export function mulDiv(a: number, b: number, c: number): number {
	const product = BigInt(a) * BigInt(b);
	const divisor = BigInt(c);
	const half = divisor / 2n;
	const rounded = product < 0n ? -((-product + half) / divisor) : (product + half) / divisor;
	const value = Number(rounded);
	if (!Number.isSafeInteger(value)) throw new RangeError("The amount is too large.");
	return value;
}

const QUANTITY = 1_000;
const PERCENT = 10_000;

/** A line's net in minor units: quantity × price less its discount, rounded once. */
export function lineNet({ quantity, price, discount }: Omit<Line, "tax">): number {
	return mulDiv(quantity, price * (PERCENT - discount), QUANTITY * PERCENT);
}

/**
 * The totals of `lines`: the nets are summed per tax rate and each rate's tax is counted once on its sum, so the
 * document's tax is what its tax lines say. Without `taxed` (reverse charge, small business) every rate counts as 0.
 */
export function totals(lines: readonly Line[], taxed = true): Totals {
	const nets = new Map<number, number>();
	for (const line of lines) {
		const rate = taxed ? line.tax : 0;
		nets.set(rate, (nets.get(rate) ?? 0) + lineNet(line));
	}
	const taxes = [...nets]
		.sort(([a], [b]) => b - a)
		.map(([rate, net]) => ({ rate, net, tax: mulDiv(net, rate, PERCENT) }));
	const net = taxes.reduce((sum, part) => sum + part.net, 0);
	const tax = taxes.reduce((sum, part) => sum + part.tax, 0);
	return { net, taxes, tax, gross: net + tax };
}

/** A document's number: `RE-2027-0014`. */
export function documentNumber(prefix: string, year: number, count: number): string {
	const digits = String(count).padStart(4, "0");
	return prefix === "" ? `${year}-${digits}` : `${prefix}-${year}-${digits}`;
}

/** `date` (`YYYY-MM-DD`) moved by `days`. */
export function addDays(date: string, days: number): string {
	const at = new Date(`${date}T00:00:00Z`);
	at.setUTCDate(at.getUTCDate() + days);
	return at.toISOString().slice(0, 10);
}

export type Country = "AT" | "DE" | "CH" | "GB";

/** What a country's organizations invoice with. Rates in hundredths of a percent point. */
export type Region = {
	readonly currency: string;
	readonly rates: readonly number[];
	/** What an invoice says when the recipient owes the tax. */
	readonly reverseCharge: { readonly en: string; readonly de: string };
	/** What an invoice of a small business says instead of a tax. */
	readonly smallBusiness: { readonly en: string; readonly de: string };
};

export const REGIONS: Readonly<Record<Country, Region>> = {
	AT: {
		currency: "EUR",
		rates: [2000, 1300, 1000, 0],
		reverseCharge: {
			en: "Reverse charge: the recipient owes the VAT.",
			de: "Übergang der Steuerschuld auf den Leistungsempfänger (Reverse Charge).",
		},
		smallBusiness: {
			en: "VAT exempt, small business (§ 6 Abs. 1 Z 27 UStG).",
			de: "Umsatzsteuerfrei aufgrund der Kleinunternehmerregelung (§ 6 Abs. 1 Z 27 UStG).",
		},
	},
	DE: {
		currency: "EUR",
		rates: [1900, 700, 0],
		reverseCharge: {
			en: "Reverse charge: the recipient owes the VAT (§ 13b UStG).",
			de: "Steuerschuldnerschaft des Leistungsempfängers (§ 13b UStG).",
		},
		smallBusiness: {
			en: "VAT exempt, small business (§ 19 UStG).",
			de: "Steuerfrei nach der Kleinunternehmerregelung (§ 19 UStG).",
		},
	},
	CH: {
		currency: "CHF",
		rates: [810, 380, 260, 0],
		reverseCharge: { en: "Not subject to Swiss VAT.", de: "Nicht der Schweizer Mehrwertsteuer unterliegend." },
		smallBusiness: { en: "Not registered for VAT.", de: "Nicht mehrwertsteuerpflichtig." },
	},
	GB: {
		currency: "GBP",
		rates: [2000, 500, 0],
		reverseCharge: { en: "Reverse charge: customer to pay the VAT to HMRC.", de: "Reverse Charge." },
		smallBusiness: { en: "Not registered for VAT.", de: "Nicht umsatzsteuerpflichtig." },
	},
};
