import { Blend, FolderInput, FolderPlus, ListChecks, Palette, Plus, Star } from "lucide-react";
import { useEffect, useState } from "react";
import type { PlainRow } from "../../../../kit/define.ts";
import { useTranslation } from "../../../platform/i18n.ts";
import { told, useAdding, useRows } from "../../../platform/lists.ts";
import { InPlaceText, LiveText } from "../../../platform/live-text.tsx";
import { showsField, showsRecord } from "../../../platform/point.ts";
import { records } from "../../../platform/records.ts";
import { RemoveButton } from "../../../platform/remove-button.tsx";
import { Badge } from "../../../ui-core/components/ui/badge.tsx";
import { Button } from "../../../ui-core/components/ui/button.tsx";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuTrigger,
} from "../../../ui-core/components/ui/dropdown-menu.tsx";
import { AddMenu, Nothing, Section, TILE } from "../components/section.tsx";
import { Rules, useRules } from "./rules.tsx";

const HEX = /^#[0-9a-f]{6}$/i;
/** Shows while the pointer is over its colour. */
const ON_HOVER =
	"size-7 text-muted-foreground opacity-0 transition-opacity focus-visible:opacity-100 group-hover/one:opacity-100 pointer-coarse:opacity-100 data-popup-open:opacity-100";
const paletteOf = (row: PlainRow) => String(row.palette ?? "");

export function Colors() {
	const { t } = useTranslation("organization");
	const { rows } = useRows("color");
	const color = useAdding("color");
	const { rows: gradients } = useRows("gradient");
	const gradient = useAdding("gradient");
	const rules = useRules("color");
	const palettes = [...new Set(rows.map(paletteOf))].sort((a, b) => a.localeCompare(b));
	const accent = rows.find((row) => !row.palette)?.id;
	const first = Math.min(0, ...rows.map((row) => Number(row.order_index ?? 0)));
	const freshName = () => {
		for (let at = 1; ; at++) {
			const name = at === 1 ? t("colors.newPalette") : `${t("colors.newPalette")} ${at}`;
			if (!palettes.includes(name)) return name;
		}
	};
	const one = (at: number, other: string) => String(rows[at]?.value ?? other);
	return (
		<Section
			actions={
				<AddMenu
					things={[
						{ label: t("colors.color"), icon: Palette, onAdd: () => void color.add({ value: "#888888" }) },
						{
							label: t("colors.palette"),
							icon: FolderPlus,
							onAdd: () => void color.add({ value: "#888888", palette: freshName() }),
						},
						{
							label: t("colors.gradient"),
							icon: Blend,
							onAdd: () =>
								void gradient.add({
									css: `linear-gradient(90deg, ${one(0, "#4b73ff")} 0%, ${one(1, "#ff6d1b")} 100%)`,
								}),
						},
						{ label: t("rules.text"), icon: ListChecks, onAdd: rules.addNew },
					]}
				/>
			}
			hint={t("colors.hint")}
			title={t("colors.title")}
		>
			{rows.length + gradients.length === 0 ? <Nothing>{t("colors.empty")}</Nothing> : null}
			{palettes.map((palette) => {
				const own = rows.filter((row) => paletteOf(row) === palette);
				return (
					// By its first colour: a palette that is renamed stays the same one on the page.
					<div className="space-y-2" key={own[0]?.id}>
						{palette === "" ? null : <PaletteName name={palette} rows={own} />}
						<div className="space-y-1">
							{own.map((row) => (
								<ColorRow
									fresh={row.id === color.fresh}
									isAccent={row.id === accent}
									key={row.id}
									onFirst={() => void color.set(row.id, { order_index: first - 1 })}
									onMove={(to) => void color.set(row.id, { palette: to ?? freshName() })}
									onRemove={() => void color.remove(row.id)}
									onValue={(value) => void color.set(row.id, { value })}
									palettes={palettes}
									row={row}
								/>
							))}
						</div>
						<button
							className="inline-flex items-center gap-2 text-muted-foreground text-sm transition-colors enabled:hover:text-foreground"
							onClick={() => void color.add({ value: "#888888", palette })}
							type="button"
						>
							<span className="grid size-9 place-items-center rounded-lg border border-input border-dashed">
								<Plus className="size-4" />
							</span>
							{t("colors.color")}
						</button>
					</div>
				);
			})}
			{gradients.length === 0 ? null : (
				<div className="space-y-3">
					<h3 className="font-medium text-sm">{t("colors.gradients")}</h3>
					<div className="grid grid-cols-[repeat(auto-fill,minmax(15rem,1fr))] gap-3">
						{gradients.map((row) => (
							<GradientTile
								fresh={row.id === gradient.fresh}
								key={row.id}
								onRemove={() => void gradient.remove(row.id)}
								row={row}
							/>
						))}
					</div>
				</div>
			)}
			<Rules rules={rules} />
		</Section>
	);
}

