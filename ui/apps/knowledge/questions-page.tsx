import { Plus } from "lucide-react";
import { useMemo } from "react";
import { useTranslation } from "../../platform/i18n.ts";
import { usePageConfig } from "../../platform/index.tsx";
import { useAdding, useRows } from "../../platform/lists.ts";
import { LiveText } from "../../platform/live-text.tsx";
import { showsRecord } from "../../platform/point.ts";
import { RemoveButton } from "../../platform/remove-button.tsx";
import { Button } from "../../ui-core/components/ui/button.tsx";
import { Section } from "../organization/components/section.tsx";
import { HOME, useTree } from "./data.ts";
import { Frame } from "./frame.tsx";

export function QuestionsPage() {
	const { t } = useTranslation("knowledge");
	usePageConfig({
		breadcrumbs: useMemo(() => [{ label: t("title"), to: HOME }, { label: t("questions.title") }], [t]),
	});
	const tree = useTree();
	const { rows } = useRows("question");
	const { fresh, add, remove } = useAdding("question");
	return (
		<Frame at="questions" tree={tree}>
			<Section
				actions={
					<Button onClick={() => void add({ question: t("questions.new") })} size="sm">
						<Plus className="size-3.5" />
						{t("questions.add")}
					</Button>
				}
				bare
				hint={t("questions.hint")}
				title={t("questions.title")}
			>
				{rows.map((row) => (
					<div
						className="group/one ui-card-elevated flex items-start gap-2 p-3"
						key={row.id}
						{...showsRecord("question", row.id)}
					>
						<div className="min-w-0 flex-1 space-y-1">
							<LiveText
								autoFocus={row.id === fresh}
								className="font-medium text-sm"
								entity="question"
								field="question"
								fits={(value) => value.trim() !== ""}
								id={row.id}
								label={t("questions.question")}
								value={String(row.question ?? "")}
							/>
							<LiveText
								className="text-sm"
								entity="question"
								field="answer"
								id={row.id}
								label={t("questions.answer")}
								long
								value={String(row.answer ?? "")}
							/>
						</div>
						<RemoveButton onClick={() => void remove(row.id)} />
					</div>
				))}
			</Section>
		</Frame>
	);
}
