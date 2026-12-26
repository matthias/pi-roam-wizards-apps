// Each plugin in a repository of its own, as Pi takes a repository only once: `pi-roam-contacts` beside this one, with
// nothing in it but that plugin (`pack.ts`). Setup has none, it needs the others. Nobody works in these repositories:
// each release is one commit there, made from here. People who want all plugins install the branch `release` of this one.
//   node scripts/single.ts          writes them to `.data/single`, for a look
//   node scripts/single.ts push     and pushes them, with the release's tag, and moves `release` to it

import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { PLUGINS, pack } from "./pack.ts";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const { version, homepage } = JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8"));
const OWNER = homepage.slice(0, homepage.lastIndexOf("/"));
const PACKED = join(ROOT, ".data/packages");
const SINGLE = join(ROOT, ".data/single");
const push = process.argv[2] === "push";

const git = (folder: string, ...args: string[]) => execFileSync("git", args, { cwd: folder, encoding: "utf8" }).trim();

// What people get is what is tagged here, and nothing that only this computer has.
if (push && (git(ROOT, "status", "--porcelain") !== "" || git(ROOT, "tag", "--points-at", "HEAD") !== `v${version}`)) {
	console.error(`Check out v${version} first, without changes.`);
	process.exit(1);
}

mkdirSync(SINGLE, { recursive: true });
for (const name of PLUGINS.filter((one) => one !== "setup")) {
	const repository = `pi-roam-${name}`;
	const folder = join(SINGLE, repository);
	rmSync(folder, { recursive: true, force: true });
	if (push) git(SINGLE, "clone", "--quiet", `${OWNER}/${repository}.git`, repository);
	else mkdirSync(folder);
	for (const entry of readdirSync(folder))
		if (entry !== ".git") rmSync(join(folder, entry), { recursive: true, force: true });
	cpSync(pack(name, PACKED), folder, { recursive: true });
	const file = join(folder, "package.json");
	const { publishConfig: _, ...manifest } = JSON.parse(readFileSync(file, "utf8"));
	writeFileSync(file, `${JSON.stringify({ ...manifest, name: repository, private: true }, null, "\t")}\n`);
	const changes = join(ROOT, "plugins", name, "CHANGELOG.md");
	if (existsSync(changes)) cpSync(changes, join(folder, "CHANGELOG.md"));
	if (!push) continue;
	git(folder, "add", "--all");
	if (git(folder, "status", "--porcelain") === "") {
		console.log(`${repository}  nothing new`);
		continue;
	}
	git(folder, "commit", "--quiet", "--message", `v${version}`);
	git(folder, "tag", `v${version}`);
	git(folder, "push", "--quiet", "origin", "HEAD:refs/heads/main", `v${version}`);
	console.log(`${repository}  v${version}`);
}
if (push) {
	git(ROOT, "push", "--quiet", "origin", "HEAD:refs/heads/release");
	console.log(`release  v${version}`);
}
