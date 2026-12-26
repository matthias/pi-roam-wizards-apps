import { Plus, Table2 } from "lucide-react";
import { useRef } from "react";
import { tableOf } from "../../../../logic/csv.ts";
import { useTranslation } from "../../../platform/i18n.ts";
import { titleOf, told, useRows } from "../../../platform/lists.ts";
import { showsRecord } from "../../../platform/point.ts";
import { records } from "../../../platform/records.ts";
import { Link, useNavigate } from "../../../platform/router.tsx";
import { Button } from "../../../ui-core/components/ui/button.tsx";
import { OrganizationPage } from "../components/organization-tabs.tsx";
import { Section } from "../components/section.tsx";

/** All tables, and the ways to a new one. */
export function DataPage() {
	const { t } = useTranslation("organization");
	const { rows, isLoading } = useRows("table");
	const navigate = useNavigate();
	const file = useRef<HTMLInputElement>(null);
	const make = async (title: string, columns: object[], cells: object[]) => {
		const made = await told(
			records().act("make_table", undefined, {
				title,
				columns: JSON.stringify(columns),
				rows: JSON.stringify(cells),
			}),
		);
		if (made !== undefined) navigate(`/mdl/organization-data/${made.id}`);
	};
	return (
		<OrganizationPage tab="data">
			<Section
				actions={
					<>
						<Button onClick={() => file.current?.click()} size="sm" variant="outline">
							{t("data.fromCsv")}
						</Button>
						<Button
							onClick={() =>
								void make(t("data.newTable"), [{ name: t("data.firstColumn"), type: "text" }], [{}, {}, {}])
							}
							size="sm"
						>
							<Plus className="size-3.5" />
							{t("data.table")}
						</Button>
					</>
				}
				bare
				hint={t("data.hint")}
				title={t("data.title")}
			>
				{rows.length === 0 ? (
					isLoading ? null : (
						<p className="ui-card-elevated p-8 text-center text-muted-foreground text-sm">{t("data.empty")}</p>
					)
				) : (
					<ul className="ui-card-elevated divide-y divide-border-soft overflow-hidden">
						{rows.map((row) => (
							<li key={row.id} {...showsRecord("table", row.id)}>
								<Link
									className="flex items-center gap-3 px-4 py-3 text-sm transition-colors hover:bg-muted"
									to={`/mdl/organization-data/${row.id}`}
								>
									<Table2 className="size-4 shrink-0 text-muted-foreground" />
									<span className="font-medium">{String(row.title)}</span>
									<span className="min-w-0 flex-1 truncate text-muted-foreground">
										{String(row.about ?? "")}
									</span>
								</Link>
							</li>
						))}
					</ul>
				)}
				<input
					accept=".csv,.tsv,.txt"
					aria-label={t("data.fromCsv")}
					className="hidden"
					onChange={async (event) => {
						const given = event.target.files?.[0];
						event.target.value = "";
						if (given === undefined) return;
						const table = tableOf(await textOf(given));
						await make(titleOf(given.name), table.columns, table.rows);
					}}
					ref={file}
					type="file"
				/>
			</Section>
		</OrganizationPage>
	);
}

/** Spreadsheets here still write Windows' own letters, not UTF-8. */
async function textOf(file: File): Promise<string> {
	const bytes = await file.arrayBuffer();
	try {
		return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
	} catch {
		return new TextDecoder("windows-1252").decode(bytes);
	}
}
