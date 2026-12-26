import type { ReactNode } from "react";
import { useTranslation } from "../../../platform/i18n.ts";
import { Input } from "../../../ui-core/components/ui/input.tsx";
import { ClientLine } from "../../contacts/components/client-line.tsx";
import { DocumentHeader } from "../../offers/components/document-header.tsx";
import type { InvoiceStatus } from "../api.ts";
import { InvoiceStatusStepper } from "./invoice-status-stepper.tsx";

interface InvoiceDocumentHeaderProps {
	clientId?: string | null;
	clientName?: string;
	/** The document below is scrolled. */
	collapsed?: boolean;
	/** Compact status (e.g. a badge) beside the title in the title row. */
	compactStatus?: ReactNode;
	isReadOnly?: boolean;
	onChangeClient?: ((id: string | null) => void) | undefined;
	onTitleBlur?: () => void;
	onTitleChange: (value: string) => void;
	status: InvoiceStatus;
	title: string;
	titlePlaceholder?: string;
}

/** The head of an invoice's page: recipient, editable title and status stepper. */
export function InvoiceDocumentHeader({
	clientId,
	clientName,
	collapsed = false,
	compactStatus,
	isReadOnly = false,
	onChangeClient,
	onTitleBlur,
	onTitleChange,
	status,
	title,
	titlePlaceholder,
}: InvoiceDocumentHeaderProps) {
	const { t } = useTranslation("invoices");

	return (
		<DocumentHeader collapsed={collapsed} compactStatus={compactStatus}>
			<ClientLine
				className="text-muted-foreground text-xs sm:text-sm"
				clientId={clientId}
				name={clientName}
				none={t("noClientSelected")}
				onChange={isReadOnly ? undefined : onChangeClient}
			/>

			<Input
				className="ui-in-place -mx-[9px] h-auto w-[calc(100%+18px)] px-2 py-0 font-heading font-semibold text-foreground text-xl tracking-tight disabled:opacity-100 md:text-2xl lg:text-3xl"
				disabled={isReadOnly}
				onBlur={onTitleBlur}
				onChange={(e) => onTitleChange(e.target.value)}
				placeholder={titlePlaceholder}
				value={title}
			/>

			<InvoiceStatusStepper status={status} />
		</DocumentHeader>
	);
}
