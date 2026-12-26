// What an app is made of: its records, their fields, its actions, what is suggested for them. Every part of an app
// (its tables, its agents' tools, its page) is made from one such description. Imports nothing of Pi Roam, so any host
// loads it.

/** A text people read, in the languages wizards speak. */
export type Words = { readonly en: string; readonly de: string };

/** A field's value as it is stored: decimals as whole numbers of their smallest step, a yes as 1. */
export type Stored = string | number | null;

/** A field's value as agents and pages give and get it: decimals as numbers, a yes as `true`. */
export type Plain = string | number | boolean | null;

export type StoredRow = { readonly id: string; readonly [field: string]: Stored };
export type PlainRow = { readonly id: string; readonly [field: string]: Plain };

type FieldBase = {
	readonly label: Words;
	readonly required?: true;
	/** Only the app's own code sets it (a number, a status, a total). */
	readonly by?: "app";
	/** Counted by the entity's `settle` from other fields: never compared nor brought back by an undo. */
	readonly derived?: true;
	/** Kept from agents and pages. */
	readonly hidden?: true;
	/** Says nothing to whoever has the record alone, without the app: not shown there. */
	readonly internal?: true;
	/** A word more for the agents. */
	readonly about?: string;
	readonly start?: Stored;
};

export type Field = FieldBase &
	(
		| { readonly type: "text"; readonly long?: true; readonly max?: number }
		| { readonly type: "decimal"; readonly decimals: number; readonly unit?: "money" | "percent" }
		| { readonly type: "date" }
		| { readonly type: "choice"; readonly options: Readonly<Record<string, Words>> }
		| {
				readonly type: "ref";
				readonly to: EntityName;
				/** Shown empty once the record it names is deleted; without it, a record of the same app can't be. */
				readonly releases?: true;
				/** Names a person: a contact, or whoever signs in to this Pi, by their id there. */
				readonly people?: true;
		  }
		| { readonly type: "bool" }
		/** A file kept beside the records, named by its id: `<field>_title` says what it is. */
		| { readonly type: "file" }
	);

/** `<app>.<entity>`. */
export type EntityName = `${string}.${string}`;

/** Who wrote: a person, or the agents of a session. */
export type Who = { readonly kind: "person" | "agent" | "server"; readonly id: string; readonly name: string };

/** Something that happened with records, told by whoever did or saw it: an e-mail, a call, what an agent did. */
export type Entry = {
	readonly id: string;
	/** When it happened, as an ISO time. */
	readonly at: string;
	/** The ids of the records it is about. */
	readonly about: readonly string[];
	readonly kind: string;
	/** Whether it came in or went out. */
	readonly direction: "in" | "out" | null;
	readonly title: string;
	readonly summary: string | null;
	/** Where the original is. */
	readonly link: string | null;
	/** Who keeps the original. */
	readonly source: string | null;
	/** Still going on, or waiting for something. */
	readonly open: boolean;
	readonly who: Who;
	/** Deleted: only its id is left, so that its source doesn't bring it back. */
	readonly gone?: true;
};

/**
 * What happened with an app's records, kept beside them: it may be many times as much as they are, so it is never held
 * in memory, and it has no undo.
 */
export interface Log {
	/** The same id for the same key, always. */
	idOf(key: string): string;
	get(id: string): Promise<Entry | undefined>;
	/** Keeps an entry, in place of the one with its id. */
	put(entry: Entry): void;
	/** The last entries about any of these records, the newest first; `before`: those after the entry it names in it. */
	of(records: readonly string[], limit: number, before?: Pick<Entry, "at" | "id">): Promise<readonly Entry[]>;
}

/**
 * An app's records while one change is made, for the app's own code. Records of another app in the same place are read
 * by their full name; where that app isn't there, there are none.
 */
export interface Tx {
	readonly who: Who;
	/** Now, as an ISO time. */
	readonly at: string;
	/** Today, as `YYYY-MM-DD`. */
	readonly today: string;
	/** Whether the app `name` is in the same place. */
	has(name: string): Promise<boolean>;
	get(entity: EntityName, id: string): Promise<StoredRow | undefined>;
	/** A single record (`Entity.single`), made if there is none yet. */
	only(entity: EntityName): Promise<StoredRow>;
	/** The records whose fields equal `where`, in the entity's order. */
	all(entity: EntityName, where?: Readonly<Record<string, Stored>>): Promise<readonly StoredRow[]>;
	insert(entity: EntityName, values: Readonly<Record<string, Stored>>, id?: string): Promise<string>;
	update(entity: EntityName, id: string, values: Readonly<Record<string, Stored>>): Promise<void>;
	remove(entity: EntityName, id: string): Promise<void>;
	/** When a record was last changed, as an ISO time. */
	changed(entity: EntityName, id: string): Promise<string | undefined>;
	/** A kept file's name, type and size. */
	file(id: string): Promise<FileInfo | undefined>;
	/** The next number of counter `name`, from 1, without gaps: it goes back with a change that fails. */
	next(name: string): Promise<number>;
	readonly log: Log;
}

