import { FolderInput, Link as LinkIcon, Plus } from "lucide-react";
import { useTranslation } from "../../../platform/i18n.ts";
import { recordsOf } from "../../../platform/records.ts";
import { useNavigate } from "../../../platform/router.tsx";
import { SettingsCard, SettingsSection } from "../../../ui-core/components/layout/doc-sidebar/doc-sidebar-settings.tsx";
import { Button } from "../../../ui-core/components/ui/button.tsx";
import { ContactChooser } from "../../contacts/components/contact-chooser.tsx";
import { useContactDetailQuery } from "../../contacts/queries.ts";

/** The project's client: a contact id plus its name as shown. */
export interface ProjectClientSelection {
	client_id: string | null;
	client_name: string | null;
}

/**
 * The client in the project's settings sidebar, laid out like an offer's
 * recipient card: the name with change and open-contact icons, then the
 * contact's address and email. Only with the contacts app.
 */
export function ProjectClientSettingsSection({
	clientId,
	clientName,
	onChange,
}: {
	clientId: string | null;
	clientName: string | null;
	/** Absent: the client is only read. */
	onChange?: (next: ProjectClientSelection) => void;
}) {
	const { t } = useTranslation("projects");
	const navigate = useNavigate();
	const { data: contact } = useContactDetailQuery(clientId);

	if (recordsOf("contacts") === undefined) {
		return null;
	}
	const name = contact?.display_name ?? clientName?.trim() ?? null;
	const place = [contact?.address_zip, contact?.address_city].filter(Boolean).join(" ");
	const addressLines = [contact?.address_street, [place, contact?.address_country].filter(Boolean).join(", ")].filter(
		(line): line is string => Boolean(line),
	);
	const reachLines = [contact?.email, contact?.phone].filter((line): line is string => Boolean(line));

	return (
		<SettingsSection
			description={t("detail.projectSettings.clientSectionDescription")}
			title={t("detail.projectSettings.clientSection")}
		>
			<SettingsCard className="p-4">
				{name ? (
					<div className="space-y-2 text-sm">
						<div className="flex items-start gap-1">
							<p className="min-w-0 flex-1 font-semibold text-foreground">{name}</p>
							<div className="-mt-1 -mr-1.5 flex shrink-0 gap-1">
								{onChange ? (
									<ContactChooser
										none={t("create.noClient")}
										onChange={(client_id, client_name) => onChange({ client_id, client_name })}
										value={clientId}
									>
										<Button
											aria-label={t("detail.clientInfo.change")}
											className="h-6 w-6"
											size="icon"
											title={t("detail.clientInfo.change")}
											variant="ghost"
										>
											<FolderInput className="h-3.5 w-3.5 text-muted-foreground" />
										</Button>
									</ContactChooser>
								) : null}
								{clientId ? (
									<Button
										aria-label={t("detail.clientInfo.viewInContacts")}
										className="h-6 w-6"
										onClick={() => navigate(`/mdl/contacts/${clientId}`)}
										size="icon"
										title={t("detail.clientInfo.viewInContacts")}
										variant="ghost"
									>
										<LinkIcon className="h-3.5 w-3.5 text-muted-foreground" />
									</Button>
								) : null}
							</div>
						</div>
						{addressLines.map((line) => (
							<p className="text-foreground" key={line}>
								{line}
							</p>
						))}
						{reachLines.length > 0 ? (
							<div className="space-y-1 border-border border-t pt-2">
								{reachLines.map((line) => (
									<p className="truncate text-foreground" key={line}>
										{line}
									</p>
								))}
							</div>
						) : null}
					</div>
				) : (
					<div className="flex items-center justify-between gap-3 text-sm">
						<span className="text-muted-foreground">{t("detail.clientInfo.empty")}</span>
						{onChange ? (
							<ContactChooser
								none={t("create.noClient")}
								onChange={(client_id, client_name) => onChange({ client_id, client_name })}
								value={clientId}
							>
								<Button className="shrink-0 gap-1" size="sm" variant="outline">
									<Plus className="h-3.5 w-3.5" />
									{t("detail.clientInfo.addLink")}
								</Button>
							</ContactChooser>
						) : null}
					</div>
				)}
			</SettingsCard>
		</SettingsSection>
	);
}
