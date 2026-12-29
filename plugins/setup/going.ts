// What the start page was asked for. Installing a plugin loads Pi's page anew, which ends what the page was doing: it then
// goes on from here. Kept in the tab, for as long as that may take.

export type Going = {
	readonly name: string;
	readonly apps: readonly string[];
	readonly wizards: boolean;
	readonly themes: boolean;
};

const KEY = "wizards.setup.going";
const MINUTES = 10;

export function keepGoing(going: Going): void {
	try {
		sessionStorage.setItem(KEY, JSON.stringify({ going, until: Date.now() + MINUTES * 60_000 }));
	} catch {
		// A tab that keeps nothing: the person presses the button again.
	}
}

export function goesOn(): Going | undefined {
	try {
		const { going, until } = JSON.parse(sessionStorage.getItem(KEY) ?? "{}");
		return typeof until === "number" && until > Date.now() ? going : undefined;
	} catch {
		return undefined;
	}
}

export function stopGoing(): void {
	try {
		sessionStorage.removeItem(KEY);
	} catch {
		// Nothing was kept.
	}
}
