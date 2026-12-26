import { Trash2 } from "lucide-react";
import { useTranslation } from "../../../platform/i18n.ts";
import { told, useRows } from "../../../platform/lists.ts";
import { LiveText } from "../../../platform/live-text.tsx";
import { showsRecord, useShownRecord } from "../../../platform/point.ts";
import { records } from "../../../platform/records.ts";
import { useNavigate, useParams } from "../../../platform/router.tsx";
import { Button } from "../../../ui-core/components/ui/button.tsx";
import { OrganizationPage } from "../components/organization-tabs.tsx";
import { TableGrid } from "../components/table-grid.tsx";

/** One table with what it is called and holds. */
export function TablePage() {
	const { t } = useTranslation("organization");
	const { id = "" } = useParams<{ id: string }>();
	useShownRecord("table", id);
	const navigate = useNavigate();
	const { rows: tables } = useRows("table");
	const table = tables.find((row) => row.id === id);
	const remove = async () => {
		if ((await told(records().change([{ entity: "table", id, remove: true }]))) !== undefined)
			navigate("/mdl/organization-data");
	};
	const title = String(table?.title ?? "");
	if (table === undefined) return <OrganizationPage tab="data">{null}</OrganizationPage>;
	return (
		<OrganizationPage tab="data">
			<div {...showsRecord("table", id)}>
				<TableGrid
					actions={
						<Button
							aria-label={t("data.remove")}
							onClick={() => void remove()}
							size="icon"
							title={t("data.remove")}
							variant="ghost"
						>
							<Trash2 className="size-4" />
						</Button>
					}
					head={
						<div className="min-w-60 flex-1">
							<LiveText
								className="font-heading font-semibold text-2xl tracking-tight"
								entity="table"
								field="title"
								fits={(value) => value.trim() !== ""}
								id={id}
								label={t("data.name")}
								value={title}
							/>
							<LiveText
								className="text-muted-foreground text-sm"
								entity="table"
								field="about"
								id={id}
								label={t("data.about")}
								value={String(table.about ?? "")}
							/>
						</div>
					}
					id={id}
					name={title}
					of="table_id"
				/>
			</div>
		</OrganizationPage>
	);
}
