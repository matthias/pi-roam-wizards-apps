// The state of a task an agent works on comes from its chat.

import { type FacetHost, type PiRoamPrincipal, Workspace, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import { type SessionSummary, SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import type { StoredRow, Tx } from "../../kit/define.ts";
import { type Followed, follow } from "../../kit/follow.ts";
import type { AppStore } from "../../kit/store.ts";
import { type ChatNow, CLOSED, isState, stateFrom, stateOf } from "../../logic/tasks.ts";
import { tasksPlugin } from "./plugin.ts";

const TASK = "tasks.task";

const Chats = tasksPlugin.selection("chats", { kinds: [SessionWorkspace], depth: "below", sort: [] });

const underWay = async (tx: Tx): Promise<StoredRow[]> =>
	(await tx.all(TASK)).filter(({ chat, status }) => chat && isState(status) && !CLOSED.has(status));

function nowOf({ summary }: Followed): ChatNow | undefined {
	// None yet: the chat was just made.
	const now = summary as unknown as SessionSummary | null | undefined;
	return now?.run === undefined ? undefined : { run: now.run, answered: now.answeredAt > 0 };
}

export function followChats(host: FacetHost<PiRoamPrincipal>, store: AppStore): void {
	follow(
		host,
		tasksPlugin,
		"tasks",
		store,
		Chats,
		async ({ records, call, rows, ctx }) => {
			const chats = new Map(rows.map((row) => [row.place as string, row]));
			const wanted = async (tx: Tx) => {
				const set = new Map<string, string>();
				for (const task of await tx.all(TASK)) if (!isState(task.status)) set.set(task.id, stateOf(task));
				for (const { id, chat, status } of await underWay(tx)) {
					const row = chats.get(String(chat));
					if (row === undefined && (await there(String(chat)))) continue;
					const now = row && nowOf(row);
					if (row !== undefined && now === undefined) continue;
					const state = stateFrom(status as Parameters<typeof stateFrom>[0], now);
					if (state !== status) set.set(id, state);
				}
				return set;
			};
			/** Not listed though it is there: just made, or private. */
			const there = async (chat: string): Promise<boolean> => {
				try {
					return (await ctx.get(Workspace, { workspace: chat as WorkspaceId })).info.value.present;
				} catch {
					return false;
				}
			};
			if ((await wanted(await records.reading(call))).size === 0) return;
			await records.own(call, async (tx) => {
				for (const [id, status] of await wanted(tx)) await tx.update(TASK, id, { status });
			});
		},
		async (records, call) => (await underWay(await records.reading(call))).map(({ chat }) => String(chat)),
	);
}
