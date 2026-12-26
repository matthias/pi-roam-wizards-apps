import { ALargeSmall, CaseUpper, ListChecks, Type } from "lucide-react";
import { type CSSProperties, useEffect } from "react";
import type { PlainRow } from "../../../../kit/define.ts";
import { useTranslation } from "../../../platform/i18n.ts";
import { useAdding, useKeptFile, useRows } from "../../../platform/lists.ts";
import { LiveText } from "../../../platform/live-text.tsx";
import { showsField, showsRecord } from "../../../platform/point.ts";
import { RemoveButton } from "../../../platform/remove-button.tsx";
import { Button } from "../../../ui-core/components/ui/button.tsx";
import { NumberStepper } from "../../../ui-core/components/ui/number-stepper.tsx";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "../../../ui-core/components/ui/select.tsx";
import { cn } from "../../../ui-core/utils.ts";
import { AddMenu, Nothing, ROWS, Section, TILE } from "../components/section.tsx";
import { UploadButton } from "./files.tsx";
import { Rules, useRules } from "./rules.tsx";

const WEIGHTS = ["300", "400", "500", "600", "700", "800"];
const stack = (family: unknown) => `${JSON.stringify(String(family ?? ""))}, ui-sans-serif, system-ui, sans-serif`;
const weightsOf = (row: PlainRow) =>
	String(row.weights ?? "")
		.split(",")
		.filter(Boolean);

/** Lets the page draw a font from its file; without one it shows as this computer has it. */
function useFont(row: PlainRow) {
	const url = useKeptFile("font", row.id, "file", row.file);
	const family = String(row.family ?? "");
	useEffect(() => {
		if (url === undefined || family === "") return;
		const face = new FontFace(family, `url(${url})`, { weight: "100 900" });
		document.fonts.add(face);
		face.load().catch(() => {});
		return () => {
			document.fonts.delete(face);
		};
	}, [url, family]);
}

function FontCard({
	row,
	fresh,
	onSet,
	onRemove,
}: {
	readonly row: PlainRow;
	readonly fresh: boolean;
	readonly onSet: (values: Record<string, string>) => void;
	readonly onRemove: () => void;
}) {
	const { t } = useTranslation("organization");
	useFont(row);
	const weights = weightsOf(row);
	return (
		<div className={TILE} {...showsRecord("font", row.id)}>
			<div
				className="flex h-28 items-end justify-between gap-3 overflow-hidden border-border-soft border-b px-4 pb-3"
				style={{ fontFamily: stack(row.family) }}
			>
				<span className="text-6xl leading-none">Aa</span>
				<span className="truncate text-muted-foreground text-sm">ABCDEFG abcdefg 0123456789</span>
			</div>
			<div className="space-y-1 p-2">
				<LiveText
					autoFocus={fresh}
					className="font-medium text-sm"
					entity="font"
					field="family"
					fits={(value) => value.trim() !== ""}
					id={row.id}
					label={t("type.family")}
					value={String(row.family ?? "")}
				/>
				<LiveText
					className="text-muted-foreground text-xs"
					entity="font"
					field="role"
					id={row.id}
					label={t("usedFor")}
					value={String(row.role ?? "")}
				/>
				<div className="flex flex-wrap gap-1 px-2" {...showsField("weights")}>
					{WEIGHTS.map((weight) => {
						const on = weights.includes(weight);
						return (
							<button
								aria-pressed={on}
								className={cn(
									"h-6 rounded-full px-2 text-xs tabular-nums transition-colors",
									on
										? "bg-foreground text-background"
										: "bg-muted text-muted-foreground hover:text-foreground",
								)}
								key={weight}
								onClick={() =>
									onSet({
										weights: (on ? weights.filter((one) => one !== weight) : [...weights, weight])
											.sort()
											.join(","),
									})
								}
								style={{ fontFamily: stack(row.family), fontWeight: Number(weight) }}
								type="button"
							>
								{weight}
							</button>
						);
					})}
				</div>
				<LiveText
					className="text-muted-foreground text-xs"
					entity="font"
					field="license"
					id={row.id}
					label={t("type.license")}
					value={String(row.license ?? "")}
				/>
				<div className="flex items-center gap-2 px-2 pb-1 text-muted-foreground text-xs">
					<span className="min-w-0 flex-1 truncate">{String(row.file_title ?? t("type.noFile"))}</span>
					<UploadButton
						accept=".woff2,.woff,.ttf,.otf"
						label={t("type.file")}
						onKept={async (_file, { id }) => onSet({ file: id })}
					/>
				</div>
			</div>
			<RemoveButton className="absolute top-2 right-2 bg-card" onClick={onRemove} />
		</div>
	);
}

