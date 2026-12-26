// Giving a task to an agent: a chat starts on it, in the task's project if that is one of Pi.

import { useCallback, useState } from "react";
import { toast } from "sonner";
import { useChatsHere } from "../../platform/ask.tsx";
import { useTranslation } from "../../platform/i18n.ts";
import { useQueryClient } from "../../platform/query.ts";
import { rowOf } from "../../platform/records.ts";
import { called, createTask, getTask, updateTask } from "./api.ts";
import { AGENT } from "./lib/agent.ts";
import type { Task, TaskCreateInput } from "./src/schema/types.ts";

const placeOf = async (project: string | null): Promise<string | undefined> => {
	if (project === null) return undefined;
	// Without the projects app here, or its record: a chat beside the tasks.
	const row = await rowOf("projects.project", project).catch(() => undefined);
	return row?.pi_place && !row.archived ? String(row.pi_place) : undefined;
};

/** None: the person may not start a chat here. */
export function useGiveToAgent() {
	const { t } = useTranslation("tasks");
	const chats = useChatsHere();
	const queryClient = useQueryClient();
	const [giving, setGiving] = useState(false);
	const give = useCallback(
		async (task: Task): Promise<void> => {
			if (chats?.start === undefined) return;
			if (chats.addModel !== undefined) {
				toast.error(t("agent.noModel"), { action: { label: t("agent.addModel"), onClick: chats.addModel } });
				return;
			}
			setGiving(true);
			try {
				const again = task.chat !== null || (await getTask(task.id)).comments.length > 0;
				const chat = await chats.start(task.title.slice(0, 200), await placeOf(task.project_id));
				await updateTask(task.id, {
					chat: chat.id,
					primary_assignee_agent_type_key: AGENT,
					primary_assignee_kind: "agent",
					primary_assignee_user_id: null,
					status: "in_progress",
				});
				try {
					await chats.send(
						chat,
						{
							at: [{ entity: called("task"), id: task.id }],
							text: t(again ? "agent.promptAgain" : "agent.prompt", { title: task.title }),
						},
						crypto.randomUUID(),
					);
				} catch (error) {
					await updateTask(task.id, { primary_assignee_kind: "none", status: "todo" });
					throw error;
				}
				toast.success(t("agent.started"), {
					action: { label: t("agent.open"), onClick: () => chats.open(chat) },
				});
			} catch (error) {
				toast.error(error instanceof Error ? error.message : String(error));
			} finally {
				setGiving(false);
				void queryClient.invalidateQueries({ queryKey: ["tasks"] });
				void queryClient.invalidateQueries({ queryKey: ["projects"] });
			}
		},
		[chats, queryClient, t],
	);
	return { give: chats?.start === undefined ? undefined : give, giving, open: chats?.open };
}

/** Makes a task by `create`, and gives it to an agent if it is for one. */
export function useCreateAndGive(create: (input: TaskCreateInput) => Promise<Task> = createTask) {
	const { give } = useGiveToAgent();
	return async (input: TaskCreateInput): Promise<Task> => {
		if (input.primary_assignee_kind !== "agent") return create(input);
		const made = await create({
			...input,
			primary_assignee_agent_type_key: null,
			primary_assignee_kind: "none",
		});
		void give?.(made);
		return made;
	};
}
