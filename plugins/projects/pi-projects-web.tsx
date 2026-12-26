// The projects of Pi for the pages: opened, made in Pi's own sheet, and the field a chat in one starts from.

import { BACKGROUND_CONTEXT as context, mayMake, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import { Project } from "@earendil-works/pi-roam/v1/coding";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import { AddThing, useLinks, useWatch, useWorkspace } from "@earendil-works/pi-roam/v1/web";
import { StartComposer } from "@earendil-works/pi-roam/v1/web/coding";
import { useEffect, useMemo, useRef, useState } from "react";
import type { Around } from "../../kit/web.tsx";
import { type PiProjects, PiProjectsProvider } from "../../ui/platform/pi-projects.ts";

const NOTHING = [] as const;

export function PiProjectsHere({ workspace, inside, children }: Around) {
	const links = useLinks();
	const place = useWorkspace(workspace, NOTHING);
	const can = place.kind === "ready" ? place.held.can : undefined;
	const makes = useWatch(can?.present?.makes);
	const mayAdd = can?.make !== undefined && makes !== undefined && mayMake(makes, Project);
	const [adding, setAdding] = useState<{ readonly made: (place: string) => void; readonly name?: string }>();
	const [naming, setNaming] = useState<Naming>();
	const here = useMemo(
		(): PiProjects => ({
			inside,
			open: (place, how) =>
				links[how?.replace ? "replace" : "open"]({ kind: "workspace", workspace: place as WorkspaceId }),
			...(mayAdd ? { make: (made, name) => setAdding(name === undefined ? { made } : { made, name }) } : {}),
		}),
		[links, inside, mayAdd],
	);
	return (
		<PiProjectsProvider value={here}>
			{children}
			{adding === undefined ? null : (
				<AddThing
					onAdded={(added) => {
						setAdding(undefined);
						if (added.kind !== "workspace") return;
						const { made, name } = adding;
						const { workspace } = added;
						const then = () => {
							setNaming(undefined);
							made(workspace);
						};
						if (name === undefined) then();
						else setNaming({ project: workspace, name, then });
					}}
					onClose={() => setAdding(undefined)}
					start={{ kind: Project.name }}
					workspace={workspace}
				/>
			)}
			{naming === undefined ? null : <Named {...naming} />}
		</PiProjectsProvider>
	);
}

type Naming = { readonly project: WorkspaceId; readonly name: string; readonly then: () => void };

/** Calls the project `name`, once it can be. */
function Named({ project, name, then }: Naming) {
	const held = useWorkspace(project, NOTHING);
	const ready = held.kind === "ready" ? held.held.can : undefined;
	const once = useRef(false);
	useEffect(() => {
		if (ready === undefined || once.current) return;
		once.current = true;
		Promise.resolve(ready.rename?.setName({ name }, context)).then(then, then);
	}, [ready, name, then]);
	return null;
}

/** Nothing for who may not start one. */
export function StartChat({ place }: { readonly place: WorkspaceId }) {
	const held = useWorkspace(place, NOTHING);
	const makes = useWatch(held.kind === "ready" ? held.held.can.present?.makes : undefined);
	return makes !== undefined && mayMake(makes, SessionWorkspace) ? <StartComposer place={place} /> : null;
}
