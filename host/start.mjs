// Runs an organization's Pi in its container and does for it what a person does at a terminal: signs it in, keeps a copy
// of its data off the machine every day, and brings the last copy back when the volume is empty.
//
// It holds the container's key to the Manage-App (`WIZARDS_PI_TOKEN`). The Pi and its agents run as another user, so
// they read neither this program's environment nor its memory.

import { spawn } from "node:child_process";
import {
	chownSync,
	createWriteStream,
	existsSync,
	mkdirSync,
	openAsBlob,
	readdirSync,
	readFileSync,
	renameSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { createInterface } from "node:readline";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { setTimeout as sleep } from "node:timers/promises";

const MANAGE = process.env.PI_ROAM_RADIUS_SHELL;
const TOKEN = process.env.WIZARDS_PI_TOKEN;
if (!(MANAGE && TOKEN && process.env.PI_ROAM_RADIUS_GATEWAY)) {
	console.error("[host] PI_ROAM_RADIUS_GATEWAY, PI_ROAM_RADIUS_SHELL and WIZARDS_PI_TOKEN are required");
	process.exit(1);
}

/** The image's user `node`. */
const USER = 1000;
const DIR = "/data/pi";
const COPY = "/data/.copy";
const RESTORE = "/data/.restore";
const COPIED = `${COPY}/day`;
const MINUTE = 60_000;

const { WIZARDS_PI_TOKEN: _, ...inherited } = process.env;
const env = { ...inherited, HOME: "/data/home" };
const run = (command, args, stdio, input) => {
	const child = spawn(command, args, { env, cwd: "/data", uid: USER, gid: USER, stdio });
	if (input !== undefined) child.stdin.end(input);
	return child;
};
const ended = (child) =>
	new Promise((resolve, reject) => {
		child.on("error", reject);
		child.on("close", resolve);
	});
const folder = (path) => {
	mkdirSync(path, { recursive: true, mode: 0o700 });
	chownSync(path, USER, USER);
};

/** The Manage-App's answer to `POST /v1/pis/<what>`. */
async function manage(what, body = {}) {
	const answer = await fetch(`${MANAGE}/v1/pis/${what}`, {
		method: "POST",
		headers: { authorization: `Bearer ${TOKEN}`, "content-type": "application/json" },
		body: JSON.stringify(body),
		signal: AbortSignal.timeout(30_000),
	});
	if (!answer.ok) throw new Error(`the Manage-App answered ${answer.status} to ${what}`);
	return answer.json();
}

/** `work` until it went through: a Manage-App that restarts must not cost a Pi its data or its sign-in. */
async function insist(what, work) {
	for (let wait = 2_000; ; wait = Math.min(wait * 2, 5 * MINUTE)) {
		try {
			return await work();
		} catch (error) {
			console.error(`[host] ${what}: ${error.message}; again in ${wait / 1_000} s`);
			await sleep(wait);
		}
	}
}

async function restore({ url, key }) {
	rmSync(RESTORE, { recursive: true, force: true });
	folder(RESTORE);
	const archive = `${RESTORE}/archive`;
	const answer = await fetch(url);
	if (!answer.ok) throw new Error(`the copy's store answered ${answer.status}`);
	await pipeline(Readable.fromWeb(answer.body), createWriteStream(archive));
	chownSync(archive, USER, USER);
	const code = await ended(
		run(process.execPath, ["/opt/host/copy.mjs", archive, `${RESTORE}/data`], ["pipe", "inherit", "inherit"], key),
	);
	if (code !== 0) throw new Error("the copy can't be read");
	// Beside the Pi's folder lie its home and the key its secrets are kept with.
	for (const name of readdirSync(`${RESTORE}/data`)) {
		if (name === "pi") continue;
		rmSync(`/data/${name}`, { recursive: true, force: true });
		renameSync(`${RESTORE}/data/${name}`, `/data/${name}`);
	}
	// Last: with it in place the volume isn't empty any more.
	renameSync(`${RESTORE}/data/pi`, DIR);
	rmSync(RESTORE, { recursive: true, force: true });
	console.log("[host] brought back the last copy");
}

let refused = 0;

/** Signs the Pi in unless it is, and tells the Manage-App which Pi this container runs. */
async function signIn() {
	const login = run("pi-roam", ["login", "--radius", "--dir", DIR], ["ignore", "pipe", "inherit"]);
	const code = ended(login);
	let address;
	for await (const line of createInterface({ input: login.stdout })) {
		const user = /^Code: ([\w-]+)$/.exec(line)?.[1];
		if (user !== undefined) await manage("approve", { code: user });
		address = /\/pi\/[\w-]+\/([0-9a-f-]{36})/.exec(line)?.[1] ?? address;
	}
	if ((await code) !== 0 || address === undefined) {
		// The sign-in it holds is no longer good: the one in a copy is outdated, others were ended. The next try makes
		// a new one.
		if (++refused === 3) {
			refused = 0;
			await ended(run("pi-roam", ["logout", "--dir", DIR], ["ignore", "ignore", "inherit"]));
		}
		throw new Error("the Pi didn't sign in");
	}
	refused = 0;
	await manage("ready", { id: address });
}

async function copy() {
	const day = new Date().toISOString().slice(0, 10);
	if (existsSync(COPIED) && readFileSync(COPIED, "utf8") === day) return;
	const to = await manage("copy", { day });
	// No store for copies is set up.
	if (to.url === null) return;
	folder(COPY);
	const archive = `${COPY}/archive`;
	try {
		const code = await ended(
			run(process.execPath, ["/opt/host/copy.mjs", archive], ["pipe", "inherit", "inherit"], to.key),
		);
		if (code !== 0) throw new Error("the copy wasn't written");
		const answer = await fetch(to.url, { method: "PUT", body: await openAsBlob(archive) });
		if (!answer.ok) throw new Error(`the copy's store answered ${answer.status}`);
		await manage("copied", { day });
		writeFileSync(COPIED, day);
		console.log(`[host] copied the data of ${day}`);
	} finally {
		rmSync(archive, { force: true });
	}
}

/** The Pi calls its owner by the name of the system's user: theirs, not the image's. */
function nameUser(name) {
	const clean = name.replace(/[:\s\p{C}]+/gu, " ").trim();
	if (clean === "") return;
	const users = readFileSync("/etc/passwd", "utf8");
	writeFileSync(
		"/etc/passwd",
		users.replace(/^[^:\n]+(?=:[^:\n]*:1000:)/m, () => clean),
	);
}

nameUser(process.env.WIZARDS_PI_OWNER ?? "");
chownSync("/data", USER, USER);
if (!existsSync(DIR)) {
	await insist("start", async () => {
		const { copy: last } = await manage("start");
		if (last !== null) await restore(last);
	});
	folder(DIR);
}
folder("/data/home");

let pi;
for (const signal of ["SIGTERM", "SIGINT"]) process.on(signal, () => pi.kill(signal));
/** The Pi's server, for the container's life: it ends with this code to be started again. */
const RESTART = 75;
(async () => {
	let code;
	do {
		pi = run("pi-roam", ["server", "--dir", DIR, "--port", "8799"], ["ignore", "inherit", "inherit"]);
		code = await ended(pi);
	} while (code === RESTART);
	process.exit(code ?? 1);
})();

for (;;) {
	try {
		await fetch("http://127.0.0.1:8799/");
		break;
	} catch {
		await sleep(500);
	}
}
for (;;) {
	await insist("sign-in", signIn);
	await copy().catch((error) => console.error(`[host] copy: ${error.message}`));
	await sleep(30 * MINUTE);
}
