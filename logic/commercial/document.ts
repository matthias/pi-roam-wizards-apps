// An offer or an invoice as a sheet of paper: recipient and sender, what it is about, its positions, what it comes to.

import {
	type Drawn,
	type EntityName,
	type Field,
	type Stored,
	type StoredRow,
	type Tx,
	words,
} from "../../kit/define.ts";
import {
	buildPlaceholderContext,
	type PlaceholderContext,
	resolvePlaceholders,
} from "../../ui/commercial-editor/commercial-core/placeholders.ts";
import { formatPhaseIndex } from "../../ui/commercial-editor/commercial-core/utils/formatPhaseIndex.ts";
import { counts, taxOf, totalsOf, type Usual, usualOf } from "./blocks.ts";
import { lineNet } from "./index.ts";
import { escaped, printable, says } from "./rich.ts";

const WORDS = {
	de: {
		recipient: "Empfänger",
		pos: "Pos",
		what: "Beschreibung",
		amount: "Menge / Einheit",
		price: "Einzelpreis",
		tax: "USt.",
		total: "Gesamt",
		fixed: "pauschal",
		phases: "Phasenübersicht",
		general: "Allgemein",
		phase: "Phase",
		net: "Netto",
		gross: "Brutto",
		vatId: "UID-Nr.",
		taxNumber: "Steuernr.",
		register: "Firmenbuch",
		units: { h: ["Std.", "Std."], d: ["Tage", "Tag"] },
	},
	en: {
		recipient: "Recipient",
		pos: "No.",
		what: "Description",
		amount: "Quantity / unit",
		price: "Unit price",
		tax: "VAT",
		total: "Total",
		fixed: "fixed",
		phases: "Phases",
		general: "General",
		phase: "Phase",
		net: "Net",
		gross: "Total",
		vatId: "VAT ID",
		taxNumber: "Tax no.",
		register: "Reg. no.",
		units: { h: ["h", "h"], d: ["days", "day"] },
	},
} as const;
export type Language = keyof typeof WORDS;

/** The organization as its documents name it. */
export type Sender = {
	readonly language: Language;
	/** Dates and amounts are written this way: `de-AT`. */
	readonly locale: string;
	readonly name: string;
	readonly address: readonly string[];
	readonly email: string;
	readonly phone: string;
	readonly vatId: string;
	readonly taxNumber: string;
	readonly register: string;
	readonly bank: string;
	readonly iban: string;
	readonly bic: string;
	/** The names of the units: several, one. */
	readonly units: Readonly<Record<string, readonly [string, string]>>;
	/** The logo as a picture of its own: nothing is fetched while printing. */
	readonly logo?: string;
};

const own = (en: string, de: string, more: object = {}) =>
	({ type: "text", label: words(en, de), about: "Used while the place has no Organization app.", ...more }) as Field;

/** What the settings of offers and of invoices say themselves while there is no Organization app beside them. */
export const OWN_FIELDS: Readonly<Record<string, Field>> = {
	sender_name: own("Your organization", "Deine Organisation"),
	sender_address: own("Your address", "Deine Adresse", { long: true }),
	sender_email: own("Your e-mail", "Deine E-Mail"),
	sender_phone: own("Your phone", "Dein Telefon"),
	sender_vat_id: own("Your VAT ID", "Deine UID-Nummer"),
	sender_tax_number: own("Your tax number", "Deine Steuernummer"),
	sender_register: own("Your company register number", "Deine Firmenbuchnummer"),
	sender_bank: own("Your bank", "Deine Bank"),
	sender_iban: own("Your IBAN", "Deine IBAN"),
	sender_bic: own("Your BIC", "Deine BIC"),
	currency: own("Currency", "Währung", { max: 3, start: "EUR" }),
	default_tax_rate: {
		type: "decimal",
		decimals: 2,
		unit: "percent",
		label: words("Usual VAT", "Übliche USt."),
		start: 2000,
		about: "Used while the place has no Organization app.",
	},
	no_tax_reason: own("Reason for no VAT", "Grund für keine USt."),
};

