// Address book cards (.vcf) as a table: a line with the columns' names, then one per card.

const COLUMNS = [
	"Firma",
	"Titel",
	"Vorname",
	"Nachname",
	"E-Mail",
	"E-Mail 2",
	"Telefon",
	"Mobil",
	"Straße",
	"PLZ",
	"Ort",
	"Land",
	"Website",
	"Position",
	"Notiz",
] as const;

const plain = (text: string) =>
	text
		.replace(/\\n/gi, "\n")
		.replace(/\\([,;\\])/g, "$1")
		.trim();
/** The parts of a value between `;` that are not escaped. */
const partsOf = (value: string) => value.split(/(?<!\\);/).map(plain);

export function cardsOf(text: string): string[][] {
	// A line that goes on begins with a space.
	const lines = text
		.replace(/\r\n?/g, "\n")
		.replace(/=\n(?=\S)/g, "")
		.replace(/\n[ \t]/g, "")
		.split("\n");
	const rows: string[][] = [];
	let card: Map<string, string> | undefined;
	for (const line of lines) {
		const [, name = "", options = "", given = ""] = /^(?:[\w-]+\.)?([\w-]+)((?:;[^:]*)?):(.*)$/.exec(line) ?? [];
		const mobile = /^tel$/i.test(name) && /cell|mobile/i.test(options);
		const key = mobile ? "CELL" : name.toUpperCase();
		if (key === "BEGIN") card = new Map();
		else if (key === "END" && card !== undefined) {
			rows.push(rowOf(card));
			card = undefined;
		}
		// The first of several is the one people use.
		else if (card !== undefined && key !== "" && (!card.has(key) || (key === "EMAIL" && !card.has("EMAIL 2"))))
			card.set(card.has(key) ? "EMAIL 2" : key, /quoted-printable/i.test(options) ? unquoted(given) : given);
	}
	return rows.length === 0 ? [] : [[...COLUMNS], ...rows];
}

function rowOf(card: ReadonlyMap<string, string>): string[] {
	const parts = (key: string) => partsOf(card.get(key) ?? "");
	const [last = "", first = "", , title = ""] = parts("N");
	const [company = ""] = parts("ORG");
	const [, , street = "", city = "", , zip = "", country = ""] = parts("ADR");
	const words = plain(card.get("FN") ?? "").split(" ");
	const named = first !== "" || last !== "" || company !== "";
	return [
		company,
		title,
		named ? first : words.slice(0, -1).join(" "),
		named ? last : (words.at(-1) ?? ""),
		plain(card.get("EMAIL") ?? "").replace(/^mailto:/i, ""),
		plain(card.get("EMAIL 2") ?? "").replace(/^mailto:/i, ""),
		plain(card.get("TEL") ?? "").replace(/^tel:/i, ""),
		plain(card.get("CELL") ?? "").replace(/^tel:/i, ""),
		street,
		zip,
		city,
		country,
		plain(card.get("URL") ?? ""),
		plain(card.get("TITLE") ?? ""),
		plain(card.get("NOTE") ?? ""),
	];
}

function unquoted(text: string): string {
	const bytes = text.replace(/=([0-9a-f]{2})/gi, (_all, code: string) =>
		String.fromCharCode(Number.parseInt(code, 16)),
	);
	return new TextDecoder().decode(Uint8Array.from(bytes, (letter) => letter.charCodeAt(0)));
}
