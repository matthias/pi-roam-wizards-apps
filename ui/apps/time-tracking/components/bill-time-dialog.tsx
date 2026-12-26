import { endOfMonth, format, startOfMonth } from "date-fns";
import { useMemo, useState } from "react";
import { useTranslation } from "../../../platform/i18n.ts";
import { useMutation } from "../../../platform/query.ts";
import { useNavigate } from "../../../platform/router.tsx";
import { Button } from "../../../ui-core/components/ui/button.tsx";
import { DatePicker } from "../../../ui-core/components/ui/date-picker.tsx";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "../../../ui-core/components/ui/dialog.tsx";
import { Label } from "../../../ui-core/components/ui/label.tsx";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "../../../ui-core/components/ui/select.tsx";
import { billTime, type ProjectOption } from "../api.ts";

const ALL = "all";
const iso = (date: Date) => format(date, "yyyy-MM-dd");

/** Asks whose open time goes on an invoice, and opens the draft. */
export function BillTimeDialog({
	projects,
	month,
	onClose,
}: {
	projects: ProjectOption[];
	/** A day of the month to bill. */
	month: Date;
	onClose: () => void;
}) {
	const { t } = useTranslation("time-tracking");
	const navigate = useNavigate();
	const clients = useMemo(
		() =>
			[
				...new Map(
					projects.flatMap(({ client_id, client_name }) => (client_id ? [[client_id, client_name ?? "–"]] : [])),
				),
			].sort(([, a], [, b]) => a.localeCompare(b)),
		[projects],
	);
	const [client, setClient] = useState("");
	const [project, setProject] = useState(ALL);
	const [from, setFrom] = useState(iso(startOfMonth(month)));
	const [to, setTo] = useState(iso(endOfMonth(month)));
	const bill = useMutation({
		mutationFn: () => billTime({ client, from, to, ...(project === ALL ? {} : { project }) }),
		onSuccess: (id) => {
			onClose();
			navigate(`/mdl/invoices/${id}`);
		},
	});
	const own = projects.filter(({ client_id }) => client_id === client);

	return (
		<Dialog onOpenChange={(open) => !open && onClose()} open>
			<DialogContent className="sm:max-w-lg">
				<DialogHeader>
					<DialogTitle>{t("bill.title")}</DialogTitle>
					<DialogDescription>{t("bill.description")}</DialogDescription>
				</DialogHeader>
				<div className="space-y-4">
					<div className="space-y-1.5">
						<Label htmlFor="bill-client">{t("bill.client")}</Label>
						<Select
							onValueChange={(id) => {
								setClient(id);
								setProject(ALL);
							}}
							value={client}
						>
							<SelectTrigger className="w-full" id="bill-client">
								<SelectValue placeholder={t("bill.chooseClient")} />
							</SelectTrigger>
							<SelectContent>
								{clients.map(([id, name]) => (
									<SelectItem key={id} value={id}>
										{name}
									</SelectItem>
								))}
							</SelectContent>
						</Select>
					</div>
					{own.length > 1 ? (
						<div className="space-y-1.5">
							<Label htmlFor="bill-project">{t("project")}</Label>
							<Select onValueChange={setProject} value={project}>
								<SelectTrigger className="w-full" id="bill-project">
									<SelectValue />
								</SelectTrigger>
								<SelectContent>
									<SelectItem value={ALL}>{t("bill.allProjects")}</SelectItem>
									{own.map(({ id, title }) => (
										<SelectItem key={id} value={id}>
											{title}
										</SelectItem>
									))}
								</SelectContent>
							</Select>
						</div>
					) : null}
					<div className="grid grid-cols-2 gap-3 [&>*]:min-w-0">
						{(
							[
								["bill.from", from, setFrom],
								["bill.to", to, setTo],
							] as const
						).map(([label, value, set]) => (
							<div className="space-y-1.5" key={label}>
								<Label>{t(label)}</Label>
								<DatePicker className="w-full" onChange={(date) => date && set(date)} value={value} />
							</div>
						))}
					</div>
					{bill.error ? <p className="text-destructive text-sm">{bill.error.message}</p> : null}
				</div>
				<DialogFooter>
					<Button onClick={onClose} type="button" variant="outline">
						{t("bill.cancel")}
					</Button>
					<Button disabled={client === "" || bill.isPending} onClick={() => bill.mutate()} type="button">
						{t("bill.create")}
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}