/** What a new document of an app is priced with: Organization's, or the app's own settings. */
export async function pricingOf(tx: Tx, settings: EntityName): Promise<Record<string, Stored>> {
	const here = await tx.has("organization");
	const from = await tx.only(here ? "organization.commercial" : settings);
	const rates = here ? await tx.all("organization.tax_rate") : [];
	return {
		currency: from.currency ?? "EUR",
		no_tax_reason: from.no_tax_reason ?? null,
		default_tax_rate: here
			? ((rates.find((rate) => rate.is_default === 1) ?? rates[0])?.value ?? 2000)
			: (from.default_tax_rate ?? 2000),
	};
}

/** Who sends an app's documents: Organization, or what the app's own settings say. */
export async function senderOf(tx: Tx, settings: EntityName): Promise<Sender> {
	if (!(await tx.has("organization"))) return ownSender(await tx.only(settings));
	const profile = await tx.only("organization.profile");
	const pricing = await tx.only("organization.commercial");
	const units = await tx.all("organization.unit");
	const text = (name: string) => String(profile[name] ?? "");
	const logo = text("logo_url");
	return {
		...(/^data:image\/(?:png|jpeg|gif|webp|svg\+xml)[;,]/.test(logo) ? { logo } : {}),
		language: String(pricing.default_locale ?? "de").startsWith("de") ? "de" : "en",
		locale: localeOf(String(pricing.number_locale ?? "de-DE")),
		name: text("name") || text("brand_name"),
		address: [
			text("address_street"),
			text("address_street_2"),
			[text("address_zip"), text("address_city")].filter(Boolean).join(" "),
			text("address_country"),
		].filter(Boolean),
		email: text("email"),
		phone: text("phone"),
		vatId: text("vat_id"),
		taxNumber: text("tax_number"),
		register: text("company_registration_number"),
		bank: text("bank_name"),
		iban: text("bank_iban"),
		bic: text("bank_bic"),
		units: Object.fromEntries(
			units.map(({ name, label, singular }) => [String(name), [String(label), String(singular ?? label)]]),
		),
	};
}

function ownSender(settings: StoredRow): Sender {
	const text = (name: string) => String(settings[`sender_${name}`] ?? "");
	return {
		language: "de",
		locale: "de-DE",
		name: text("name"),
		address: text("address").split("\n").filter(Boolean),
		email: text("email"),
		phone: text("phone"),
		vatId: text("vat_id"),
		taxNumber: text("tax_number"),
		register: text("register"),
		bank: text("bank"),
		iban: text("iban"),
		bic: text("bic"),
		units: {},
	};
}

function localeOf(name: string): string {
	try {
		return Intl.getCanonicalLocales(name)[0] ?? "de-DE";
	} catch {
		return "de-DE";
	}
}

export type Paper = {
	readonly sender: Sender;
	readonly recipient: { readonly name: string; readonly lines: readonly string[] };
	/** Number, dates, reference: a name and what it is. */
	readonly facts: readonly (readonly [name: string, value: string])[];
	readonly title: string;
	readonly introduction: unknown;
	readonly notes: unknown;
	/** The document itself: its currency, and how it shows phases and taxes. */
	readonly head: StoredRow;
	readonly blocks: readonly StoredRow[];
	readonly placeholders: Parameters<typeof buildPlaceholderContext>[0];
	/** What the file is called. */
	readonly file: string;
	/** Written across a sheet that isn't final. */
	readonly mark?: string;
};

export const dateIn = ({ locale }: Sender, date: unknown): string =>
	date
		? new Intl.DateTimeFormat(locale, { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "UTC" }).format(
				new Date(`${String(date).slice(0, 10)}T00:00:00Z`),
			)
		: "";

export const moneyIn = ({ locale }: Sender, currency: unknown): ((cents: number) => string) => {
	const code = /^[A-Za-z]{3}$/.test(String(currency)) ? String(currency).toUpperCase() : "EUR";
	const format = new Intl.NumberFormat(locale, { style: "currency", currency: code });
	return (cents) => format.format(cents / 100);
};

