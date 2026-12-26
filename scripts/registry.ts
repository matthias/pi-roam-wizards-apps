// An npm registry on this machine with the packages of `pack.ts` as they would be published; every other package comes
// from npm. A Pi started with `npm_config_registry` set to its address installs them as anyone would.
// `WIZARDS_PACKAGES`: a folder with package folders from elsewhere to serve too, such as the runner and the studio.
//   node scripts/registry.ts [port]

import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, readdirSync, readFileSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { PACKAGES, pack } from "./pack.ts";

const NPM = "https://registry.npmjs.org";
const TARBALLS = fileURLToPath(new URL("../.data/tarballs", import.meta.url));

/** Packs and serves everything; its address. */
export async function registry(port = 0) {
	mkdirSync(TARBALLS, { recursive: true });
	const ours = new Map<string, { filename: string; bytes: Buffer; manifest: { name: string; version: string } }>();
	const others = process.env.WIZARDS_PACKAGES;
	const folders = PACKAGES.map((name) => pack(name));
	if (others !== undefined) folders.push(...readdirSync(others).map((name) => join(others, name)));
	for (const folder of folders) {
		const [{ filename }] = JSON.parse(
			execFileSync("npm", ["pack", "--json", "--ignore-scripts", "--pack-destination", TARBALLS], {
				cwd: folder,
				encoding: "utf8",
			}),
		);
		const bytes = readFileSync(join(TARBALLS, filename));
		const manifest = JSON.parse(readFileSync(join(folder, "package.json"), "utf8"));
		ours.set(manifest.name, { filename, bytes, manifest });
	}
	const server = createServer((request, response) => {
		const path = decodeURIComponent(new URL(request.url!, "http://here").pathname.slice(1));
		const file = [...ours.values()].find(({ filename }) => path === `-/${filename}`);
		if (file !== undefined) return response.end(file.bytes);
		const one = ours.get(path);
		if (one === undefined) return response.writeHead(307, { location: NPM + request.url }).end();
		const { manifest, bytes, filename } = one;
		const { version } = manifest;
		const dist = {
			tarball: `${address}/-/${filename}`,
			integrity: `sha512-${createHash("sha512").update(bytes).digest("base64")}`,
			shasum: createHash("sha1").update(bytes).digest("hex"),
		};
		response.setHeader("content-type", "application/json");
		response.end(
			JSON.stringify({
				name: path,
				"dist-tags": { latest: version },
				versions: { [version]: { ...manifest, dist } },
				time: { [version]: "2026-01-01T00:00:00.000Z" },
			}),
		);
	});
	await new Promise<void>((done) => server.listen(port, "127.0.0.1", done));
	const address = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
	return { address, close: () => new Promise((done) => server.close(done)) };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
	const { address } = await registry(Number(process.argv[2] ?? 4873));
	console.log(`npm_config_registry=${address}`);
}
