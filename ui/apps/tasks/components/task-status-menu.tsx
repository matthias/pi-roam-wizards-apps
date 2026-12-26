import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuTrigger,
} from "../../../ui-core/components/ui/dropdown-menu.tsx";
import type { TaskStatusDefinition } from "../src/schema/types.ts";
import { TaskStatusBadge } from "./task-status-badge.tsx";

interface TaskStatusMenuProps {
	definitions: TaskStatusDefinition[];
	/** Absent: the status is only read. */
	onChange: ((status: string) => void) | undefined;
	status: string;
}

export function TaskStatusMenu({ definitions, onChange, status }: TaskStatusMenuProps) {
	return (
		<DropdownMenu modal={false}>
			<DropdownMenuTrigger asChild disabled={!onChange}>
				<button className="rounded-sm disabled:cursor-default" type="button">
					<TaskStatusBadge compact definitions={definitions} status={status} />
				</button>
			</DropdownMenuTrigger>
			<DropdownMenuContent align="start" className="w-56">
				{definitions.map(({ id }) => (
					<DropdownMenuItem
						key={id}
						onClick={() => {
							if (id !== status) onChange?.(id);
						}}
					>
						<TaskStatusBadge compact definitions={definitions} status={id} />
					</DropdownMenuItem>
				))}
			</DropdownMenuContent>
		</DropdownMenu>
	);
}
