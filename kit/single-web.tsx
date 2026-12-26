// One record's own page: what `single.ts` lets a person see and change, with Pi Roam's sharing below it.

import { BACKGROUND_CONTEXT as context, type FacetSelf } from "@earendil-works/pi-roam/v1";
import {
	type DescriptionIcon,
	type ThingViewProps,
	thingPage,
	useErrorText,
	useLinks,
	useThings,
} from "@earendil-works/pi-roam/v1/web";
import { useMemo } from "react";
import { type RecordSource, SingleRecord } from "../ui/platform/record-page.tsx";
import type { App } from "./define.ts";
import type { AppKind } from "./kind.ts";
import type { AppMessages } from "./messages.ts";
import type { SingleKind } from "./single.ts";

export function singlePage(
	self: FacetSelf,
	{
		app,
		kind,
		messages,
		single,
	}: { readonly app: App; readonly kind: AppKind; readonly messages: AppMessages; readonly single: SingleKind },
	page: { readonly icon: typeof DescriptionIcon; pieceOf(id: string): string[] },
): void {
	function Record({ workspace, held }: ThingViewProps<SingleKind, ["revision"]>) {
		const { read, write } = held.can;
		const links = useLinks();
		const says = useErrorText();
		const apps = useThings(workspace, { kind });
		const at = apps.kind === "ready" ? apps.rows.findLast((row) => row.letIn !== false)?.thing : undefined;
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
						: (id) =>
								links.href({ kind: "thing", workspace, thing: at }, { kind: "piece", piece: page.pieceOf(id) })
				}
				revision={held.data.revision}
				says={says}
				source={source}
			/>
		);
	}
	thingPage(self, single, {
		title: messages.message("record"),
		icon: page.icon,
		// No view: things with one stand at the top of a place in the sidebar, one row each, and these are many. They
		// open in their Settings, which begin with the record.
		views: [],
		settings: { component: Record, read: ["revision"] },
		// Moved and deleted in the app.
		face: { share: true, manage: [] },
	});
}
