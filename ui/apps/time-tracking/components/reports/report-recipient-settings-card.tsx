import { Check, Eye, EyeOff, FolderInput, Link as LinkIcon, RefreshCw } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "../../../../platform/i18n.ts";
import { useNavigate } from "../../../../platform/router.tsx";
import { Button } from "../../../../ui-core/components/ui/button.tsx";
import { Textarea } from "../../../../ui-core/components/ui/textarea.tsx";
import { ContactChooser } from "../../../contacts/components/contact-chooser.tsx";

export interface ReportRecipientEntityDetails {
	address_city?: string | null;
	address_country?: string | null;
	address_street?: string | null;
	address_zip?: string | null;
	contact_name?: string | null;
	display_name?: string;
	email?: string | null;
	vat_id?: string | null;
}

interface ReportRecipientSettingsCardProps {
	canManageClient?: boolean;
	clientDetails: ReportRecipientEntityDetails;
	clientId?: string | null;
	customInfo: string;
	onChangeClient?: (id: string | null) => void;
	onCustomInfoChange: (value: string) => void;
	onRefreshClient?: () => Promise<void> | void;
	onToggleContactEmail: () => void;
	onToggleContactName: () => void;
	showContactEmail: boolean;
	showContactName: boolean;
}

export function ReportRecipientSettingsCard({
	clientDetails,
	clientId,
	showContactName,
	showContactEmail,
	customInfo,
	canManageClient = false,
	onChangeClient,
	onRefreshClient,
	onToggleContactName,
	onToggleContactEmail,
	onCustomInfoChange,
}: ReportRecipientSettingsCardProps) {
	const { t } = useTranslation("time-tracking");
	const navigate = useNavigate();
	const [refreshState, setRefreshState] = useState<"idle" | "loading" | "success">("idle");

	const handleRefreshClick = async () => {
		if (!onRefreshClient || refreshState === "loading") {
			return;
		}
		setRefreshState("loading");
		const startedAt = Date.now();
		try {
			await onRefreshClient();
		} finally {
			const elapsed = Date.now() - startedAt;
			if (elapsed < 1000) {
				await new Promise((resolve) => setTimeout(resolve, 1000 - elapsed));
			}
			setRefreshState("success");
			setTimeout(() => setRefreshState("idle"), 2000);
		}
	};

	const refreshIcon =
		refreshState === "loading" ? (
			<RefreshCw className="h-3.5 w-3.5 animate-spin text-muted-foreground" />
		) : refreshState === "success" ? (
			<Check className="h-3.5 w-3.5 text-green-600" />
		) : (
			<RefreshCw className="h-3.5 w-3.5 text-muted-foreground" />
		);

	return (
		<div className="ui-canvas-raised overflow-hidden rounded-lg bg-card p-4">
			<div className="space-y-2 text-sm">
				<div className="flex items-start gap-1">
					<p className="min-w-0 flex-1 font-semibold text-foreground">{clientDetails.display_name || "—"}</p>
					<div className="-mt-1 -mr-1.5 flex shrink-0 gap-1">
						{canManageClient && onChangeClient ? (
							<ContactChooser none={t("reports.noClient")} onChange={onChangeClient} value={clientId ?? null}>
								<Button
									aria-label={t("reports.changeClient")}
									className="h-6 w-6"
									size="icon"
									title={t("reports.changeClient")}
									type="button"
									variant="ghost"
								>
									<FolderInput className="h-3.5 w-3.5 text-muted-foreground" />
								</Button>
							</ContactChooser>
						) : null}
						{clientId && onRefreshClient ? (
							<Button
								className="h-6 w-6"
								disabled={refreshState === "loading"}
								onClick={() => {
									void handleRefreshClick();
								}}
								size="icon"
								title={t("reports.refreshFromClient")}
								type="button"
								variant="ghost"
							>
								{refreshIcon}
							</Button>
						) : null}
						{clientId ? (
							<Button
								className="h-6 w-6"
								onClick={() => navigate(`/mdl/contacts/${clientId}`)}
								size="icon"
								title={t("reports.viewClient")}
								type="button"
								variant="ghost"
							>
								<LinkIcon className="h-3.5 w-3.5 text-muted-foreground" />
							</Button>
						) : null}
					</div>
				</div>
				{clientDetails.address_street ? (
					<p className="whitespace-pre-line text-foreground">{clientDetails.address_street}</p>
				) : null}
				{clientDetails.address_zip || clientDetails.address_city || clientDetails.address_country ? (
					<p className="text-foreground">
						{[clientDetails.address_zip, clientDetails.address_city, clientDetails.address_country]
							.filter(Boolean)
							.join(", ")}
					</p>
				) : null}
				{clientDetails.vat_id ? <p className="text-foreground">UID {clientDetails.vat_id}</p> : null}

				{clientDetails.contact_name ? (
					<div className="border-border border-t pt-2">
						<div className="flex items-center justify-between">
							<p className={showContactName ? "text-foreground" : "text-muted-foreground/50"}>
								{clientDetails.contact_name}
							</p>
							<Button
								className="h-6 w-6 shrink-0"
								onClick={onToggleContactName}
								size="icon"
								type="button"
								variant="ghost"
							>
								{showContactName ? (
									<Eye className="h-3.5 w-3.5 text-muted-foreground" />
								) : (
									<EyeOff className="h-3.5 w-3.5 text-muted-foreground" />
								)}
							</Button>
						</div>
					</div>
				) : null}

				{clientDetails.email ? (
					<div className="flex items-center justify-between border-border border-t pt-2">
						<p className={showContactEmail ? "text-foreground" : "text-muted-foreground/50"}>
							{clientDetails.email}
						</p>
						<Button
							className="h-6 w-6 shrink-0"
							onClick={onToggleContactEmail}
							size="icon"
							type="button"
							variant="ghost"
						>
							{showContactEmail ? (
								<Eye className="h-3.5 w-3.5 text-muted-foreground" />
							) : (
								<EyeOff className="h-3.5 w-3.5 text-muted-foreground" />
							)}
						</Button>
					</div>
				) : null}

				<div className="border-border border-t pt-2">
					<Textarea
						className="-mx-[13px] min-h-[60px] w-[calc(100%+26px)] resize-none text-sm"
						onChange={(e) => onCustomInfoChange(e.target.value)}
						placeholder={t("reports.recipientCustomInfoPlaceholder")}
						rows={2}
						value={customInfo}
					/>
				</div>
			</div>
		</div>
	);
}
