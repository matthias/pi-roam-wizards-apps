import { useQuery, useQueryClient } from "../../../platform/query.ts";
import { getReportContact } from "../api.ts";

const REPORT_RECIPIENT_QUERY_KEY = ["time-tracking", "report-recipient"] as const;

/** Whom a report is for: the contact chosen, or the one client its filter names. */
export function useReportRecipientContact(input: { clientId?: string | null; clientLabels: string[] }) {
	const queryClient = useQueryClient();
	const id = input.clientId?.trim() || undefined;
	const name = input.clientLabels.length === 1 ? input.clientLabels[0] : undefined;
	const query = useQuery({
		enabled: Boolean(id || name),
		queryFn: ({ signal }) => getReportContact({ id, name }, signal),
		queryKey: [...REPORT_RECIPIENT_QUERY_KEY, id ?? name],
	});
	const refresh = () => queryClient.invalidateQueries({ queryKey: REPORT_RECIPIENT_QUERY_KEY });
	return { ...query, refresh };
}
