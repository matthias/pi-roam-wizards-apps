// What the packages are called on npm.

/** Where the plugin's own name says too little. */
const NAMED: Readonly<Record<string, string>> = {
	setup: "wizards-apps-setup",
	runner: "wizards",
	studio: "wizards-studio",
};

/**
 * The package with the plugin `name`, or with all apps (`apps`). None is on npm yet: people install the repository.
 * Until the name there is chosen the scope is one that is ours, as `@wizards` belongs to somebody else.
 */
export const packageName = (name: string) => `@engenty/pi-roam-${NAMED[name] ?? name}`;
