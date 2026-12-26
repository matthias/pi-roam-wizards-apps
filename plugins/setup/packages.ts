// What the packages are called on npm.

/** Where the plugin's own name says too little. */
const NAMED: Readonly<Record<string, string>> = {
	setup: "wizards-apps-setup",
	runner: "wizards",
	studio: "wizards-studio",
};

/**
 * The package with the plugin `name`, or with all apps (`apps`). None is on npm yet: people install the repository.
 * Until the name there is chosen the scope is one nobody can register, so that nothing of a stranger gets installed.
 */
export const packageName = (name: string) => `@wizards.local/pi-roam-${NAMED[name] ?? name}`;
