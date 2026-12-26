import type { OfferBillingPlan, OfferListItem } from "../api.ts";
import { OfferBillingPlanCard } from "./offer-billing-plan.tsx";
import { OfferContractStatus } from "./offer-contract-status.tsx";
import { OfferPdfButtons } from "./offer-pdf-buttons.tsx";
import { OfferSummaryCard } from "./offer-summary-card.tsx";
import { OfferVersionHistory } from "./offer-version-history.tsx";

interface OfferAcceptedStateProps {
	blockCount: number;
	busy?: boolean;
	companyName: string;
	contactName?: string | null;
	gross: number;
	net: number;
	offer: OfferListItem;
	onMarkSigned: () => void;
	onOpenVersion: (id: string) => void;
	onSaveBillingPlan: (plan: OfferBillingPlan) => Promise<unknown>;
	onSaveContractNotes: (value: string) => void;
	onUploadContractFile: (fileName: string) => void;
	positionCount: number;
	versions: OfferListItem[];
}

export function OfferAcceptedState(props: OfferAcceptedStateProps) {
	return (
		<section className="w-full max-w-5xl space-y-4 p-page">
			<div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
				<div className="space-y-4">
					<OfferSummaryCard
						blockCount={props.blockCount}
						companyName={props.companyName}
						contactName={props.contactName}
						gross={props.gross}
						headerActions={
							<OfferPdfButtons
								fileName={`${props.offer.offer_number}.pdf`}
								offerId={props.offer.id}
								variant="inline"
							/>
						}
						net={props.net}
						offer={props.offer}
						positionCount={props.positionCount}
					/>
				</div>

				<div className="space-y-4">
					<OfferContractStatus
						busy={props.busy}
						fileName={props.offer.contract_file_path}
						notes={props.offer.contract_notes}
						onMarkSigned={props.onMarkSigned}
						onSaveNotes={props.onSaveContractNotes}
						onUploadFile={props.onUploadContractFile}
						signedAt={props.offer.contract_signed_at}
					/>
					<OfferBillingPlanCard
						currency={props.offer.currency || "EUR"}
						gross={props.gross}
						offerId={props.offer.id}
						onSave={props.onSaveBillingPlan}
						value={props.offer.billing_plan}
					/>
					<OfferVersionHistory
						currentId={props.offer.id}
						onOpenVersion={props.onOpenVersion}
						versions={props.versions}
					/>
				</div>
			</div>
		</section>
	);
}
