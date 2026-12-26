// One record's own page: what `single.ts` lets a person see and change, with Pi Roam's sharing below it.

import { BACKGROUND_CONTEXT as context, type FacetSelf } from "@earendil-works/pi-roam/v1";
import {
	type DescriptionIcon,
	type ThingViewProps,
	thingPage,
	useErrorText,
	useLinks,
	useThing,
	useThings,
} from "@earendil-works/pi-roam/v1/web";
import { type FunctionComponent, useMemo } from "react";
import { type RecordSource, SingleRecord } from "../ui/platform/record-page.tsx";
import type { App } from "./define.ts";
import type { AppKind, AppThing } from "./kind.ts";
import type { AppMessages } from "./messages.ts";
import type { SingleKind } from "./single.ts";

type FaceProps = Pick<ThingViewProps<SingleKind, ["revision"]>, "workspace" | "held">;

/** Draws a record by itself. */
export function recordFace(
	{ app, kind }: { readonly app: App; readonly kind: AppKind },
	pieceOf: (id: string) => string[],
): FunctionComponent<FaceProps> {
	return function Record({ workspace, held }: FaceProps) {
		const { read, write } = held.can;
		const links = useLinks();
		const says = useErrorText();
		const apps = useThings(workspace, { kind });
		// Pi lists the app of a place above to a guest of this place too, but gives it only where it is.
		const row = apps.kind === "ready" ? apps.rows.findLast((row) => row.letIn !== false) : undefined;
		const above = useThing(kind, row?.from ?? workspace, row?.thing as AppThing | undefined, ["revision"]);
		const at = above.kind === "ready" ? row?.thing : undefined;
		const source = useMemo(
			(): RecordSource | undefined =>
				read && {
					record: () => read.record({}, context),
					drawn: () => read.drawn({}, context),
					pdf: async () => {
						const { name, base64 } = await read.pdf({}, context);
						const bytes = Uint8Array.from(atob(base64), (letter) => letter.charCodeAt(0));
						return { name, blob: new Blob([bytes], { type: "application/pdf" }) };
					},
					change:
						write &&
						(async (name, value, was) => {
							await write.change({ set: { [name]: value }, was: { [name]: was } }, context);
						}),
				},
			[read, write],
		);
		if (source === undefined) return null;
		return (
			<SingleRecord
				app={app}
				entity={app.mention!}
				open={
					at === undefined
						? undefined
						: (id) => links.href({ kind: "thing", workspace, thing: at }, { kind: "piece", piece: pieceOf(id) })
				}
				revision={held.data.revision}
				says={says}
				source={source}
			/>
		);
	};
}

export function singlePage(
	self: FacetSelf,
	{ messages, single }: { readonly messages: AppMessages; readonly single: SingleKind },
	page: { readonly icon: typeof DescriptionIcon; readonly face: FunctionComponent<FaceProps> },
): void {
	thingPage(self, single, {
		title: messages.message("record"),
		icon: page.icon,
		// No view: things with one stand at the top of a place in the sidebar, one row each, and these are many. They
		// open in their Settings, which begin with the record.
		views: [],
		settings: { component: page.face, read: ["revision"] },
		// Moved and deleted in the app.
		face: { share: true, manage: [] },
	});
}
