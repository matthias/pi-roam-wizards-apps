import { useMemo } from "react";
import { useLiveDraft } from "../../../platform/live-draft.ts";
import { getTask } from "../api.ts";
import type { TaskDetail, TaskUpdateInput } from "../src/schema/types.ts";

type Words = { readonly title: string; readonly description: string };
export const wordsOf = (task: Pick<TaskDetail, "title" | "description">): Words => ({
	title: task.title,
	description: task.description ?? "",
});

/** The title and description as they are typed, saved at a pause, with what others change taken in. */
export function useTaskWords(task: TaskDetail | undefined, save: (patch: TaskUpdateInput) => Promise<unknown>) {
	const server = useMemo(() => (task === undefined ? undefined : wordsOf(task)), [task]);
	return useLiveDraft<Words>({
		id: task?.id,
		server,
		merge: (base, mine, theirs) => ({
			title: mine.title === base.title ? theirs.title : mine.title,
			description: mine.description === base.description ? theirs.description : mine.description,
		}),
		save: async (from, to) => {
			const patch: TaskUpdateInput = {
				...(to.title.trim() && to.title !== from.title ? { title: to.title.trim() } : {}),
				...(to.description === from.description ? {} : { description: to.description || null }),
			};
			if (Object.keys(patch).length === 0) return false;
			await save(patch);
			return true;
		},
		read: async () => wordsOf(await getTask(task!.id)),
	});
}
