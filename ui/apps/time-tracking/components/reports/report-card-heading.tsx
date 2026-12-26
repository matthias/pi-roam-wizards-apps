import { useTranslation } from "../../../../platform/i18n.ts";
import { cn } from "../../../../ui-core/utils.ts";
import { useOrganizationProfileSettingsQuery } from "../../../organization/queries.ts";
import { ReportDocumentNotes, ReportDocumentTitle } from "./report-document-title.tsx";
import { ReportMetadataInline } from "./report-metadata-inline.tsx";
import { ReportRecipientBlock } from "./report-recipient-block.tsx";
import { ReportSenderBlock } from "./report-sender-block.tsx";

export interface ReportCardHeadingProps {
	clientId?: string | null;
	clientLabels?: string[];
	notes: string;
	notesPlaceholder: string;
	onNotesChange: (notes: string) => void;
	onTitleChange: (title: string) => void;
	projectLabels?: string[];
	rangeLabel: string;
	recipientCustomInfo?: string;
	showClientAsRecipient?: boolean;
	showCompanyLetterhead?: boolean;
	showContactEmail?: boolean;
	showContactName?: boolean;
	title: string;
	titlePlaceholder: string;
}

/**
 * Offer-style letterhead, then title and notes, then the metadata row.
 */
export function ReportCardHeading({
	clientId,
	clientLabels = [],
	notes,
	notesPlaceholder,
	onNotesChange,
	onTitleChange,
	projectLabels = [],
	rangeLabel,
	recipientCustomInfo = "",
	showClientAsRecipient = true,
	showCompanyLetterhead = true,
	showContactEmail = true,
	showContactName = true,
	title,
	titlePlaceholder,
}: ReportCardHeadingProps) {
	const { t } = useTranslation("time-tracking");
	const companyProfileQuery = useOrganizationProfileSettingsQuery();

	const printTitle = title.trim() || t("reports.untitled");
	const showLetterhead = showClientAsRecipient || showCompanyLetterhead;

	return (
		<header className="time-tracking-report-heading mb-6 border-border border-b pb-4 print:mb-3 print:pb-2">
			{showLetterhead ? (
				<div
					className={cn(
						"time-tracking-report-letterhead grid items-start gap-8 md:gap-10",
						showCompanyLetterhead ? "grid-cols-2" : "grid-cols-1",
					)}
				>
					<div className="min-h-0">
						{showClientAsRecipient ? (
							<ReportRecipientBlock
								clientId={clientId}
								clientLabels={clientLabels}
								customInfo={recipientCustomInfo}
								showContactEmail={showContactEmail}
								showContactName={showContactName}
							/>
						) : null}
					</div>
					{showCompanyLetterhead ? <ReportSenderBlock companyProfile={companyProfileQuery.data ?? null} /> : null}
				</div>
			) : null}

			<div className={cn("time-tracking-report-title-block", showLetterhead && "mt-14 print:mt-8")}>
				<h1 className="time-tracking-report-heading-title hidden print:block">{printTitle}</h1>
				{notes.trim() ? (
					<p className="time-tracking-report-heading-notes hidden whitespace-pre-wrap print:block">
						{notes.trim()}
					</p>
				) : null}
				<div className="time-tracking-report-heading-edit space-y-1 print:hidden">
					<ReportDocumentTitle onChange={onTitleChange} placeholder={titlePlaceholder} value={title} />
					<ReportDocumentNotes onChange={onNotesChange} placeholder={notesPlaceholder} value={notes} />
				</div>
			</div>

			<ReportMetadataInline periodLabel={rangeLabel} projectLabels={projectLabels} />
		</header>
	);
}