export function paper(given: Paper): Drawn {
	const { sender, recipient, facts, title, head, blocks, mark } = given;
	const say = WORDS[sender.language];
	const money = moneyIn(sender, head.currency);
	const usual = usualOf(head);
	const sums = totalsOf(blocks, usual);
	const context = placeholdersOf(given, sums, money);
	const rich = (html: unknown, name: string) =>
		says(html) ? `<div class="${name}">${resolvePlaceholders(printable(html), context)}</div>` : "";
	const line = (text: string, name = "") => (text === "" ? "" : `<div class="${name}">${escaped(text)}</div>`);
	const shownTaxes = sums.taxes.filter(({ rate }) => rate > 0);

	const html = `${mark === undefined ? "" : `<div class="mark">${escaped(mark)}</div>`}
<header>
	<div class="party"><div class="small">${say.recipient}</div>${line(recipient.name, "strong")}${recipient.lines.map((one) => line(one)).join("")}</div>
	<div class="party sender">${sender.logo === undefined ? "" : `<img alt="" src="${escaped(sender.logo)}">`}${line(sender.name, "strong accent")}${sender.address.map((one) => line(one)).join("")}${line(sender.email)}</div>
</header>
<dl>${facts.map(([name, value]) => `<div><dt>${escaped(name)}</dt><dd>${escaped(value || "—")}</dd></div>`).join("")}</dl>
${title === "" ? "" : `<h1>${escaped(title)}</h1>`}
${rich(given.introduction, "text")}
${bodyOf(given, usual, money, rich)}
<section class="totals">
	${phasesOf(given, money)}
	<div class="total"><span>${say.net}:</span><b>${money(sums.net)}</b></div>
	${shownTaxes.map(({ rate, tax }) => `<div class="total"><span>${say.tax} ${percent(sender, rate)}:</span><b>${money(tax)}</b></div>`).join("")}
	${shownTaxes.length === 0 && says(head.no_tax_reason) ? `<div class="total"><em>${escaped(head.no_tax_reason)}</em></div>` : ""}
	<div class="total grand"><span>${say.gross}:</span><b class="accent">${money(sums.gross)}</b></div>
</section>
${rich(given.notes, "text notes")}
<footer>${[
		sender.name,
		sender.address.join(", "),
		sender.phone,
		sender.vatId && `${say.vatId} ${sender.vatId}`,
		sender.taxNumber && `${say.taxNumber} ${sender.taxNumber}`,
		sender.register && `${say.register} ${sender.register}`,
		sender.bank,
		sender.iban && `IBAN ${sender.iban}`,
		sender.bic && `BIC ${sender.bic}`,
	]
		.filter(Boolean)
		.map((one) => `<span>${escaped(one)}</span>`)
		.join("")}</footer>`;
	return { html, css: CSS, name: given.file.replace(/[^\p{L}\p{N}._ -]+/gu, "-") };
}

const percent = ({ locale }: Sender, rate: number) => `${new Intl.NumberFormat(locale).format(rate / 100)} %`;

function placeholdersOf(
	{ placeholders, head, sender }: Paper,
	sums: ReturnType<typeof totalsOf>,
	money: (cents: number) => string,
): PlaceholderContext {
	const context = buildPlaceholderContext({
		sender: {
			company_name: sender.name,
			address_full: sender.address.join(", "),
			email: sender.email,
			phone: sender.phone,
			vat_id: sender.vatId,
		},
		totals: {
			subtotal: sums.net / 100,
			subtotal_formatted: money(sums.net),
			total: sums.gross / 100,
			total_formatted: money(sums.gross),
			taxAmount_formatted: money(sums.tax),
			currency: head.currency,
		},
		...placeholders,
	});
	// They land in the text's HTML.
	return Object.fromEntries(
		Object.entries(context).map(([group, values]) => [
			group,
			Object.fromEntries(Object.entries(values ?? {}).map(([name, value]) => [name, escaped(value)])),
		]),
	);
}

