import { Building2, Check, ChevronsUpDown, User } from "lucide-react";
import { type ReactElement, useDeferredValue, useState } from "react";
import { useTranslation } from "../../../platform/i18n.ts";
import { told } from "../../../platform/lists.ts";
import { recordsOf, writable } from "../../../platform/records.ts";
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
import { useContactDetailQuery, useContactsListQuery } from "../queries.ts";
import type { ContactRole } from "../src/schema/types.ts";

export interface ContactChooserProps {
	/** What opens it, instead of a field that shows what is chosen. */
	children?: ReactElement;
	className?: string;
	disabled?: boolean;
	id?: string;
	/** A name that isn't there yet can be added as a contact with this role, where the person may change Contacts. */
	makes?: ContactRole;
	/** What "no contact" is called; without it a contact must be chosen. */
	none?: string;
	onChange: (id: string | null, name: string | null) => void;
	placeholder?: string;
	/** Only people, or only organisations. */
	type?: "organisation" | "person";
	value: string | null;
}

/** Chooses one of all contacts; the search runs over all of them, not over what is loaded. */
export function ContactChooser({
	value,
	onChange,
	id,
	makes,
	none,
	placeholder,
	className,
	disabled = false,
	type,
	children,
}: ContactChooserProps) {
	const { t } = useTranslation("contacts");
	const [open, setOpen] = useState(false);
	const [search, setSearch] = useState("");
	const [making, setMaking] = useState(false);
	const found = useContactsListQuery({ search: useDeferredValue(search), pageSize: 50, type });
	const chosen = useContactDetailQuery(value);
	const contacts = found.data?.data ?? [];

	const choose = (next: string | null, name: string | null) => {
		onChange(next, name);
		setOpen(false);
		setSearch("");
	};

	const typed = search.trim();
	const mayMake = makes !== undefined && recordsOf("contacts")?.writes === true;
	const isNew = !contacts.some(({ display_name }) => display_name?.toLowerCase() === typed.toLowerCase());
	const offered = mayMake && typed !== "" && isNew && !found.isLoading;
	const make = async (as: "organisation" | "person") => {
		if (making) return;
		setMaking(true);
		const space = typed.lastIndexOf(" ");
		const named: Record<string, string> =
			as === "organisation"
				? { legal_name: typed }
				: { first_name: typed.slice(0, Math.max(space, 0)).trim(), last_name: typed.slice(space + 1) };
		await told(
			(async () => {
				const set = { type: as, ...named, roles: makes! };
				const { ids } = await writable("contacts").change([{ entity: "contact", set }]);
				choose(ids[0]!, typed);
			})(),
		);
		setMaking(false);
	};

	return (
		<Popover onOpenChange={setOpen} open={open}>
			<PopoverTrigger asChild>
				{children ?? (
					<Button
						aria-expanded={open}
						className={cn(
							"w-full justify-between font-normal",
							value === null && "text-muted-foreground",
							className,
						)}
						disabled={disabled}
						id={id}
						role="combobox"
						variant="outline"
					>
						<span className="truncate">
							{value === null
								? (placeholder ?? none ?? t("searchPlaceholder"))
								: (chosen.data?.display_name ?? "…")}
						</span>
						<ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
					</Button>
				)}
			</PopoverTrigger>
			<PopoverContent align="start" className={cn("p-0", children === undefined ? "w-(--anchor-width)" : "w-72")}>
				<Command shouldFilter={false}>
					<CommandInput onValueChange={setSearch} placeholder={t("searchPlaceholder")} value={search} />
					<CommandList>
						{found.isLoading || offered ? null : (
							<CommandEmpty>{t(mayMake && typed === "" ? "chooserEmpty" : "noEntities")}</CommandEmpty>
						)}
						<CommandGroup>
							{none === undefined || search ? null : (
								<CommandItem onSelect={() => choose(null, null)} value="none">
									<Check className={cn("mr-2 h-4 w-4", value === null ? "opacity-100" : "opacity-0")} />
									{none}
								</CommandItem>
							)}
							{contacts.map((contact) => (
								<CommandItem
									key={contact.id}
									onSelect={() => choose(contact.id, contact.display_name)}
									value={contact.id}
								>
									<Check className={cn("mr-2 h-4 w-4", value === contact.id ? "opacity-100" : "opacity-0")} />
									{contact.display_name}
								</CommandItem>
							))}
							{offered
								? (["organisation", "person"] as const)
										.filter((as) => type === undefined || type === as)
										.map((as) => (
											<CommandItem
												disabled={making}
												key={as}
												onSelect={() => void make(as)}
												value={`new ${as}`}
											>
												{as === "organisation" ? (
													<Building2 className="mr-2 h-4 w-4" />
												) : (
													<User className="mr-2 h-4 w-4" />
												)}
												<span className="truncate">{t(`chooserNew.${as}`, { name: typed })}</span>
											</CommandItem>
										))
								: null}
						</CommandGroup>
					</CommandList>
				</Command>
			</PopoverContent>
		</Popover>
	);
}
