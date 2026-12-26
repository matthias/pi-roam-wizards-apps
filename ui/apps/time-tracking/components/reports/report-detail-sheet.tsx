import { useTranslation } from "../../../../platform/i18n.ts";
import { Button } from "../../../../ui-core/components/ui/button.tsx";
import type { TimeEntry, TimeEntrySummarizeGroup } from "../../api.ts";
import type { ReportBuilderState } from "../../lib/report-url-state.ts";
import { ReportCardHeading } from "./report-card-heading.tsx";
import { ReportEntriesTable } from "./report-entries-table.tsx";
import { ReportGroupedTable } from "./report-grouped-table.tsx";

export interface ReportDetailSheetProps {
	clientByProjectId: Map<string, string | null>;
	entries: TimeEntry[];
	entriesError: boolean;
	entriesFetching: boolean;
	entriesLoading: boolean;
	entriesPage: number;
	entriesPageSize: number;
	entriesTotalCount: number;
	entriesTotalHours: number;
	groupSummaries: Map<string, string>;
	groups: TimeEntrySummarizeGroup[];
	groupsError: boolean;
	groupsLoading: boolean;
	groupsTotalHours: number;
	onEntriesPageChange: (page: number) => void;
	onNotesChange: (notes: string) => void;
	onTitleChange: (title: string) => void;
	phaseTitles: Map<string, string>;
	projectTitles: Map<string, string>;
	rangeLabel: string;
	selectedClientLabels: string[];
	selectedProjectLabels: string[];
	state: ReportBuilderState;
	taskTitles: Map<string, string>;
	userNames: Map<string, string>;
}

export function ReportDetailSheet({
	state,
	rangeLabel,
	selectedClientLabels,
	selectedProjectLabels,
	onNotesChange,
	onTitleChange,
	entries,
	entriesError,
	entriesLoading,
	entriesFetching,
	entriesPage,
	entriesPageSize,
	entriesTotalCount,
	entriesTotalHours,
	onEntriesPageChange,
	clientByProjectId,
	projectTitles,
	phaseTitles,
	taskTitles,
	userNames,
	groups,
	groupsError,
	groupsLoading,
	groupsTotalHours,
	groupSummaries,
}: ReportDetailSheetProps) {
	const { t, i18n } = useTranslation("time-tracking");
	const totalPages = Math.max(1, Math.ceil(entriesTotalCount / entriesPageSize));

	return (
		<div className="time-tracking-report-sheet rounded-lg bg-card p-4 sm:p-6">
			<ReportCardHeading
				clientId={state.recipient_client_id}
				clientLabels={selectedClientLabels}
				notes={state.notes}
				notesPlaceholder={t("reports.notesPlaceholder")}
				onNotesChange={onNotesChange}
				onTitleChange={onTitleChange}
				projectLabels={selectedProjectLabels}
				rangeLabel={rangeLabel}
				recipientCustomInfo={state.recipient_custom_info}
				showClientAsRecipient={state.show_client_as_recipient}
				showCompanyLetterhead={state.show_company_letterhead}
				showContactEmail={state.show_contact_email}
				showContactName={state.show_contact_name}
				title={state.title}
				titlePlaceholder={t("reports.titlePlaceholder")}
			/>
			{state.report_type === "entries" ? (
				entriesError ? (
					<p className="text-destructive text-sm print:text-black">{t("reports.loadFailed")}</p>
				) : (
					<div className="space-y-3">
						<ReportEntriesTable
							clientByProjectId={clientByProjectId}
							entries={entries}
							groupBy={state.group_by}
							isLoading={entriesLoading}
							locale={i18n.language}
							phaseTitles={phaseTitles}
							projectTitles={projectTitles}
							showDescription={state.show_description}
							tableBreak={state.table_break}
							taskTitles={taskTitles}
							totalCount={entriesTotalCount}
							totalHours={entriesTotalHours}
							userNames={userNames}
						/>
						{entriesTotalCount > entriesPageSize ? (
							<div className="flex items-center justify-between print:hidden">
								<Button
									disabled={entriesPage <= 1 || entriesFetching}
									onClick={() => onEntriesPageChange(Math.max(1, entriesPage - 1))}
									size="sm"
									type="button"
									variant="outline"
								>
									{t("reports.list.previous")}
								</Button>
								<span className="text-muted-foreground text-xs">
									{t("reports.list.pageOf", {
										page: entriesPage,
										totalPages,
									})}
								</span>
								<Button
									disabled={entriesPage * entriesPageSize >= entriesTotalCount || entriesFetching}
									onClick={() => onEntriesPageChange(entriesPage + 1)}
									size="sm"
									type="button"
									variant="outline"
								>
									{t("reports.list.next")}
								</Button>
							</div>
						) : null}
					</div>
				)
			) : groupsError ? (
				<p className="text-destructive text-sm print:text-black">{t("reports.loadFailed")}</p>
			) : (
				<ReportGroupedTable
					groupBy={state.group_by}
					groups={groups}
					isLoading={groupsLoading}
					showDescriptionSummary={state.show_description_summary}
					summaries={groupSummaries}
					tableBreak={state.table_break}
					totalHours={groupsTotalHours}
					userNames={userNames}
				/>
			)}
		</div>
	);
}