type Rich = (html: unknown, name: string) => string;

function bodyOf({ sender, head, blocks }: Paper, usual: Usual, money: (cents: number) => string, rich: Rich): string {
	const say = WORDS[sender.language];
	const number = new Intl.NumberFormat(sender.locale, { maximumFractionDigits: 3 });
	const taxCell = (text: string) => (usual.perItem ? `<td class="end">${text}</td>` : "");
	const parts: string[] = [];
	let rows: string[] = [];
	const close = () => {
		if (rows.length > 0)
			parts.push(
				`<table><thead><tr><th class="pos">${say.pos}</th><th>${say.what}</th><th class="amount">${say.amount}</th><th class="price end">${say.price}</th>${usual.perItem ? `<th class="tax end">${say.tax}</th>` : ""}<th class="price end">${say.total}</th></tr></thead><tbody>${rows.join("")}</tbody></table>`,
			);
		rows = [];
	};
	const unitOf = (unit: string, amount: number) => {
		const known = sender.units[unit] ?? (say.units as Record<string, readonly [string, string]>)[unit];
		return known === undefined ? unit : known[amount === 1_000 ? 1 : 0];
	};
	const row = (block: StoredRow) => {
		const what = `${says(block.title) ? `<div class="strong">${escaped(block.title)}</div>` : ""}${rich(block.content, "muted text")}`;
		const pos = `<td class="muted">${escaped(block.position ?? "")}</td>`;
		if (!counts(block)) return `<tr>${pos}<td colspan="${usual.perItem ? 5 : 4}">${what}</td></tr>`;
		const amount = Number(block.amount ?? 0);
		const price = Number(block.cost_per_item ?? 0);
		const fixed = block.unit === "fixed" && Math.abs(amount) === 1_000;
		return `<tr>${pos}<td>${what}</td><td>${fixed ? say.fixed : `${number.format(amount / 1_000)} ${block.unit === "fixed" ? "×" : escaped(unitOf(String(block.unit ?? ""), Math.abs(amount)))}`}</td><td class="end">${fixed ? "" : money(price)}</td>${taxCell(percent(sender, taxOf(block, usual)))}<td class="end">${money(lineNet({ quantity: amount, price, discount: 0 }))}</td></tr>`;
	};
	const item = (block: StoredRow): void => {
		if (block.line_item_subtype === "page_break") {
			close();
			parts.push('<div class="break"></div>');
			return;
		}
		rows.push(row(block));
		for (const below of blocks) if (below.parent_id === block.id) item(below);
	};
	let phase = 0;
	for (const block of blocks) {
		if (block.type === "line_item") {
			if (block.parent_id === null) item(block);
			continue;
		}
		close();
		const isPhase = block.type === "headline" && block.is_phase === 1;
		if (isPhase) phase += 1;
		const index = isPhase ? `${indexOf(head, phase)} ` : "";
		const tag = isPhase ? "h2" : block.type === "headline" ? "h3" : "h4";
		if (block.type !== "text" && says(block.title))
			parts.push(`<${tag}>${escaped(`${index}${block.title}`.trim())}</${tag}>`);
		parts.push(rich(block.content, "text"));
	}
	close();
	return parts.join("");
}

const indexOf = (head: StoredRow, phase: number): string =>
	head.phases_enabled === 1 && head.show_phase_index === 1
		? formatPhaseIndex(String(head.phase_index_pattern ?? "1."), phase)
		: "";

/** What each phase comes to. */
function phasesOf({ sender, head, blocks }: Paper, money: (cents: number) => string): string {
	if (head.phases_enabled !== 1 || head.show_phase_totals !== 1) return "";
	const say = WORDS[sender.language];
	const phases: { name: string; net: number }[] = [{ name: say.general, net: 0 }];
	for (const block of blocks) {
		if (block.type === "headline" && block.is_phase === 1) {
			const name = `${indexOf(head, phases.length)} ${block.title ?? ""}`.trim();
			phases.push({ name: name || say.phase, net: 0 });
		} else if (counts(block)) {
			phases.at(-1)!.net += lineNet({
				quantity: Number(block.amount ?? 0),
				price: Number(block.cost_per_item ?? 0),
				discount: 0,
			});
		}
	}
	if (phases.length === 1) return "";
	const shown = phases.filter(({ net }) => net !== 0);
	return `<h3>${say.phases}</h3>${shown.map(({ name, net }) => `<div class="phase"><span>${escaped(name)}</span><b>${money(net)}</b></div>`).join("")}`;
}

