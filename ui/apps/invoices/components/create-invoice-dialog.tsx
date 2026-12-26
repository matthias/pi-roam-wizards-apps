import { useEffect, useState } from "react";
import { invoicesApp } from "../../../../plugins/invoices/app.ts";
import { useTranslation } from "../../../platform/i18n.ts";
import { type FieldValues, PlainFields } from "../../../platform/plain-fields.tsx";
import { isThere } from "../../../platform/records.ts";
import { Button } from "../../../ui-core/components/ui/button.tsx";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "../../../ui-core/components/ui/dialog.tsx";
import { Input } from "../../../ui-core/components/ui/input.tsx";
import { Label } from "../../../ui-core/components/ui/label.tsx";
import { ContactChooser } from "../../contacts/components/contact-chooser.tsx";

/** Whom an invoice is for, typed in where the place has no Contacts. */
export const RECIPIENT = [
	"recipient_name",
	"recipient_email",
	"recipient_street",
	"recipient_zip",
	"recipient_city",
	"recipient_country",
	"recipient_vat_id",
] as const;

export interface CreateInvoiceDialogProps {
	createError?: string | null;
	creating: boolean;
	onCreate: (input: { title: string; clientId: string | null; recipient: FieldValues }) => Promise<void>;
	onOpenChange: (open: boolean) => void;
	open: boolean;
}

export function CreateInvoiceDialog({ open, onOpenChange, creating, createError, onCreate }: CreateInvoiceDialogProps) {
	const { t } = useTranslation("invoices");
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
	const canSubmit = !(creating || isClientMissing);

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
					<DialogTitle>{t("createNewInvoice")}</DialogTitle>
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
								<Label htmlFor="create-invoice-client">{t("client")}</Label>
								<ContactChooser
									className={showErrors && isClientMissing ? "border-destructive" : undefined}
									disabled={creating}
									id="create-invoice-client"
									makes="client"
									onChange={setClientId}
									placeholder={t("selectClient")}
									value={clientId}
								/>
							</>
						) : (
							<PlainFields
								disabled={creating}
								entity={invoicesApp.entities.invoice!}
								fields={RECIPIENT}
								onChange={(name, value) => setRecipient((now) => ({ ...now, [name]: value }))}
								values={recipient}
							/>
						)}
						{showErrors && isClientMissing ? (
							<p className="text-destructive text-xs">{t("clientRequired")}</p>
						) : null}
					</div>

					<div className="space-y-2">
						<Label htmlFor="create-invoice-title">{t("invoiceTitle")}</Label>
						<Input
							disabled={creating}
							id="create-invoice-title"
							onChange={(event) => setTitle(event.target.value)}
							placeholder={t("invoiceTitlePlaceholder")}
							value={title}
						/>
					</div>

					{createError ? (
						<p className="text-destructive text-sm" role="alert">
							{createError}
						</p>
					) : null}

					<Button className="w-full" disabled={!canSubmit} type="submit">
						{creating ? t("creatingInvoice") : t("createInvoice")}
					</Button>
				</form>
			</DialogContent>
		</Dialog>
	);
}
