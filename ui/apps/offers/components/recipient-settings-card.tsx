import { Check, Eye, EyeOff, FolderInput, Link as LinkIcon, RefreshCw } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "../../../platform/i18n.ts";
import { useNavigate } from "../../../platform/router.tsx";
import { Button } from "../../../ui-core/components/ui/button.tsx";
import { Textarea } from "../../../ui-core/components/ui/textarea.tsx";
import { ContactChooser } from "../../contacts/components/contact-chooser.tsx";

interface EntityDetails {
	address?: string | null;
	contact_name?: string | null;
	display_name?: string;
	email?: string | null;
	vat_id?: string | null;
}

interface RecipientSettingsCardProps {
	clientDetails: EntityDetails;
	clientId?: string | null;
	customInfo: string;
	onChangeClient?: ((id: string | null) => void) | undefined;
	onCustomInfoChange: (value: string) => void;
	onRefreshClient?: () => Promise<void> | void;
	onToggleContactEmail: () => void;
	onToggleContactName: () => void;
	showContactEmail: boolean;
	showContactName: boolean;
}

export function RecipientSettingsCard({
	clientDetails,
	clientId,
	showContactName,
	showContactEmail,
	customInfo,
	onChangeClient,
	onRefreshClient,
	onToggleContactName,
	onToggleContactEmail,
	onCustomInfoChange,
}: RecipientSettingsCardProps) {
	const { t } = useTranslation("offers");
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

	const getRefreshButtonIcon = (state: "idle" | "loading" | "success") => {
		if (state === "loading") {
			return <RefreshCw className="h-3.5 w-3.5 animate-spin text-muted-foreground" />;
		}
		if (state === "success") {
			return <Check className="h-3.5 w-3.5 text-green-600" />;
		}
		return <RefreshCw className="h-3.5 w-3.5 text-muted-foreground" />;
	};

	return (
		<div className="ui-card-raised overflow-hidden p-4">
			<div className="space-y-2 text-sm">
				<div className="flex items-start gap-1">
					<p className="min-w-0 flex-1 font-semibold text-foreground">{clientDetails.display_name || "—"}</p>
					<div className="-mt-1 -mr-1.5 flex shrink-0 gap-1">
						{onChangeClient ? (
							<ContactChooser none={t("noClient")} onChange={onChangeClient} value={clientId ?? null}>
								<Button
									aria-label={t("changeClient")}
									className="h-6 w-6"
									size="icon"
									title={t("changeClient")}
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
									handleRefreshClick();
								}}
								size="icon"
								title={t("refreshFromClient")}
								variant="ghost"
							>
								{getRefreshButtonIcon(refreshState)}
							</Button>
						) : null}
						{clientId ? (
							<Button
								className="h-6 w-6"
								onClick={() => navigate(`/mdl/contacts/${clientId}`)}
								size="icon"
								title={t("viewClient")}
								variant="ghost"
							>
								<LinkIcon className="h-3.5 w-3.5 text-muted-foreground" />
							</Button>
						) : null}
					</div>
				</div>
				{clientDetails.address ? (
					<p className="whitespace-pre-line text-foreground">{clientDetails.address}</p>
				) : null}
				{clientDetails.vat_id && <p className="text-foreground">UID {clientDetails.vat_id}</p>}

				{clientDetails.contact_name && (
					<div className="border-border border-t pt-2">
						<div className="flex items-center justify-between">
							<p className={showContactName ? "text-foreground" : "text-muted-foreground/50"}>
								{clientDetails.contact_name}
							</p>
							<Button className="h-6 w-6 shrink-0" onClick={onToggleContactName} size="icon" variant="ghost">
								{showContactName ? (
									<Eye className="h-3.5 w-3.5 text-muted-foreground" />
								) : (
									<EyeOff className="h-3.5 w-3.5 text-muted-foreground" />
								)}
							</Button>
						</div>
					</div>
				)}

				{clientDetails.email && (
					<div className="flex items-center justify-between border-border border-t pt-2">
						<p className={showContactEmail ? "text-foreground" : "text-muted-foreground/50"}>
							{clientDetails.email}
						</p>
						<Button className="h-6 w-6 shrink-0" onClick={onToggleContactEmail} size="icon" variant="ghost">
							{showContactEmail ? (
								<Eye className="h-3.5 w-3.5 text-muted-foreground" />
							) : (
								<EyeOff className="h-3.5 w-3.5 text-muted-foreground" />
							)}
						</Button>
					</div>
				)}

				<div className="border-border border-t pt-2">
					<Textarea
						className="-mx-[13px] min-h-[60px] w-[calc(100%+26px)] resize-none text-sm"
						onChange={(e) => onCustomInfoChange(e.target.value)}
						placeholder={t("recipientCustomInfoPlaceholder")}
						rows={2}
						value={customInfo}
					/>
				</div>
			</div>
		</div>
	);
}
