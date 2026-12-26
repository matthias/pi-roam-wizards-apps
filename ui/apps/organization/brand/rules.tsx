import { Check, CircleAlert, Minus, Plus, X } from "lucide-react";
import { useTranslation } from "../../../platform/i18n.ts";
import { useAdding, useRows } from "../../../platform/lists.ts";
import { LiveText } from "../../../platform/live-text.tsx";
import { showsRecord } from "../../../platform/point.ts";
import { RemoveButton } from "../../../platform/remove-button.tsx";
import { Button } from "../../../ui-core/components/ui/button.tsx";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuTrigger,
} from "../../../ui-core/components/ui/dropdown-menu.tsx";
import { cn } from "../../../ui-core/utils.ts";

const MARKS = {
	do: [Check, "bg-moss/15 text-moss"],
	dont: [X, "bg-destructive/15 text-destructive"],
	important: [CircleAlert, "bg-primary/15 text-primary"],
	note: [Minus, "bg-muted text-muted-foreground"],
} as const;
type Mark = keyof typeof MARKS;

function Sign({ mark }: { readonly mark: Mark }) {
	const [Icon, tone] = MARKS[mark];
	return (
		<span className={cn("grid size-5 place-items-center rounded-full", tone)}>
			<Icon className="size-3" />
		</span>
	);
}

/** The rules for one part of the brand, and what adds one. */
export function useRules(about: "logo" | "color" | "type" | "voice") {
	const { t } = useTranslation("organization");
	const { rows } = useRows("rule", [{ field: "about", is: "equal", value: about }]);
	const { fresh, add, set, remove } = useAdding("rule");
	return { rows, fresh, set, remove, addNew: () => void add({ about, text: t("rules.new") }) };
}

/** The rules, one per row; nothing until there is one. */
export function Rules({ rules }: { readonly rules: ReturnType<typeof useRules> }) {
	const { t } = useTranslation("organization");
	const { rows, fresh, set, remove, addNew } = rules;
	if (rows.length === 0) return null;
	return (
		<div>
			<h3 className="font-medium text-sm">{t("rules.title")}</h3>
			<div className="mt-1.5">
				{rows.map((row) => {
					const mark = (row.mark ?? "note") as Mark;
					return (
						<div className="group/one flex items-start gap-1" key={row.id} {...showsRecord("rule", row.id)}>
							<DropdownMenu>
								<DropdownMenuTrigger asChild>
									<Button aria-label={t(`rules.${mark}`)} className="size-8" size="icon" variant="ghost">
										<Sign mark={mark} />
									</Button>
								</DropdownMenuTrigger>
								<DropdownMenuContent align="start">
									{(Object.keys(MARKS) as Mark[]).map((one) => (
										<DropdownMenuItem key={one} onClick={() => void set(row.id, { mark: one })}>
											<Sign mark={one} />
											{t(`rules.${one}`)}
										</DropdownMenuItem>
									))}
								</DropdownMenuContent>
							</DropdownMenu>
							<LiveText
								autoFocus={row.id === fresh}
								className="text-sm"
								entity="rule"
								field="text"
								fits={(value) => value.trim() !== ""}
								id={row.id}
								label={t("rules.text")}
								long
								value={String(row.text ?? "")}
							/>
							<RemoveButton onClick={() => void remove(row.id)} />
						</div>
					);
				})}
			</div>
			<button
				className="inline-flex items-center gap-1 text-muted-foreground text-sm transition-colors enabled:hover:text-foreground"
				onClick={addNew}
				type="button"
			>
				<span className="grid size-8 place-items-center">
					<Plus className="size-4" />
				</span>
				{t("rules.add")}
			</button>
		</div>
	);
}
