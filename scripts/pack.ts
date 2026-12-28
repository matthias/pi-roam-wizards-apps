// The packages people install into their Pi, in `.data/packages`: one per app with nothing in it but that app,
// `apps` with all of them but Setup, and `setup`, which sets an organization up and installs them. No
// plugin is in both `apps` and `setup`, as Pi takes each only from one package. Each has the files its plugins import and
// the packages those need. The packages of one app also bring the tile on Pi's Home (`plugins/home`).
//   node scripts/pack.ts [names…]

import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { builtinModules } from "node:module";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { packageName } from "../plugins/setup/packages.ts";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
// biome-ignore lint/suspicious/noExplicitAny: package files, read where their fields are known
const json = (file: string): any => JSON.parse(readFileSync(file, "utf8"));
const root = json(join(ROOT, "package.json"));
/** Where the repository is on GitHub: `package.json` alone says so. */
const HERE = root.homepage.replace("#readme", "");

/** The package with every app but Setup. */
export const ALL = "apps";
/** The plugin that sets an organization up and installs `apps`. */
const START = "setup";
/** The plugin with the tile on Pi's Home. */
const HOME = "home";
export const PLUGINS = readdirSync(join(ROOT, "plugins"))
	.filter((name) => existsSync(join(ROOT, "plugins", name, "plugin.json")))
	.filter((name) => name !== HOME);
/** Every package. */
export const PACKAGES = [...PLUGINS, ALL];

/** The wizard figures are under a license of their own, `LICENSE-FIGURES`. */
const FIGURES = join(ROOT, "ui/wizard/wizard.tsx");
const FIGURES_CREDIT = ` Wizard figures © Thru The Heart Creative GmbH - Matthias Platzer, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), see [LICENSE-FIGURES](LICENSE-FIGURES).`;
/** So are the fonts to choose from: each license lies beside its font. */
const FONTS = join(ROOT, "plugins/themes/fonts/");
const FONTS_CREDIT =
	" Barlow, Departure Mono, Fira Mono, Geist Mono and Noto Sans Display: [SIL Open Font License 1.1](https://openfontlicense.org), see [their folder](plugins/themes/fonts).";

const PAGE_FONTS = join(ROOT, "ui/generated/fonts.ts");