const CSS = `
@page{size:A4;margin:56pt 38pt 56pt 44pt;@bottom-right{content:counter(page) " / " counter(pages);font:8pt Helvetica,Arial,sans-serif;color:#666}}
body{font:10.5pt/1.4 Helvetica,Arial,"Liberation Sans",sans-serif;color:#000;-webkit-print-color-adjust:exact}
*{box-sizing:border-box}
.accent{color:#148ce6}.muted{color:#666}.strong{font-weight:600}.end{text-align:right}
.small{font-size:8.5pt;text-transform:uppercase;color:#666;margin-bottom:3pt}
header{display:flex;justify-content:space-between;gap:24pt;margin-bottom:18pt}
.party{width:48%}.party div{white-space:pre-line;overflow-wrap:anywhere}
.sender{text-align:right}.sender img{max-width:130pt;max-height:52pt;object-fit:contain;margin-bottom:8pt}
dl{display:flex;gap:12pt;margin:0 0 18pt;padding:12pt 0 8pt;border-bottom:.75pt solid #ccc}
dl div{flex:1;min-width:0}dt{font-size:8.5pt;font-weight:700;color:#148ce6}dd{margin:0;overflow-wrap:anywhere}
h1{font-size:21pt;line-height:1.2;color:#148ce6;margin:0 0 12pt}
h2{font-size:14pt;margin:18pt 0 6pt}h3{font-size:12pt;margin:14pt 0 5pt}h4{font-size:10.5pt;margin:10pt 0 4pt}
h1,h2,h3,h4{break-after:avoid;overflow-wrap:anywhere}
.text{margin-bottom:8pt;overflow-wrap:anywhere}.text p{margin:0 0 5pt}.text ul,.text ol{margin:0 0 5pt;padding-left:16pt}
.text>:last-child{margin-bottom:0}
table{width:100%;border-collapse:collapse;margin:6pt 0 10pt;table-layout:fixed}
th{font-weight:600;text-align:left;border-top:.75pt solid #ccc}th.end{text-align:right}
th,td{padding:7pt 4pt 7pt 0;border-bottom:.75pt solid #ccc;vertical-align:top;overflow-wrap:anywhere}
td .text{font-size:9.5pt;margin:2pt 0 0}tr{break-inside:avoid}
.pos{width:34pt}.amount{width:82pt}.price{width:76pt}.tax{width:44pt}
.break{break-after:page}
.totals{margin-top:18pt;padding-top:10pt;border-top:.75pt solid #ccc;break-inside:avoid}
.totals h3{margin-top:0}
.phase{display:flex;justify-content:space-between;padding:3pt 0}.phase b{font-weight:500}.phase+.total{margin-top:10pt}
.total{display:flex;justify-content:flex-end;gap:12pt;padding:3pt 0}.total span,.total em{color:#666}
.total b{min-width:96pt;text-align:right;font-weight:500}
.grand{border-top:.75pt solid #ccc;margin-top:6pt;padding-top:7pt}.grand span,.grand b{font-weight:700}.grand span{color:#000}
.notes{margin-top:20pt}
footer{margin-top:28pt;padding-top:9pt;border-top:.75pt solid #ccc;display:flex;flex-wrap:wrap;gap:2pt 14pt;font-size:8.5pt;color:#666;break-inside:avoid}
.mark{position:fixed;top:38%;left:0;right:0;text-align:center;transform:rotate(-30deg);font-size:80pt;font-weight:700;color:#000;opacity:.06}
`;
