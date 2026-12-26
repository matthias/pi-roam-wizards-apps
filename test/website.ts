// A made-up company's website on this machine.

import { createServer } from "node:http";
import type { AddressInfo } from "node:net";

const MENU = `<nav><a href="/">Start</a> <a href="/leistungen">Leistungen</a> <a href="/ueber-uns/">Über uns</a>
	<a href="/faq.html">Häufige Fragen</a> <a href="/datenschutz">Datenschutz</a> <a href="/en/services">English</a></nav>`;
const page = (title: string, main: string) => `<!doctype html><html lang="de"><head><meta charset="utf-8">
	<title>${title} – Möbel Muster</title><meta property="og:site_name" content="Möbel Muster">
	<meta name="description" content="Wir bauen Tische und Regale aus heimischem Holz für Büros und Wohnungen in Graz.">
	<link rel="stylesheet" href="/site.css"></head><body>${MENU}<header><img src="/logo.svg" alt="Logo Möbel Muster" class="logo"></header>
	<main><h1>${title}</h1>${main}</main><script>track()</script>
	<footer><a href="/impressum">Impressum</a> <a href="https://www.instagram.com/moebelmuster">Instagram</a></footer></body></html>`;

const LOGO = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 20"><rect width="40" height="20" fill="#0b6e4f"/></svg>`;
const CSS = `@font-face{font-family:"Archivo";font-weight:700;src:url(/a.woff2)} :root{--brand:#0b6e4f;--accent:#e07a1f}
	body{font-family:"Work Sans",sans-serif;font-weight:400;color:#222} h1,h2{font-family:"Archivo",sans-serif;font-weight:700;color:#0b6e4f}
	a{color:#0b6e4f} .button{background:#e07a1f} .bar{background:var(--brand)}`;

const PAGES: Readonly<Record<string, readonly [type: string, body: string]>> = {
	"/": [
		"text/html; charset=utf-8",
		page(
			"Tische, die bleiben",
			"<p>Seit 1998 fertigen wir Tische, Regale und Küchen nach Maß in unserer Werkstatt in Graz.</p>",
		),
	],
	"/leistungen": [
		"text/html",
		page(
			"Leistungen",
			`<h2>Maßtische</h2><p>Aus Eiche &amp; Nuss, in sechs Wochen geliefert.</p><ul class="x"><li>Aufmaß vor Ort</li><li>Lieferung und Montage</li></ul><p><a href="/faq.html">Mehr dazu</a></p>`,
		),
	],
	"/ueber-uns/": ["text/html", page("Über uns", `<p>${"Wir sind zwölf Leute und arbeiten mit Holz. ".repeat(4)}</p>`)],
	"/faq.html": [
		"text/html",
		page("Häufige Fragen", "<h3>Wie lange dauert ein Tisch?</h3><p>Sechs Wochen ab dem Aufmaß bei euch vor Ort.</p>"),
	],
	"/impressum": [
		"text/html",
		page(
			"Impressum",
			`<p>Möbel Muster GmbH<br>Holzweg 7<br>8010 Graz<br>Österreich</p><p>Geschäftsführung: Ada Muster</p>
			<p>Tel.: +43 316 123456<br>E-Mail: <a href="mailto:office@moebelmuster.example">office@moebelmuster.example</a></p>
			<p>UID-Nummer: ATU12345678<br>Firmenbuchnummer: FN 123456a<br>Firmenbuchgericht: Landesgericht Graz</p>`,
		),
	],
	"/logo.svg": ["image/svg+xml", LOGO],
	"/site.css": ["text/css", CSS],
};

export async function website(): Promise<{ readonly address: string; close(): void }> {
	const server = createServer((request, response) => {
		if (request.url === "/away") {
			response.writeHead(302, { location: "http://169.254.169.254/latest" }).end();
			return;
		}
		const [type, body] = PAGES[request.url ?? ""] ?? [];
		response.writeHead(body === undefined ? 404 : 200, { "content-type": type ?? "text/plain" }).end(body ?? "None.");
	});
	await new Promise<void>((ready) => server.listen(0, "127.0.0.1", ready));
	return {
		address: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
		close: () => server.close(),
	};
}
