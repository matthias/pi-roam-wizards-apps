import { Check, ChevronDown } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "../../../platform/i18n.ts";
import { Button } from "../../../ui-core/components/ui/button.tsx";
import {
	Command,
	CommandEmpty,
	CommandGroup,
	CommandInput,
	CommandItem,
	CommandList,
} from "../../../ui-core/components/ui/command.tsx";
import { Popover, PopoverContent, PopoverTrigger } from "../../../ui-core/components/ui/popover.tsx";
import { cn } from "../../../ui-core/utils.ts";
import type { TeamMemberOption } from "../api.ts";

/** Whose week is shown. */
export function TimeTrackingUserSwitcher({
	users,
	selectedUser,
	onSelect,
}: {
	users: TeamMemberOption[];
	selectedUser: string;
	onSelect: (userId: string) => void;
}) {
	const { t } = useTranslation("time-tracking");
	const [open, setOpen] = useState(false);
	const active = users.find(({ id }) => id === selectedUser);

	return (
		<Popover onOpenChange={setOpen} open={open}>
			<PopoverTrigger asChild>
				<Button aria-label={t("selectUser")} className="max-w-48" size="sm" type="button" variant="outline">
					<span className="min-w-0 truncate">{active?.full_name ?? t("selectUser")}</span>
					<ChevronDown aria-hidden className="size-3.5 shrink-0 opacity-50" />
				</Button>
			</PopoverTrigger>
			<PopoverContent align="end" className="w-64 p-0">
				<Command>
					{users.length > 6 ? <CommandInput placeholder={t("searchUsers")} /> : null}
					<CommandList>
						<CommandEmpty>{t("noUsersFound")}</CommandEmpty>
						<CommandGroup>
							{users.map(({ id, full_name }) => (
								<CommandItem
									key={id}
									onSelect={() => {
										onSelect(id);
										setOpen(false);
									}}
									value={`${full_name} ${id}`}
								>
									<span className="min-w-0 flex-1 truncate">{full_name}</span>
									<Check className={cn("size-4", id === selectedUser ? "opacity-100" : "opacity-0")} />
								</CommandItem>
							))}
						</CommandGroup>
					</CommandList>
				</Command>
			</PopoverContent>
		</Popover>
	);
}