/** A palette is only a name its colours share: renaming it writes them all. */
function PaletteName({ name, rows }: { readonly name: string; readonly rows: readonly PlainRow[] }) {
	const { t } = useTranslation("organization");
	const [typed, setTyped] = useState(name);
	useEffect(() => setTyped(name), [name]);
	return (
		<InPlaceText
			className="-ml-2 max-w-sm font-medium text-sm"
			field="palette"
			label={t("colors.paletteName")}
			onBlur={() => {
				const next = typed.trim();
				if (next === "") setTyped(name);
				else if (next !== name)
					void told(records().change(rows.map(({ id }) => ({ entity: "color", id, set: { palette: next } }))));
			}}
			onChange={setTyped}
			value={typed}
		/>
	);
}

function ColorRow({
	row,
	palettes,
	isAccent,
	fresh,
	onValue,
	onFirst,
	onMove,
	onRemove,
}: {
	readonly row: PlainRow;
	readonly palettes: readonly string[];
	readonly isAccent: boolean;
	readonly fresh: boolean;
	readonly onValue: (value: string) => void;
	readonly onFirst: () => void;
	/** Into a palette, out of all with "", into a new one without a name. */
	readonly onMove: (palette?: string) => void;
	readonly onRemove: () => void;
}) {
	const { t } = useTranslation("organization");
	const others = ["", ...palettes.filter(Boolean)].filter((one) => one !== paletteOf(row));
	return (
		<div className="group/one flex items-center gap-2" {...showsRecord("color", row.id)}>
			<label
				className="relative block size-9 shrink-0 cursor-pointer rounded-md border border-foreground/10"
				style={{ background: String(row.value) }}
			>
				<input
					aria-label={t("colors.pick")}
					className="absolute inset-0 size-full cursor-pointer opacity-0"
					defaultValue={String(row.value)}
					key={String(row.value)}
					onBlur={(event) => {
						if (event.target.value !== row.value) onValue(event.target.value);
					}}
					type="color"
					{...showsField("value")}
				/>
			</label>
			<div className="grid min-w-0 flex-1 items-center gap-x-2 @xl:grid-cols-[minmax(0,2fr)_6.5rem_minmax(0,3fr)]">
				<LiveText
					autoFocus={fresh}
					className="font-medium text-sm"
					entity="color"
					field="name"
					id={row.id}
					label={t("colors.name")}
					value={String(row.name ?? "")}
				/>
				<LiveText
					className="font-mono text-muted-foreground text-xs"
					entity="color"
					field="value"
					fits={(value) => HEX.test(value)}
					id={row.id}
					label={t("colors.value")}
					value={String(row.value ?? "")}
				/>
				<LiveText
					className="text-muted-foreground text-sm"
					entity="color"
					field="note"
					id={row.id}
					label={t("usedFor")}
					value={String(row.note ?? "")}
				/>
			</div>
			<div className="flex shrink-0 items-center justify-end @xl:w-36">
				{isAccent ? (
					<Badge variant="outline">{t("colors.accent")}</Badge>
				) : row.palette ? null : (
					<Button
						aria-label={t("colors.makeAccent")}
						className={ON_HOVER}
						onClick={onFirst}
						size="icon"
						title={t("colors.makeAccent")}
						variant="ghost"
					>
						<Star className="size-3.5" />
					</Button>
				)}
				<DropdownMenu>
					<DropdownMenuTrigger asChild>
						<Button
							aria-label={t("colors.move")}
							className={ON_HOVER}
							size="icon"
							title={t("colors.move")}
							variant="ghost"
						>
							<FolderInput className="size-3.5" />
						</Button>
					</DropdownMenuTrigger>
					<DropdownMenuContent align="end">
						{others.map((one) => (
							<DropdownMenuItem key={one} onClick={() => onMove(one)}>
								{one === "" ? t("colors.main") : one}
							</DropdownMenuItem>
						))}
						<DropdownMenuItem onClick={() => onMove()}>{t("colors.newPalette")}</DropdownMenuItem>
					</DropdownMenuContent>
				</DropdownMenu>
				<RemoveButton onClick={onRemove} />
			</div>
		</div>
	);
}

function GradientTile({
	row,
	fresh,
	onRemove,
}: {
	readonly row: PlainRow;
	readonly fresh: boolean;
	readonly onRemove: () => void;
}) {
	const { t } = useTranslation("organization");
	return (
		<div className={TILE} {...showsRecord("gradient", row.id)}>
			<div className="h-20" style={{ background: String(row.css) }} />
			<div className="space-y-0.5 p-2">
				<LiveText
					autoFocus={fresh}
					className="font-medium text-sm"
					entity="gradient"
					field="name"
					id={row.id}
					label={t("colors.name")}
					value={String(row.name ?? "")}
				/>
				<LiveText
					className="font-mono text-muted-foreground text-xs"
					entity="gradient"
					field="css"
					fits={(value) => CSS.supports("background", value)}
					id={row.id}
					label={t("colors.css")}
					long
					value={String(row.css ?? "")}
				/>
				<LiveText
					className="text-muted-foreground text-xs"
					entity="gradient"
					field="note"
					id={row.id}
					label={t("usedFor")}
					value={String(row.note ?? "")}
				/>
			</div>
			<RemoveButton className="absolute top-2 right-2 bg-card" onClick={onRemove} />
		</div>
	);
}
