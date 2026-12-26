import { ListChecks, Plus, TextQuote } from "lucide-react";
import { useTranslation } from "../../../platform/i18n.ts";
import { useAdding, useRows } from "../../../platform/lists.ts";
import { LiveText } from "../../../platform/live-text.tsx";
import { showsRecord } from "../../../platform/point.ts";
import { RemoveButton } from "../../../platform/remove-button.tsx";
import { Button } from "../../../ui-core/components/ui/button.tsx";
import { cn } from "../../../ui-core/utils.ts";
import { Rules, useRules } from "../brand/rules.tsx";
import { AddMenu, ROW, ROWS, Section, Usual } from "./section.tsx";

type PairsProps = {
	readonly entity: "fact" | "link" | "voice";
	readonly name: "label" | "title";
	readonly field: "value" | "url" | "text";
	/** Where its texts are. */
	readonly text: "facts" | "links" | "voice";
	/** Names offered to add. */
	readonly usual: readonly string[];
};

/** Facts and links: a name on the left, its words on the right. */
export function Pairs(props: PairsProps) {
	const { t } = useTranslation("organization");
	const adding = useAdding(props.entity);
	return (
		<Section hint={t(`${props.text}.hint`)} title={t(`${props.text}.title`)}>
			<PairRows {...props} adding={adding} />
		</Section>
	);
}

/** How the organization speaks, with its rules. */
export function Voice() {
	const { t } = useTranslation("organization");
	const adding = useAdding("voice");
	const rules = useRules("voice");
	return (
		<Section
			actions={
				<AddMenu
					things={[
						{
							label: t("voice.section"),
							icon: TextQuote,
							onAdd: () => void adding.add({ title: t("voice.new") }),
						},
						{ label: t("rules.text"), icon: ListChecks, onAdd: rules.addNew },
					]}
				/>
			}
			hint={t("voice.hint")}
			title={t("voice.title")}
		>
			<PairRows
				adding={adding}
				entity="voice"
				field="text"
				name="title"
				text="voice"
				usual={[t("voice.tone"), t("voice.audience"), t("voice.positioning"), t("voice.values")]}
			/>
			<Rules rules={rules} />
		</Section>
	);
}

function PairRows({
	entity,
	name,
	field,
	text,
	usual,
	adding: { fresh, add, remove },
}: PairsProps & { readonly adding: ReturnType<typeof useAdding> }) {
	const { t } = useTranslation("organization");
	const { rows } = useRows(entity);
	const open = usual.filter((one) => !rows.some((row) => row[name] === one));
	return (
		<div className="space-y-4">
			{rows.length === 0 ? null : (
				<div className={ROWS}>
					{rows.map((row) => (
						<div className={cn("group/one", ROW)} key={row.id} {...showsRecord(entity, row.id)}>
							<div className="flex min-w-0 items-start gap-1">
								<LiveText
									className="-ml-2 font-medium text-sm @xl:mt-0.5"
									entity={entity}
									field={name}
									fits={(value) => value.trim() !== ""}
									id={row.id}
									label={t(`${text}.name`)}
									value={String(row[name] ?? "")}
								/>
								<RemoveButton className="@xl:mt-1" onClick={() => void remove(row.id)} />
							</div>
							<LiveText
								autoFocus={row.id === fresh}
								className={cn("text-sm", entity === "voice" ? "min-h-16" : "min-h-8")}
								entity={entity}
								field={field}
								id={row.id}
								label={t(`${text}.value`)}
								long
								value={String(row[field] ?? "")}
							/>
						</div>
					))}
				</div>
			)}
			<div className="flex flex-wrap items-center gap-2">
				<Button onClick={() => void add({ [name]: t(`${text}.new`) })} size="sm" variant="outline">
					<Plus className="size-4" />
					{t(`${text}.add`)}
				</Button>
				<Usual names={open} onAdd={(one) => void add({ [name]: one })} />
			</div>
		</div>
	);
}
