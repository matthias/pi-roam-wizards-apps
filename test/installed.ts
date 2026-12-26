// The repository as a Pi installs it: its files and its production packages alone, in `.data/installed`. Pi Roam refuses
// its own contracts when it lies in the `node_modules` of the repository it loads, as it does here for development.

import { execFileSync } from "node:child_process";
import { constants, cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { pack } from "../scripts/pack.ts";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const TO = `${ROOT}.data/installed`;

function read(file: string): string {
	try {
		return readFileSync(file, "utf8");
	} catch {
		return "";
	}
}

/** Brings `.data/installed` up to date; its folder. With `only`, the package of that one app beside it, as people get it. */
export function installed(only?: string): string {
	const all = brought();
	return only === undefined ? all : packed(only, all);
}

/** A package of `scripts/pack.ts` with the npm packages it asks for and no others, taken from `all`. */
function packed(name: string, all: string): string {
	const folder = pack(name, `${ROOT}.data/alone`);
	const { dependencies } = JSON.parse(read(`${folder}/package.json`));
	const wanted = new Set<string>();
	/** `from`: the folder of the package that asks; npm puts what it needs beside it or further up. */
	const add = (name: string, from: string) => {
		for (let at = from; at.startsWith(all); at = dirname(at)) {
			const there = `${at}/node_modules/${name}`;
			const manifest = read(`${there}/package.json`);
			if (manifest === "") continue;
			if (wanted.has(there)) return;
			wanted.add(there);
			const { dependencies, optionalDependencies, peerDependencies } = JSON.parse(manifest);
			for (const next of Object.keys({ ...dependencies, ...optionalDependencies, ...peerDependencies }))
				add(next, there);
			return;
		}
	};
	for (const name of Object.keys(dependencies)) add(name, all);
	// Copied, not linked: a Pi takes a package's modules from its own folder only.
	for (const there of wanted)
		cpSync(there, `${folder}${there.slice(all.length)}`, {
			recursive: true,
			verbatimSymlinks: true,
			mode: constants.COPYFILE_FICLONE,
		});
	return folder;
}

function brought(): string {
	mkdirSync(TO, { recursive: true });
	for (const name of ["plugins", "kit", "logic", "ui"]) {
		rmSync(`${TO}/${name}`, { recursive: true, force: true });
		cpSync(`${ROOT}${name}`, `${TO}/${name}`, { recursive: true });
	}
	const files = ["package.json", "package-lock.json"];
	if (
		files.some((name) => read(ROOT + name) !== read(`${TO}/${name}`)) ||
		read(`${TO}/node_modules/.package-lock.json`) === ""
	) {
		for (const name of files) writeFileSync(`${TO}/${name}`, read(ROOT + name));
		execFileSync("npm", ["ci", "--omit=dev", "--omit=peer", "--ignore-scripts", "--no-audit", "--no-fund"], {
			cwd: TO,
			stdio: "pipe",
		});
	}
	return TO;
}
