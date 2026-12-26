// Writes `/data` as one encrypted archive (`copy.mjs <archive>`, the key in hex on stdin), and unpacks one
// (`copy.mjs <archive> <folder>`). It runs as the Pi's own user: SQLite may make files beside a database it reads.
//
// The archive is a gzipped tar under AES-256-GCM: 12 bytes nonce, the data, 16 bytes tag. The Pi keeps running: each
// database is copied by SQLite itself, whole as of one moment.

import { spawn } from "node:child_process";
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { createReadStream, createWriteStream } from "node:fs";
import { mkdir, open, readdir, rm, stat, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { backup, DatabaseSync } from "node:sqlite";
import { text } from "node:stream/consumers";
import { pipeline } from "node:stream/promises";

const DATA = "/data";
/** What a Pi makes again, or what only concerns this container. */
const LEFT_OUT = new Set([".copy", ".restore", "lost+found", "pi/cache", "pi/logs", "pi/ssh/masters"]);
const NONCE = 12;
const TAG = 16;

async function isDatabase(file) {
	const handle = await open(file);
	try {
		const { buffer, bytesRead } = await handle.read(Buffer.alloc(16), 0, 16, 0);
		return bytesRead === 16 && buffer.toString("latin1") === "SQLite format 3\0";
	} finally {
		await handle.close();
	}
}

/** Every path under `/data` to copy, databases apart. */
async function walk(folder, found) {
	for (const entry of await readdir(join(DATA, folder), { withFileTypes: true })) {
		const path = folder === "" ? entry.name : `${folder}/${entry.name}`;
		if (LEFT_OUT.has(path)) continue;
		if (entry.isDirectory()) {
			found.others.push(path);
			await walk(path, found);
		} else if (entry.isSymbolicLink()) found.others.push(path);
		else if (entry.isFile() && !/-(wal|shm|journal)$/.test(path)) {
			// Gone since the folder was read: nothing to copy.
			const database = await isDatabase(join(DATA, path)).catch(() => undefined);
			if (database !== undefined) found[database ? "databases" : "others"].push(path);
		}
	}
}

const ended = (child) =>
	new Promise((resolve, reject) => {
		child.on("error", reject);
		child.on("close", resolve);
	});

async function write(archive, key) {
	const work = dirname(archive);
	const found = { databases: [], others: [] };
	await walk("", found);
	const databases = join(work, "databases");
	await rm(databases, { recursive: true, force: true });
	for (const path of found.databases) {
		const to = join(databases, path);
		await mkdir(dirname(to), { recursive: true });
		const database = new DatabaseSync(join(DATA, path), { readOnly: true });
		try {
			await backup(database, to);
		} finally {
			database.close();
		}
	}
	await writeFile(join(work, "others"), found.others.join("\0"));
	await writeFile(join(work, "names"), found.databases.join("\0"));
	const nonce = randomBytes(NONCE);
	const cipher = createCipheriv("aes-256-gcm", key, nonce);
	const tar = spawn(
		"tar",
		[
			...["--create", "--gzip", "--null", "--no-recursion", "--ignore-failed-read"],
			...["-C", DATA, "-T", join(work, "others"), "-C", databases, "-T", join(work, "names")],
		],
		{ stdio: ["ignore", "pipe", "inherit"] },
	);
	const code = ended(tar);
	const out = createWriteStream(archive, { mode: 0o600 });
	out.write(nonce);
	await pipeline(tar.stdout, cipher, out, { end: false });
	await new Promise((resolve, reject) => out.end(cipher.getAuthTag(), (error) => (error ? reject(error) : resolve())));
	// 1: a file changed while it was read, as files of a running Pi do.
	if ((await code) > 1) throw new Error(`tar ended with ${await code}`);
	await rm(databases, { recursive: true, force: true });
}

async function unpack(archive, folder, key) {
	const { size } = await stat(archive);
	const handle = await open(archive);
	const nonce = Buffer.alloc(NONCE);
	const tag = Buffer.alloc(TAG);
	await handle.read(nonce, 0, NONCE, 0);
	await handle.read(tag, 0, TAG, size - TAG);
	await handle.close();
	const decipher = createDecipheriv("aes-256-gcm", key, nonce).setAuthTag(tag);
	await mkdir(folder, { recursive: true });
	const tar = spawn("tar", ["--extract", "--gzip", "-C", folder], { stdio: ["pipe", "inherit", "inherit"] });
	const code = ended(tar);
	// Fails on a wrong key or a changed byte; the caller uses the folder only after this program ended well.
	await pipeline(createReadStream(archive, { start: NONCE, end: size - TAG - 1 }), decipher, tar.stdin);
	if ((await code) !== 0) throw new Error(`tar ended with ${await code}`);
}

const [archive, folder] = process.argv.slice(2);
const key = Buffer.from((await text(process.stdin)).trim(), "hex");
await (folder === undefined ? write(archive, key) : unpack(archive, folder, key));