/** A kept file, without its bytes. */
export type FileInfo = { readonly id: string; readonly name: string; readonly mime: string; readonly size: number };

/** Refuses a write, in words for the agent and the person. */
export class Refused extends Error {
	override readonly name = "Refused";
}

/** A document's look: its HTML, and the CSS it is drawn and printed with. */
export type Drawn = { readonly html: string; readonly css: string; readonly name: string };

export type Entity = {
	readonly label: Words;
	readonly plural: Words;
	/** Kept from whoever has the record it is a part of alone, without the app. */
	readonly internal?: true;
	readonly about?: string;
	/** The text field a record is called by. */
	readonly title: string;
	readonly fields: Readonly<Record<string, Field>>;
	/** The fields a list shows, the title first. */
	readonly columns: readonly string[];
	readonly sort: { readonly field: string; readonly down?: true };
	/** Belongs to a record of `entity`, named by the ref field `field`; goes with it. */
	readonly parent?: { readonly entity: EntityName; readonly field: string };
	/** There is exactly one record of it. */
	readonly single?: true;
	/**
	 * Where the app keeps which record became which: the records of `entity` name the one that is gone in `was`, and the
	 * one that took its place in `now`. Whoever still names the first is given the second.
	 */
	readonly became?: { readonly entity: string; readonly was: string; readonly now: string };
	/** The skill by which the model suggests what to hand over to an agent for a record. */
	readonly suggests?: string;
	/** Fills what a new record starts with, for fields `values` leaves out. */
	start?(tx: Tx, values: Readonly<Record<string, Stored>>): Promise<Readonly<Record<string, Stored>>>;
	/** Counts the derived fields again, once per transaction and record, after it or a part of it changed. */
	settle?(tx: Tx, id: string): Promise<void>;
	/** Refuses to let the record be deleted. */
	goes?(tx: Tx, row: StoredRow): Promise<void>;
	/** The field with the place its own thing lies in (`single.ts`), set by the app; empty: the app's own place. */
	readonly liesIn?: string;
	/** Fields of the record that are set elsewhere, and where, in words for the agent and the person. */
	elsewhere?(row: StoredRow): { readonly fields: readonly string[]; readonly says: string } | undefined;
	/** Why nobody may change the record or its parts any more. */
	locked?(row: StoredRow): string | undefined;
	/** The record as a document. */
	document?(tx: Tx, row: StoredRow): Promise<Drawn>;
};

/** What an action answers: the record to show, and a word for the agent. */
export type Done = { readonly entity: EntityName; readonly id: string; readonly note?: string };

export type Action = {
	readonly label: Words;
	/** What it does, for the agents. */
	readonly about: string;
	/** The entity of the record it acts on; none: it acts on no record. */
	readonly on?: string;
	readonly input?: Readonly<Record<string, Field>>;
	/** Waits for a person's yes: it leaves the organization or can't be taken back. */
	readonly approval?: true;
	/** Whether an undo may take it back. */
	readonly undo: boolean;
	/** Another app the caller must be able to read too. */
	readonly reads?: string;
	run(
		tx: Tx,
		at: {
			readonly id: string;
			readonly input: Readonly<Record<string, Stored>>;
			/** What the server fetched for it first (`Fetches`). */
			readonly fetched: unknown;
		},
	): Promise<Done>;
};

/** What actions need from outside, by their names: fetched on the server before the records are held for the write. */
export type Fetches = Readonly<
	Record<string, (input: Readonly<Record<string, Stored>>, at: FetchAt) => Promise<unknown>>
>;

/** What a fetch may use beside the action's input. */
export type FetchAt = {
	/** The record the action is on. */
	readonly id: string | undefined;
	/** The records as they are now, to read. */
	readonly records: Tx;
	/** A kept file with its bytes. */
	file(id: string): Promise<(FileInfo & { readonly bytes: Uint8Array }) | undefined>;
	/** Keeps a file for a record to name. */
	keep(file: { readonly name: string; readonly mime: string; readonly bytes: Uint8Array }): Promise<string>;
	/** Folders on the machines of the place. */
	readonly folders: Folders;
};

export type Folders = {
	/** A folder the caller reaches; refused when they don't. */
	reached(machine: string, path: string): Promise<Folder>;
	/** A folder a record names since someone who reached it chose it. */
	chosen(machine: string, path: string): Promise<Folder>;
};

/** A file in a folder: `path` from the folder on, parted by `/`; `state` is another one once it changed. */
export type FolderFile = { readonly path: string; readonly size: number; readonly state: string };

export type Folder = {
	/** Its full path, resolved. */
	readonly path: string;
	/** The first `most` files in it and in its folders, `more` counting the others; hidden ones and links are left out. */
	files(most: number): Promise<{ readonly files: readonly FolderFile[]; readonly more: number }>;
	read(file: FolderFile): Promise<Uint8Array>;
};

