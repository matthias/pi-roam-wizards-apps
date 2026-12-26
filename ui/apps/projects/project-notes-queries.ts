import { useMutation, useQuery, useQueryClient } from "../../platform/query.ts";
import {
	createProjectNote,
	deleteProjectNote,
	getProjectNotes,
	type ProjectNote,
	type ProjectNoteInput,
	updateProjectNote,
} from "./api.ts";
import { projectKeys } from "./queries.ts";

export function useProjectNotesQuery(project: string) {
	return useQuery({ queryKey: projectKeys.notes(project), queryFn: ({ signal }) => getProjectNotes(project, signal) });
}

function useNotesCache(project: string) {
	const client = useQueryClient();
	const queryKey = projectKeys.notes(project);
	return {
		set: (update: (notes: ProjectNote[]) => ProjectNote[]) =>
			client.setQueryData<ProjectNote[]>(queryKey, (now) => update(now ?? [])),
		invalidate: () => client.invalidateQueries({ queryKey }),
	};
}

/** The note's id is chosen before it is kept, so the page writing it stays the same one. */
export function useCreateProjectNoteMutation(project: string) {
	const cache = useNotesCache(project);
	return useMutation({
		mutationFn: ({ id, input }: { id: string; input: ProjectNoteInput }) => createProjectNote(project, id, input),
		onSuccess: (made) => cache.set((notes) => [...notes.filter(({ id }) => id !== made.id), made]),
	});
}

/** The list of pages follows the title at once. */
export function useUpdateProjectNoteMutation(project: string) {
	const cache = useNotesCache(project);
	return useMutation({
		mutationFn: ({ id, input }: { id: string; input: ProjectNoteInput }) => updateProjectNote(id, input),
		onMutate: ({ id, input }) =>
			cache.set((notes) => notes.map((note) => (note.id === id ? { ...note, ...input } : note))),
		onError: () => cache.invalidate(),
	});
}

export function useDeleteProjectNoteMutation(project: string) {
	const cache = useNotesCache(project);
	return useMutation({
		mutationFn: deleteProjectNote,
		onMutate: (id: string) => cache.set((notes) => notes.filter((note) => note.id !== id)),
		onError: () => cache.invalidate(),
	});
}
