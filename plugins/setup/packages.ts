// What the packages are called on npm.

/** Where the plugin's own name says too little. */
const NAMED: Readonly<Record<string, string>> = {
	setup: "wizards-apps-setup",
	runner: "wizards",
	studio: "wizards-studio",
};

/** The package with the plugin `name`, or with all apps (`apps`). */
export const packageName = (name: string) => `@getwizards/pi-roam-${NAMED[name] ?? name}`;