/** An answer the app works out itself, where finding records is not enough. Changes nothing. */
export type Look = {
	/** What it answers, for the agents. */
	readonly about: string;
	readonly input: Readonly<Record<string, Field>>;
	run(tx: Tx, input: Readonly<Record<string, Stored>>): Promise<Told>;
};

/** What a look answers: plain data. */
export type Told = string | number | boolean | null | readonly Told[] | { readonly [key: string]: Told };

export type App = {
	/** `contacts`: the plugin is `wizards.contacts`. */
	readonly name: string;
	readonly label: Words;
	/** What it is for, on its page before it is in any place. */
	readonly intro: Words;
	/** What it holds, for the agents. */
	readonly about: string;
	/** Other apps whose records it shows, where they are in the same place and the person may read them. */
	readonly uses?: readonly string[];
	/** The entities by name, the one its page opens with first. */
	readonly entities: Readonly<Record<string, Entity>>;
	readonly actions?: Readonly<Record<string, Action>>;
	readonly looks?: Readonly<Record<string, Look>>;
	/** The entity whose records people name in the chat with `@`. */
	readonly mention?: string;
	/** What the button on its first page adds, as Cmd+K offers it: "New contact". */
	readonly adds?: Words;
	/** How the agents do larger work with it: what each is for, its steps in the plugin's `skills/<name>/SKILL.md`. */
	readonly skills?: Readonly<Record<string, string>>;
};

export const words = (en: string, de: string): Words => ({ en, de });

/** Splits `contacts.contact` into the app's name and the entity's. */
export function namesOf(name: EntityName): { readonly app: string; readonly entity: string } {
	const dot = name.indexOf(".");
	return { app: name.slice(0, dot), entity: name.slice(dot + 1) };
}

/** `value` of `field` as agents and pages get it. */
export function plainOf(field: Field, value: Stored): Plain {
	if (value === null) return null;
	if (field.type === "decimal") return Number(value) / 10 ** field.decimals;
	if (field.type === "bool") return value === 1;
	return value;
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** `value` as `field` stores it; `Refused` when it doesn't fit, saying what does. */
export function storedOf(name: string, field: Field, value: Plain): Stored {
	if (value === null || value === "") {
		if (field.required) throw new Refused(`"${name}" can't be empty.`);
		return null;
	}
	switch (field.type) {
		case "text": {
			const text = String(value).trim();
			const max = field.max ?? (field.long ? 20_000 : 500);
			if (text.length > max) throw new Refused(`"${name}" takes at most ${max} characters.`);
			if (!field.long && text.includes("\n")) throw new Refused(`"${name}" is one line.`);
			return text;
		}
		case "decimal":
			return decimalOf(name, field.decimals, value);
		case "date": {
			const text = String(value);
			const at = new Date(`${text}T00:00:00Z`);
			if (!DATE.test(text) || Number.isNaN(at.getTime()) || at.toISOString().slice(0, 10) !== text)
				throw new Refused(`"${name}" is a date like 2027-01-31.`);
			return text;
		}
		case "choice":
			if (typeof value !== "string" || !Object.hasOwn(field.options, value))
				throw new Refused(`"${name}" is one of: ${Object.keys(field.options).join(", ")}.`);
			return value;
		case "ref":
		case "file":
			return String(value);
		case "bool":
			if (typeof value !== "boolean") throw new Refused(`"${name}" is true or false.`);
			return value ? 1 : 0;
	}
}

/** A decimal as a whole number of its smallest step; refused, never rounded, with more places than it has. */
function decimalOf(name: string, decimals: number, value: Plain): number {
	const text = typeof value === "number" ? plainNumber(value) : String(value).trim();
	const match = /^(-?)(\d+)(?:\.(\d+))?$/.exec(text);
	if (match === null) throw new Refused(`"${name}" is a number like 1234.5, without a currency or separators.`);
	const [, sign, whole, given = ""] = match;
	const places = given.replace(/0+$/, "");
	if (places.length > decimals) throw new Refused(`"${name}" has at most ${decimals} decimal places.`);
	const scaled = Number(`${whole}${places.padEnd(decimals, "0")}`);
	if (!Number.isSafeInteger(scaled)) throw new Refused(`"${name}" is too large.`);
	return sign === "-" && scaled !== 0 ? -scaled : scaled;
}

/** A number without an exponent, its floating error past 9 places dropped (0.1 + 0.2 is 0.3). */
function plainNumber(value: number): string {
	return Number.isFinite(value) ? value.toFixed(9) : "not a number";
}

/** Text as the search compares it: lower case, without accents. */
export function folded(text: string): string {
	return text.normalize("NFD").replace(/\p{M}/gu, "").replaceAll("ß", "ss").toLowerCase();
}