export function Typography({ sample }: { readonly sample: string }) {
	const { t } = useTranslation("organization");
	const { rows: fonts } = useRows("font");
	const { rows: styles } = useRows("text_style");
	const font = useAdding("font");
	const style = useAdding("text_style");
	const rules = useRules("type");
	return (
		<Section
			actions={
				<AddMenu
					things={[
						{ label: t("type.font"), icon: Type, onAdd: () => void font.add({ family: "Inter" }) },
						{
							label: t("type.style"),
							icon: ALargeSmall,
							onAdd: () => void style.add({ name: t("type.newStyle") }),
						},
						{ label: t("rules.text"), icon: ListChecks, onAdd: rules.addNew },
					]}
				/>
			}
			hint={t("type.hint")}
			title={t("type.title")}
		>
			{fonts.length + styles.length === 0 ? <Nothing>{t("type.empty")}</Nothing> : null}
			{fonts.length === 0 ? null : (
				<div className="grid grid-cols-[repeat(auto-fill,minmax(19rem,1fr))] gap-3">
					{fonts.map((row) => (
						<FontCard
							fresh={row.id === font.fresh}
							key={row.id}
							onRemove={() => void font.remove(row.id)}
							onSet={(values) => void font.set(row.id, values)}
							row={row}
						/>
					))}
				</div>
			)}
			{styles.length === 0 ? null : (
				<ul className={ROWS}>
					{styles.map((row) => {
						const of = fonts.find(({ id }) => id === row.font_id) ?? fonts[0];
						const look: CSSProperties = {
							fontFamily: stack(of?.family),
							fontWeight: Number(row.weight ?? 400),
							// Large ones are drawn smaller here; the numbers say what they are.
							fontSize: Math.min(Number(row.size ?? 16), 56),
							lineHeight: `${row.line_height ?? 140}%`,
							letterSpacing: `${Number(row.tracking ?? 0) / 100}em`,
							textTransform: row.uppercase ? "uppercase" : undefined,
						};
						const number = (field: string, unit: string, step: number, min: number, max: number) => (
							<div className="flex items-center gap-1 text-muted-foreground text-xs" {...showsField(field)}>
								<NumberStepper
									aria-label={t(`type.${field}`)}
									className="w-28"
									max={max}
									min={min}
									onChange={(value) => void style.set(row.id, { [field]: Number(value) })}
									step={step}
									value={Number(row[field] ?? 0)}
								/>
								{unit}
							</div>
						);
						return (
							<li
								className="group/one space-y-2 py-4 first:pt-0 last:pb-0"
								key={row.id}
								{...showsRecord("text_style", row.id)}
							>
								<div className="truncate" style={look}>
									{sample}
								</div>
								<div className="flex flex-wrap items-center gap-x-3 gap-y-2">
									<div className="-ml-2 w-36">
										<LiveText
											autoFocus={row.id === style.fresh}
											className="font-medium text-xs"
											entity="text_style"
											field="name"
											fits={(value) => value.trim() !== ""}
											id={row.id}
											label={t("type.styleName")}
											value={String(row.name ?? "")}
										/>
									</div>
									{fonts.length < 2 ? null : (
										<Select
											onValueChange={(value) => void style.set(row.id, { font_id: String(value) })}
											value={of?.id ?? ""}
										>
											<SelectTrigger className="h-8 text-xs">
												<SelectValue>{String(of?.family ?? "")}</SelectValue>
											</SelectTrigger>
											<SelectContent>
												{fonts.map((one) => (
													<SelectItem key={one.id} value={one.id}>
														{String(one.family)}
													</SelectItem>
												))}
											</SelectContent>
										</Select>
									)}
									{number("size", "px", 1, 6, 400)}
									{number("weight", "", 100, 100, 900)}
									{number("line_height", t("type.line"), 5, 50, 300)}
									{number("tracking", t("type.spacing"), 0.5, -20, 50)}
									<Button
										aria-label={t("type.uppercase")}
										aria-pressed={row.uppercase === true}
										className="size-8"
										onClick={() => void style.set(row.id, { uppercase: row.uppercase !== true })}
										size="icon"
										title={t("type.uppercase")}
										variant={row.uppercase ? "secondary" : "ghost"}
									>
										<CaseUpper className="size-4" />
									</Button>
									<RemoveButton className="ml-auto" onClick={() => void style.remove(row.id)} />
								</div>
							</li>
						);
					})}
				</ul>
			)}
			<Rules rules={rules} />
		</Section>
	);
}
