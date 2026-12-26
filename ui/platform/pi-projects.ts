// The projects of Pi around the pages: to open one, to make one.

import { createContext, useContext } from "react";

export type PiProjects = {
	/** The project whose own view shows the page. */
	readonly inside: string | undefined;
	open(place: string, how?: { readonly replace: boolean }): void;
	/**
	 * Asks for a new project as Pi does; `made` gets its place. With `name` it is called that, whatever was typed. None:
	 * the person may not make one here.
	 */
	readonly make?: (made: (place: string) => void, name?: string) => void;
};

const Here = createContext<PiProjects | undefined>(undefined);
export const PiProjectsProvider = Here.Provider;

export function usePiProjects(): PiProjects {
	const here = useContext(Here);
	if (here === undefined) throw new Error("wizards: outside of the projects' pages");
	return here;
}
