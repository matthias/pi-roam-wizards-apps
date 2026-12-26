// The text of files people bring on the server: tables as CSV, anything else as `textOf` reads it.

import readExcel from "read-excel-file/node";
import { tableIn } from "../logic/table-file.ts";
import { textOf } from "./text.ts";

export async function tableOrText(name: string, bytes: Uint8Array): Promise<string | undefined> {
	try {
		const table = await tableIn(name, bytes, (excel) => readExcel(Buffer.from(excel)));
		return table === undefined ? await textOf(name, bytes) : table || undefined;
	} catch {
		return undefined;
	}
}
