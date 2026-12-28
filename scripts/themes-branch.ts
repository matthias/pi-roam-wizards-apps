// Themes alone, as a folder that needs no npm: Pi runs npm for any source with a package.json, and Pi Roam's Mac app has
// none. The icons it takes from a package are built in, and it lies at the top, where Pi looks for a single plugin.
//   node scripts/themes-branch.ts <folder>   writes it there
//   node scripts/themes-branch.ts --push     puts it on the branch `themes`, from the commit that is checked out

import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const BRANCH = "themes";
const ICONS = "lucide-react";
const run = (command: string, args: readonly string[], env: Record<string, string> = {}): string =>
	execFileSync(command, args, { cwd: ROOT, encoding: "utf8", env: { ...process.env, ...env } }).trim();

const textsOf = (folder: string): string[] =>
	readdirSync(folder, { recursive: true, encoding: "utf8" })
		.filter((file) => /\.tsx?$/.test(file))
		.map((file) => join(folder, file));

/** Writes the plugin into the empty folder `to`, from the files of `from`. */
export function writeThemes(to: string, from = ROOT): void {
	cpSync(join(from, "plugins/themes"), to, { recursive: true });
	for (const file of [
		"platform/fonts.ts",
		"generated/fonts.ts",
		"generated/geist-LICENSE.txt",
		"generated/space-grotesk-LICENSE.txt",
	])
		cpSync(join(from, "ui", file), join(to, "ui", file));
	const icons = new Set<string>();
	for (const file of textsOf(to)) {
		const before = readFileSync(file, "utf8");
		const depth = file.slice(to.length + 1).split("/").length - 1;
		const here = depth === 0 ? "./" : "../".repeat(depth);
		const after = before
			.replace(/import \{([^}]+)\} from "lucide-react";/g, (_, names: string) => {
				for (const name of names.split(",")) if (name.trim() !== "") icons.add(name.trim());
				return `import {${names}} from "${here}icons.js";`;
			})
			.replaceAll(`"${"../".repeat(depth + 2)}ui/`, `"${here}ui/`);
		if (after !== before) writeFileSync(file, after);
		const left = /(?:from|import) "((?:\.\.\/){2,}[^"]*|lucide[^"]*)"/.exec(after);
		if (left && depth === 0) throw new Error(`${file} imports ${left[1]}, which isn't in the folder`);
	}
	const built = join(to, "icons.js");
	execFileSync(
		join(ROOT, "node_modules/.bin/esbuild"),
		["--bundle", "--format=esm", "--external:react", "--log-level=error", `--outfile=${built}`],
		{ cwd: ROOT, input: `export { ${[...icons].sort().join(", ")} } from "${ICONS}";` },
	);
	writeFileSync(
		built,
		`/*\nIcons from Lucide.\n\n${readFileSync(join(ROOT, "node_modules", ICONS, "LICENSE"), "utf8")}*/\n${readFileSync(built, "utf8")}`,
	);
	cpSync(join(from, "LICENSE"), join(to, "LICENSE"));
	if (existsSync(join(to, "package.json"))) throw new Error("With a package.json Pi would ask for npm");
}

/** One commit a version on top of those before, so a Pi that follows the branch finds what is new. */
function push(): void {
	const work = mkdtempSync(join(tmpdir(), "themes-"));
	try {
		const [files, plugin] = [join(work, "files"), join(work, "plugin")];
		run("git", ["worktree", "add", "--quiet", "--detach", files, "HEAD"]);
		writeThemes(plugin, files);
		run("git", ["worktree", "remove", "--force", files]);
		const index = { GIT_INDEX_FILE: join(work, "index"), GIT_WORK_TREE: plugin };
		run("git", ["add", "--all", "--force", "."], index);
		const tree = run("git", ["write-tree"], index);
		const { version } = JSON.parse(readFileSync(join(plugin, "plugin.json"), "utf8"));
		const isThere = run("git", ["ls-remote", "origin", `refs/heads/${BRANCH}`]) !== "";
		if (isThere) run("git", ["fetch", "--quiet", "origin", `refs/heads/${BRANCH}`]);
		const parent = isThere ? ["-p", run("git", ["rev-parse", "FETCH_HEAD"])] : [];
		const commit = run("git", ["commit-tree", tree, ...parent, "-m", `Themes ${version}`]);
		run("git", ["push", "--quiet", "origin", `${commit}:refs/heads/${BRANCH}`]);
		console.log(`Themes ${version} is on the branch ${BRANCH}.`);
	} finally {
		rmSync(work, { recursive: true, force: true });
		run("git", ["worktree", "prune"]);
	}
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
	const [to] = process.argv.slice(2);
	if (to === undefined) throw new Error("Where to? A folder, or --push");
	if (to === "--push") push();
	else if (existsSync(resolve(to))) throw new Error(`${to} is there already`);
	else writeThemes(resolve(to));
}
