// The machines of the place and Pi Roam's folder picker, for pages that choose a folder.

import type { WorkspaceId } from "@earendil-works/pi-roam/v1";
import type { MachineId } from "@earendil-works/pi-roam/v1/environments";
import { useMachines } from "@earendil-works/pi-roam/v1/web/environments";
import { FolderPicker } from "@earendil-works/pi-roam/v1/web/files";
import { type ReactNode, useMemo } from "react";
import { type FolderPickerProps, FoldersProvider } from "../ui/platform/folders.ts";

const nothing = () => {};

export function FoldersHere({
	workspace,
	children,
}: {
	readonly workspace: WorkspaceId;
	readonly children: ReactNode;
}) {
	const machines = useMachines(workspace);
	const rows = machines.kind === "ready" ? machines.rows : undefined;
	const Picker = useMemo(
		() =>
			function Picker({ machine, onPick }: FolderPickerProps) {
				return (
					<FolderPicker
						frame="inline"
						machine={machine as MachineId}
						onClose={nothing}
						onPick={onPick}
						workspace={workspace}
					/>
				);
			},
		[workspace],
	);
	const here = useMemo(
		() => ({ machines: (rows ?? []).map(({ machine, name }) => ({ id: machine as string, name })), Picker }),
		[rows, Picker],
	);
	return <FoldersProvider value={here}>{children}</FoldersProvider>;
}
