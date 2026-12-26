// Fetching from the public web on the server. An address a person or an agent gives never reaches this machine or its
// network: every name is resolved and checked when the connection is made, on every redirect too.

import { type LookupAddress, type LookupOptions, lookup } from "node:dns";
import { request as plain } from "node:http";
import { request as secure } from "node:https";
import { BlockList, isIP } from "node:net";
import { brotliDecompressSync, gunzipSync, inflateSync } from "node:zlib";

export type Fetched = {
	/** The address it came from, after redirects. */
	readonly url: string;
	readonly status: number;
	readonly type: string;
	readonly bytes: Uint8Array;
};

/** What is not the public internet: this machine, its networks, and ranges for special purposes. */
const closed = new BlockList();
for (const [net, prefix] of [
	["0.0.0.0", 8],
	["10.0.0.0", 8],
	["100.64.0.0", 10],
	["127.0.0.0", 8],
	["169.254.0.0", 16],
	["172.16.0.0", 12],
	["192.0.0.0", 24],
	["192.0.2.0", 24],
	["192.88.99.0", 24],
	["192.168.0.0", 16],
	["198.18.0.0", 15],
	["198.51.100.0", 24],
	["203.0.113.0", 24],
	["224.0.0.0", 4],
	["240.0.0.0", 4],
] as const)
	closed.addSubnet(net, prefix, "ipv4");
// Of IPv6 only the global range is open, without the parts of it that lead to an IPv4 address or nowhere.
const open = new BlockList();
open.addSubnet("2000::", 3, "ipv6");
for (const [net, prefix] of [
	["2001::", 32],
	["2001:db8::", 32],
	["2002::", 16],
] as const)
	closed.addSubnet(net, prefix, "ipv6");

export function isPublic(address: string): boolean {
	const family = isIP(address);
	if (family === 4) return !closed.check(address, "ipv4");
	return family === 6 && open.check(address, "ipv6") && !closed.check(address, "ipv6");
}

/** For tests, whose websites run on this machine. */
const anywhere = () => process.env.WIZARDS_FETCH_ANYWHERE === "1";

const NOT_PUBLIC = "This address is not on the public web.";

/** Resolves a name for a connection, refused when any of its addresses is not public. */
function publicLookup(
	host: string,
	options: LookupOptions,
	done: (error: Error | null, address: string | LookupAddress[], family?: number) => void,
): void {
	lookup(host, { ...options, all: true }, (error, found) => {
		if (error !== null) return done(error, []);
		if (found.length === 0 || (!anywhere() && found.some(({ address }) => !isPublic(address))))
			return done(new Error(NOT_PUBLIC), []);
		if (options.all) return done(null, found);
		done(null, found[0]!.address, found[0]!.family);
	});
}

const REDIRECTS = 5;

/** Gets `address` with at most `max` bytes, cut off there; throws when it can't be reached in time. */
export async function fetchPublic(
	address: string,
	{ max = 2_000_000, within = 10_000 }: { readonly max?: number; readonly within?: number } = {},
): Promise<Fetched> {
	const signal = AbortSignal.timeout(within);
	let url = new URL(address);
	for (let hop = 0; hop <= REDIRECTS; hop++) {
		const answer = await once(url, max, signal);
		if (answer.to === undefined) return answer;
		url = new URL(answer.to, url);
	}
	throw new Error("Too many redirects.");
}

function once(url: URL, max: number, signal: AbortSignal): Promise<Fetched & { readonly to?: string }> {
	if (url.protocol !== "http:" && url.protocol !== "https:") throw new Error("Only http and https can be read.");
	const host = url.hostname.replace(/^\[|\]$/g, "");
	// An address written as numbers is connected to without being looked up.
	if (isIP(host) !== 0 && !anywhere() && !isPublic(host)) throw new Error(NOT_PUBLIC);
	return new Promise((resolve, reject) => {
		const request = (url.protocol === "https:" ? secure : plain)(
			url,
			{
				lookup: publicLookup as never,
				signal,
				headers: {
					"user-agent": "Mozilla/5.0 (compatible; wizards/1.0)",
					accept: "text/html,application/xhtml+xml,image/*,text/css,*/*;q=0.5",
					"accept-language": "de,en;q=0.7",
					"accept-encoding": "gzip, deflate, br",
				},
			},
			(response) => {
				const { statusCode: status = 0, headers } = response;
				if (status >= 300 && status < 400 && headers.location !== undefined) {
					response.destroy();
					resolve({ url: url.href, status, type: "", bytes: new Uint8Array(), to: headers.location });
					return;
				}
				const parts: Buffer[] = [];
				let size = 0;
				const end = () => {
					try {
						const bytes = unpacked(Buffer.concat(parts), String(headers["content-encoding"] ?? ""), max);
						resolve({ url: url.href, status, type: String(headers["content-type"] ?? ""), bytes });
					} catch (error) {
						reject(error);
					}
				};
				response.on("data", (part: Buffer) => {
					parts.push(part);
					size += part.length;
					if (size <= max) return;
					response.destroy();
					// Packed bytes cut off can't be unpacked.
					if (headers["content-encoding"]) reject(new Error("The page is too large."));
					else end();
				});
				response.on("end", end);
				response.on("error", reject);
			},
		);
		request.on("error", reject);
		request.end();
	});
}

function unpacked(bytes: Buffer, encoding: string, max: number): Uint8Array {
	const limit = { maxOutputLength: max * 4 };
	switch (encoding) {
		case "gzip":
			return gunzipSync(bytes, limit);
		case "deflate":
			return inflateSync(bytes, limit);
		case "br":
			return brotliDecompressSync(bytes, limit);
		default:
			return bytes.subarray(0, max);
	}
}
