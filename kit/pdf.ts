// A document as a PDF: its HTML printed by a Chrome or Chromium on the server's machine, without network.

import { execFile } from "node:child_process";
import { access, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { promisify } from "node:util";
import type { Context } from "@earendil-works/pi-roam/v1";
import type { Drawn } from "./define.ts";

const run = promisify(execFile);

const BROWSERS = [
	"/usr/bin/chromium",
	"/usr/bin/chromium-browser",
	"/usr/bin/google-chrome",
	"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
	"/Applications/Chromium.app/Contents/MacOS/Chromium",
];

export const pageOf = ({ html, css, name }: Drawn): string =>
	`<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:"><title>${name.replaceAll("<", "")}</title><style>@page{size:A4;margin:0}body{margin:0}${css}</style></head><body>${html}</body></html>`;

export async function printed(drawn: Drawn, context: Context): Promise<Buffer> {
	const browser = await browserPath();
	const folder = await mkdtemp(join(tmpdir(), "wizards-pdf-"));
	try {
		const page = join(folder, "page.html");
		const file = join(folder, "page.pdf");
		await writeFile(page, pageOf(drawn));
		await run(
			browser,
			[
				"--headless=new",
				"--disable-gpu",
				"--no-first-run",
				`--user-data-dir=${join(folder, "profile")}`,
				"--host-resolver-rules=MAP * ~NOTFOUND",
				"--no-pdf-header-footer",
				...(process.getuid?.() === 0 ? ["--no-sandbox"] : []),
				`--print-to-pdf=${file}`,
				pathToFileURL(page).href,
			],
			{ timeout: 30_000, ...(context.abortSignal === undefined ? {} : { signal: context.abortSignal }) },
		);
		return await readFile(file);
	} finally {
		await rm(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
	}
}

async function browserPath(): Promise<string> {
	const named = process.env.CHROMIUM_BIN;
	for (const path of named === undefined ? BROWSERS : [named]) {
		if (
			await access(path).then(
				() => true,
				() => false,
			)
		)
			return path;
	}
	throw new Error("wizards: no Chrome or Chromium to print with; name one in CHROMIUM_BIN");
}
