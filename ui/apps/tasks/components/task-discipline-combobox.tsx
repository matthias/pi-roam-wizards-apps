import { Tag } from "lucide-react";
import { useMemo } from "react";
import { useTranslation } from "../../../platform/i18n.ts";
import {
	Combobox,
	ComboboxContent,
	ComboboxEmpty,
	ComboboxInput,
	ComboboxItem,
	ComboboxList,
	ComboboxTrigger,
} from "../../../ui-core/components/ui/combobox.tsx";
import type { Discipline } from "../../commercial-settings/api.ts";
import { useDisciplinesQuery } from "../../commercial-settings/queries.ts";

interface TaskDisciplineComboboxProps {
	disabled?: boolean;
	onValueChange: (name: string) => void;
	triggerClassName: string;
	value: string;
}

export function TaskDisciplineCombobox({
	value,
	disabled,
	onValueChange,
	triggerClassName,
}: TaskDisciplineComboboxProps) {
	const { t } = useTranslation("tasks");
	const disciplinesQuery = useDisciplinesQuery();
	const catalog = disciplinesQuery.data ?? [];

	const items = useMemo(() => {
		if (value && !catalog.some((item) => item.name === value)) {
			return [{ name: value, short: "", rate: 0 }, ...catalog];
		}
		return catalog;
	}, [catalog, value]);

	const selected = items.find((item) => item.name === value) ?? null;

	if (disabled || disciplinesQuery.isError) {
		if (!value) {
			return null;
		}
		return (
			<span className={triggerClassName}>
				<Tag className="size-3! text-muted-foreground" />
				<span>{value}</span>
			</span>
		);
	}

	return (
		<Combobox
			autoHighlight
			isItemEqualToValue={(left, right) => left.name === right.name}
			items={items}
			itemToStringLabel={(item) => [item.name, item.short].filter((part) => part.trim()).join(" ")}
			onValueChange={(next) => {
				onValueChange(next?.name ?? "");
			}}
			value={selected}
		>
			<ComboboxTrigger className={triggerClassName} showIcon={false}>
				<Tag className="size-3! text-muted-foreground" />
				<span className={selected ? "" : "text-muted-foreground"}>
					{selected ? selected.name : t("detail.discipline")}
				</span>
			</ComboboxTrigger>
			<ComboboxContent align="start" className="min-w-56">
				<ComboboxInput
					className="w-[calc(100%-0.5rem)]"
					placeholder={t("detail.disciplinePlaceholder")}
					showClear={Boolean(selected)}
					showTrigger={false}
				/>
				<ComboboxEmpty>{t("detail.disciplineEmpty")}</ComboboxEmpty>
				<ComboboxList>
					{(item: Discipline) => (
						<ComboboxItem key={item.name} value={item}>
							<span className="flex min-w-0 flex-col gap-0.5">
								<span className="truncate">{item.name}</span>
								{item.short.trim() && item.short.trim() !== item.name ? (
									<span className="truncate text-muted-foreground text-xs">{item.short}</span>
								) : null}
							</span>
						</ComboboxItem>
					)}
				</ComboboxList>
			</ComboboxContent>
		</Combobox>
	);
}
