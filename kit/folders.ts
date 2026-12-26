// Folders on the machines of a place, for an app that reads files there. What a caller reaches is Pi Roam's to say:
// with Use on the machine all of it, with Read the place's folders.

import {
	type Caller,
	type Context,
	type Ctx,
	isChordError,
	type PiRoamPrincipal,
	type WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import type { MachineId } from "@earendil-works/pi-roam/v1/environments";
import { Things } from "@earendil-works/pi-roam/v1/server";
import { MachineConnections, type MachineHost, reachMachine } from "@earendil-works/pi-roam/v1/server/environments";
import { placeReachNow, reachablePath } from "@earendil-works/pi-roam/v1/server/files";
import { type Folder, type FolderFile, type Folders, Refused } from "./define.ts";
import type { Host } from "./place.ts";

/** Never what an organization knows. */
const SKIPPED = ["node_modules", "__MACOSX", "Thumbs.db", "desktop.ini"];
const AT_ONCE = 16;

export function foldersAt(
	host: Host,
	/** The place the app is in. */
	place: () => Promise<string | undefined>,
	caller: Caller,
	context: Context,
): Folders {
	const open = (machine: string, path: string, chosen: boolean): Promise<Folder> =>
		host.root(async (ctx: Ctx<PiRoamPrincipal>) => {
			const workspace = (await place()) as WorkspaceId | undefined;
			const keep = host.usableRegistry(MachineConnections)?.value;
			if (workspace === undefined || keep === undefined) throw new Refused("The machine can't be reached.");
			const things = await ctx.get(Things, {});
			const id = machine as MachineId;
			const reach = await placeReachNow(things, { workspace, machine: id }, chosen ? SERVER : caller, ctx);
			if (reach.kind === "none") throw new Refused(reach.denial.text);
			const at = await reachMachine(things, keep, workspace, id, ctx).catch(() => undefined);
			if (at === undefined) throw new Refused("The machine can't be reached.");
			let real: string;
			try {
				real = await reachablePath(at, reach, workspace, path, ctx);
			} catch (error) {
				if (isChordError(error)) throw new Refused(`The folder ${path} can't be read.`);
				throw error;
			}
			// A folder that became a link leads somewhere nobody chose.
			if (chosen && real !== path) throw new Refused(`The folder ${path} is no longer there.`);
			const info = await at.env.fileInfo(real, ctx);
			if (!info.ok || info.value.kind !== "directory") throw new Refused(`${path} is no folder.`);
			return folderOf(at, real, context);
		}, context);
	return {
		reached: (machine, path) => open(machine, path, false),
		chosen: (machine, path) => open(machine, path, true),
	};
}

const SERVER: Caller = { kind: "server" };

function folderOf({ env, hidden, platform }: MachineHost, root: string, context: Context): Folder {
	const slash = platform === "windows" ? "\\" : "/";
	const fullOf = (path: string) => `${root.endsWith(slash) ? root : root + slash}${path.replaceAll("/", slash)}`;
	/** Pi's own data. */
	const isOwn = (full: string) => hidden.some((own) => full === own || full.startsWith(own + slash));
	return {
		path: root,
		files: async (most) => {
			const listed = await env.listFiles?.(
				root,
				{ hidden: false, gitignore: false, exclude: SKIPPED, maxEntries: 20 * most },
				context,
			);
			if (!listed?.ok) throw new Refused(`The folder ${root} can't be listed.`);
			const all = listed.value.entries.filter(({ kind, path }) => kind === "file" && !isOwn(fullOf(path)));
			const paths = all.slice(0, most).map(({ path }) => path);
			// A listing cut short would look as if the rest were deleted.
			if (listed.value.truncated) throw new Refused(`The folder ${root} holds too much.`);
			const files: FolderFile[] = [];
			for (let at = 0; at < paths.length; at += AT_ONCE)
				files.push(
					...(
						await Promise.all(
							paths.slice(at, at + AT_ONCE).map(async (path) => {
								const info = await env.fileInfo(fullOf(path), context);
								if (!info.ok) return [];
								const { size, mtimeMs } = info.value;
								return [{ path, size, state: `${size}-${Math.round(mtimeMs)}` }];
							}),
						)
					).flat(),
				);
			return { files, more: all.length - paths.length };
		},
		read: async ({ path }) => {
			const full = fullOf(path);
			const real = await env.canonicalPath(full, context);
			if (!real.ok || real.value !== full) throw new Refused(`${path} can't be read.`);
			const bytes = await env.readBinaryFile(full, context);
			if (!bytes.ok) throw new Refused(`${path} can't be read.`);
			return bytes.value;
		},
	};
}
