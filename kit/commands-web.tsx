// What an app does from Cmd+K, on every page of a place that has it: open it, add one, import, open its settings.

import type { FacetSelf, WorkspaceId } from "@earendil-works/pi-roam/v1";
import {
	AddIcon,
	type Command,
	command,
	type DescriptionIcon,
	pageHold,
	SettingsIcon,
	UploadFileIcon,
	useCommand,
	useLinks,
	useThing,
	useThings,
} from "@earendil-works/pi-roam/v1/web";
import { useRoute } from "@earendil-works/pi-roam/v1/web/kit";
import { want } from "../ui/platform/wanted.ts";
import type { App } from "./define.ts";
import type { AppKind, AppThing } from "./kind.ts";
import type { AppMessages } from "./messages.ts";

type Icon = typeof DescriptionIcon;
type Title = "title" | "add" | "importTable" | "openSettings";

export function commandsPage(
	self: FacetSelf,
	{ app, kind, messages }: { readonly app: App; readonly kind: AppKind; readonly messages: AppMessages },
	page: {
		readonly icon: Icon;
		readonly start: string;
		readonly settings?: string;
		segmentsOf(address: string): string[];
	},
): void {
	const { start, settings } = page;
	const made = (id: string, title: Title, icon: Icon): Command => ({
		id: kind.name.replace(/app$/, id),
		title: messages.message(title),
		searchTerms: [messages.message("title")],
		icon,
	});
	const offered: { readonly command: Command; readonly address: string; readonly asks?: "add" | "import" }[] = [
		{ command: made("open", "title", page.icon), address: start },
		...(app.adds === undefined
			? []
			: [{ command: made("add", "add", AddIcon), address: start, asks: "add" } as const]),
		...(app.actions?.import_table === undefined
			? []
			: [{ command: made("import", "importTable", UploadFileIcon), address: start, asks: "import" } as const]),
		...(settings === undefined
			? []
			: [{ command: made("settings", "openSettings", SettingsIcon), address: settings }]),
	];
	for (const each of offered) command(self, each.command);

	pageHold(self, function CommandsHold() {
		const route = useRoute();
		const workspace = route.kind === "target" || route.kind === "at" ? route.target.workspace : undefined;
		return workspace === undefined ? null : <CommandsIn key={workspace} workspace={workspace} />;
	});

	function CommandsIn({ workspace }: { readonly workspace: WorkspaceId }) {
		const things = useThings(workspace);
		const thing = things.kind === "ready" ? things.rows.find((row) => row.kind === kind.name)?.thing : undefined;
		const opened = useThing(kind, workspace, thing as AppThing | undefined, []);
		const can = opened.kind === "ready" ? opened.held.can : undefined;
		const links = useLinks();
		for (const { command, address, asks } of offered) {
			const run = () => {
				if (thing === undefined) return;
				links.open({ kind: "thing", workspace, thing }, { kind: "piece", piece: page.segmentsOf(address) });
				if (asks !== undefined) want(asks, address);
			};
			// biome-ignore lint/correctness/useHookAtTopLevel: the same commands in the same order at every render
			useCommand(command, (address === start && asks === undefined ? can?.read : can?.write) ? run : undefined);
		}
		return null;
	}
}
