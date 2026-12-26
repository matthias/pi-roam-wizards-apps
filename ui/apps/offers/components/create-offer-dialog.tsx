import { useEffect, useState } from "react";
import { offersApp } from "../../../../plugins/offers/app.ts";
import { useTranslation } from "../../../platform/i18n.ts";
import { type FieldValues, PlainFields } from "../../../platform/plain-fields.tsx";
import { isThere } from "../../../platform/records.ts";
import { Button } from "../../../ui-core/components/ui/button.tsx";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "../../../ui-core/components/ui/dialog.tsx";
import { Input } from "../../../ui-core/components/ui/input.tsx";
import { Label } from "../../../ui-core/components/ui/label.tsx";
import { ContactChooser } from "../../contacts/components/contact-chooser.tsx";

/** Whom an offer is for, typed in where the place has no Contacts. */
export const RECIPIENT = ["recipient_name", "recipient_email", "recipient_address"] as const;

export interface CreateOfferDialogProps {
	createError?: string | null;
	createReady?: boolean;
	creating: boolean;
	nextOfferNumber: string | null;
	nextOfferNumberLoading: boolean;
	onCreate: (input: { title: string; clientId: string | null; recipient: FieldValues }) => Promise<void>;
	onOpenChange: (open: boolean) => void;
	open: boolean;
}

export function CreateOfferDialog({
	open,
	onOpenChange,
	creating,
	createError,
	createReady = true,
	nextOfferNumber,
	nextOfferNumberLoading,
	onCreate,
}: CreateOfferDialogProps) {
	const { t } = useTranslation("offers");
	const [title, setTitle] = useState("");
	const [clientId, setClientId] = useState<string | null>(null);
	const [recipient, setRecipient] = useState<FieldValues>({});
	const [showErrors, setShowErrors] = useState(false);
	const chooses = isThere("contacts");

	useEffect(() => {
		if (!open) {
			setTitle("");
			setClientId(null);
			setRecipient({});
			setShowErrors(false);
		}
	}, [open]);

	const isClientMissing = chooses ? clientId === null : !String(recipient.recipient_name ?? "").trim();
	const isTitleMissing = !title.trim();
	const canSubmit = createReady && !(creating || isTitleMissing || isClientMissing);

	const handleSubmit = async (event: { preventDefault: () => void }) => {
		event.preventDefault();
		setShowErrors(true);
		if (!canSubmit) {
			return;
		}
		await onCreate({ title: title.trim(), clientId, recipient });
	};

	return (
		<Dialog onOpenChange={onOpenChange} open={open}>
			<DialogContent className="sm:max-w-lg">
				<DialogHeader>
					<DialogTitle>{t("createNewOffer")}</DialogTitle>
					{(nextOfferNumberLoading || nextOfferNumber) && (
						<p className="font-mono text-muted-foreground text-sm">
							{t("offerNumber")}: {nextOfferNumberLoading ? "…" : (nextOfferNumber ?? "—")}
						</p>
					)}
				</DialogHeader>
				<form
					className="space-y-5"
					onSubmit={(event) => {
						handleSubmit(event);
					}}
				>
					<div className="space-y-2">
						{chooses ? (
							<>
								<Label htmlFor="create-offer-client">{t("client")}</Label>
								<ContactChooser
									className={showErrors && isClientMissing ? "border-destructive" : undefined}
									disabled={creating}
									id="create-offer-client"
									makes="client"
									onChange={setClientId}
									placeholder={t("selectClient")}
									value={clientId}
								/>
							</>
						) : (
							<PlainFields
								disabled={creating}
								entity={offersApp.entities.offer!}
								fields={RECIPIENT}
								onChange={(name, value) => setRecipient((now) => ({ ...now, [name]: value }))}
								values={recipient}
							/>
						)}
						{showErrors && isClientMissing ? (
							<p className="text-destructive text-xs">{t("clientRequired")}</p>
						) : null}
					</div>

					{createError ? (
						<p className="text-destructive text-sm" role="alert">
							{createError}
						</p>
					) : null}
					<div className="space-y-2">
						<Label htmlFor="create-offer-title">{t("offerTitle")}</Label>
						<Input
							className={showErrors && isTitleMissing ? "border-destructive" : undefined}
							disabled={creating}
							id="create-offer-title"
							onChange={(event) => setTitle(event.target.value)}
							placeholder={t("offerTitlePlaceholder")}
							value={title}
						/>
					</div>

					<Button className="w-full" disabled={!canSubmit} type="submit">
						{creating ? t("creatingOffer") : t("createOffer")}
					</Button>
				</form>
			</DialogContent>
		</Dialog>
	);
}