/** What Pi gives a plugin itself (Pi Roam's docs/plugins.md, "Imports"). */
const HOST = /^(?:react|react-dom|marked|@earendil-works\/.+)$/;
const FACETS = ["plugin.ts", "contract.ts", "server.ts", "worker.ts", "web.tsx"];
const IMPORT = /(?:\bfrom|\bimport)\s*\(?\s*["']([@\w./-]+)(?:\?url)?["']/g;
const CSS_IMPORT = /@import\s+(?:url\()?["']([^"']+)["']/g;

/** The files `plugins` are built from, and the packages these import. */
function reached(plugins: readonly string[]) {
	const files = new Set<string>();
	const packages = new Set<string>();
	const visit = (file: string): void => {
		if (files.has(file)) return;
		if (!existsSync(file) || !statSync(file).isFile())
			throw new Error(`${relative(ROOT, file)} is imported, not there`);
		files.add(file);
		if (!/\.(?:[cm]?[jt]sx?|css)$/.test(file)) return;
		for (const [, name = ""] of readFileSync(file, "utf8").matchAll(file.endsWith(".css") ? CSS_IMPORT : IMPORT)) {
			if (name.startsWith(".")) visit(resolve(dirname(file), name));
			else if (!name.startsWith("node:") && !builtinModules.includes(name))
				packages.add(name.split("/", name.startsWith("@") ? 2 : 1).join("/"));
		}
	};
	for (const plugin of plugins)
		for (const facet of FACETS) {
			const file = join(ROOT, "plugins", plugin, facet);
			if (existsSync(file)) visit(file);
		}
	return { files, packages };
}

/** The versions of `packages`, and of those of ours they ask for as peers. */
function dependenciesOf(packages: Iterable<string>, of: string): Record<string, string> {
	const wanted = new Set<string>();
	const add = (name: string): void => {
		if (wanted.has(name) || HOST.test(name)) return;
		if (root.dependencies[name] === undefined) throw new Error(`${of}: ${name} is not in package.json`);
		wanted.add(name);
		const { peerDependencies = {} } = json(join(ROOT, "node_modules", name, "package.json"));
		for (const peer of Object.keys(peerDependencies)) if (root.dependencies[peer] !== undefined) add(peer);
	};
	for (const name of packages) add(name);
	return Object.fromEntries([...wanted].sort().map((name) => [name, root.dependencies[name]]));
}

/** Pi takes a plugin's name from one package only, so the tile has another in the package of each app. */
function nameHome(folder: string, app: string): void {
	for (const file of ["plugin.json", "plugin.ts"]) {
		const text = readFileSync(join(folder, file), "utf8");
		const named = text.replace('"home.wizards"', `"home.wizards.${app}"`);
		if (named === text) throw new Error(`plugins/${HOME}/${file} doesn't name "home.wizards"`);
		writeFileSync(join(folder, file), named);
	}
}

/** Writes the package `name` below `to`; its folder. */
export function pack(name: string, to = join(ROOT, ".data/packages")): string {
	const plugins = name === ALL ? PLUGINS.filter((one) => one !== START) : [name];
	// Themes have no page to lead to.
	if (name !== ALL && name !== "themes") plugins.push(HOME);
	const folder = join(to, name);
	rmSync(folder, { recursive: true, force: true });
	const { files, packages } = reached(plugins);
	for (const file of files) cpSync(file, join(folder, relative(ROOT, file)));
	for (const plugin of plugins)
		for (const beside of ["plugin.json", "README.md", "CHANGELOG.md", "skills", "fonts"]) {
			const from = join(ROOT, "plugins", plugin, beside);
			if (existsSync(from)) cpSync(from, join(folder, "plugins", plugin, beside), { recursive: true });
		}
	if (plugins.includes(HOME) && name !== START) nameHome(join(folder, "plugins", HOME), name);
	// The fonts of the pages lie in a file of code, their licenses beside it.
	if (files.has(PAGE_FONTS))
		for (const font of ["geist", "space-grotesk"])
			cpSync(join(ROOT, `ui/generated/${font}-LICENSE.txt`), join(folder, `ui/generated/${font}-LICENSE.txt`));
	const dependencies = dependenciesOf(packages, name);
	const figures = files.has(FIGURES);
	const fonts = [...files].some((file) => file.startsWith(FONTS));
	const licenses = [root.license, ...(figures ? ["CC-BY-4.0"] : []), ...(fonts ? ["OFL-1.1"] : [])];
	const external = root.chord.external.filter((one: string) => dependencies[one] !== undefined);
	const { description } = name === ALL ? root : json(join(ROOT, "plugins", name, "plugin.json"));
	const manifest = {
		name: packageName(name),
		version: root.version,
		description,
		keywords: root.keywords,
		license: licenses.length === 1 ? root.license : `(${licenses.join(" AND ")})`,
		homepage: name === ALL ? root.homepage : `${HERE}/tree/main/plugins/${name}#readme`,
		repository: name === ALL ? root.repository : { ...root.repository, directory: `plugins/${name}` },
		bugs: root.bugs,
		publishConfig: { access: "public" },
		type: "module",
		engines: root.engines,
		chord: { plugins: plugins.map((one) => `plugins/${one}`), ...(external.length === 0 ? {} : { external }) },
		peerDependencies: root.peerDependencies,
		dependencies,
	};
	mkdirSync(folder, { recursive: true });
	writeFileSync(join(folder, "package.json"), `${JSON.stringify(manifest, null, "\t")}\n`);
	cpSync(join(ROOT, "LICENSE"), join(folder, "LICENSE"));
	const readme = name === ALL ? join(ROOT, "scripts/apps.md") : join(ROOT, "plugins", name, "README.md");
	const credits = `${figures ? FIGURES_CREDIT : ""}${fonts ? FONTS_CREDIT : ""}`;
	const license = credits === "" ? "" : `\n## License\n\n[MIT](LICENSE).${credits}\n`;
	writeFileSync(join(folder, "README.md"), `${readFileSync(readme, "utf8")}${license}`);
	if (figures) cpSync(join(ROOT, "LICENSE-FIGURES"), join(folder, "LICENSE-FIGURES"));
	return folder;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
	const names = process.argv.slice(2);
	for (const name of names.length === 0 ? PACKAGES : names) {
		const folder = pack(name);
		const { dependencies } = json(join(folder, "package.json"));
		console.log(
			`${packageName(name)}  ${relative(process.cwd(), folder)}  ${Object.keys(dependencies).length} packages`,
		);
	}
}
