import { ExternalLink, Plus } from "lucide-react";
import type { PlainRow } from "../../../../kit/define.ts";
import { contactsApp } from "../../../../plugins/contacts/app.ts";
import { isEditable } from "../../../platform/editable.tsx";
import { language, useTranslation } from "../../../platform/i18n.ts";
import { useAdding, useRows } from "../../../platform/lists.ts";
import { LiveText } from "../../../platform/live-text.tsx";
import { showsRecord } from "../../../platform/point.ts";
import { RemoveButton } from "../../../platform/remove-button.tsx";
import { Button } from "../../../ui-core/components/ui/button.tsx";
import type { ContactListItem } from "../src/schema/types.ts";

const KINDS = ["email", "phone"] as const;

const called = (kind: string): string => {
	const { kind: field } = contactsApp.entities.channel!.fields;
	return field?.type === "choice" ? (field.options[kind]?.[language()] ?? kind) : kind;
};

/** The other e-mails and phones of a contact, each with what it is for. */
export function ContactChannels({
	contact,
	fits,
	leads,
}: {
	contact: ContactListItem;
	fits: Readonly<Record<string, (text: string) => boolean>>;
	leads: (kind: string, value: string) => string | undefined;
}) {
	const { t } = useTranslation("contacts");
	const { rows } = useRows("channel", [{ field: "contact_id", is: "equal", value: contact.id }]);
	const { add, fresh, remove } = useAdding("channel");
	const writes = isEditable("contacts");
	const shown = KINDS.flatMap((kind) => rows.filter((row) => row.kind === kind && (writes || row.value)));
	if (!writes && shown.length === 0) return null;
	return (
		<div className="@container">
			{shown.map((row: PlainRow) => {
				const value = String(row.value ?? "");
				const kind = String(row.kind);
				const to = value === "" ? undefined : leads(kind, value);
				return (
					<div
						className="group/one grid grid-cols-[6.5rem_minmax(0,1fr)] items-center gap-x-2 @sm:grid-cols-[8.5rem_minmax(0,1fr)]"
						key={row.id}
						{...showsRecord("channel", row.id)}
					>
						<div className="min-w-0">
							<LiveText
								className="-ml-[9px] text-muted-foreground text-sm"
								entity="channel"
								field="label"
								id={row.id}
								label={t("channels.label")}
								placeholder={called(kind)}
								value={row.label as string | null}
							/>
						</div>
						<div className="flex min-w-0 items-center gap-x-1">
							<LiveText
								autoFocus={row.id === fresh}
								className="text-sm"
								entity="channel"
								field="value"
								id={row.id}
								label={called(kind)}
								placeholder="–"
								value={value}
								{...(fits[kind] === undefined ? {} : { fits: fits[kind] })}
							/>
							{to === undefined ? null : (
								<a
									aria-label={value}
									className="rounded-sm p-1.5 text-muted-foreground opacity-0 hover:text-foreground focus-visible:opacity-100 group-hover/one:opacity-100 pointer-coarse:opacity-100"
									href={to}
									rel="noopener noreferrer"
									target="_blank"
								>
									<ExternalLink className="size-3.5" />
								</a>
							)}
							{writes ? <RemoveButton onClick={() => void remove(row.id)} /> : null}
						</div>
					</div>
				);
			})}
			{writes ? (
				<div className="-ml-2 flex flex-wrap pt-1">
					{KINDS.map((kind) => (
						<Button
							className="h-7 gap-1 px-2 font-normal text-muted-foreground text-xs"
							key={kind}
							onClick={() => void add({ contact_id: contact.id, kind })}
							size="sm"
							variant="ghost"
						>
							<Plus className="size-3" />
							{t(`channels.add.${kind}`)}
						</Button>
					))}
				</div>
			) : null}
		</div>
	);
}
