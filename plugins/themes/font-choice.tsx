// The font and its size, as the menu on the sidebar offers them, and the names of the fonts.

import { Dropdown, IconButton } from "@earendil-works/elanor-react";
import { ErrorLine, useAction, useMessages, usePopup } from "@earendil-works/pi-roam/v1/web";
import { usePreference } from "@earendil-works/pi-roam/v1/web/preferences";
import { Minus, Plus } from "lucide-react";
import { useId } from "react";
import { FONT_NAMES, FONTS, type FontName, PIXEL, SIZES } from "./fonts.ts";
import { messages } from "./messages.ts";
import { FontChoice, FontSize, Style, type StyleChoice } from "./preference.ts";
import styles from "./settings.module.css";

/** The fonts each style brings. */
const OF_STYLE: Readonly<Record<StyleChoice, { readonly text: string; readonly heading: string }>> = {
	pi: { text: '"Niphra Sans", sans-serif', heading: '"Niphra Sans", sans-serif' },
	rounded: FONTS.geist,
	pixel: PIXEL,
};

export const facesOf = (font: FontName, style: StyleChoice) => (font === "style" ? OF_STYLE[style] : FONTS[font]);

export function useFontName(): (font: FontName) => string {
	const { t } = useMessages(messages);
	return (font) => (font === "style" ? t("fontStyle") : (FONTS[font].title ?? t("fontSystem")));
}

/** Every font by its name, written in it. */
export function FontSelect() {
	const { t } = useMessages(messages);
	const id = useId();
	const nameOf = useFontName();
	const popup = usePopup();
	const action = useAction();
	const [style] = usePreference(Style);
	const [chosen, set] = usePreference(FontChoice);
	return (
		<div className={styles.row}>
			<div className={styles.title} id={id}>
				{t("font")}
			</div>
			<Dropdown.Root<FontName>
				items={FONT_NAMES.map((value) => ({ value, label: nameOf(value) }))}
				onOpenChange={popup.onOpenChange}
				onValueChange={(next) => {
					if (next !== null) void action.overlap((ctx) => set(next, ctx));
				}}
				open={popup.open}
				value={chosen}
			>
				<Dropdown.Trigger aria-labelledby={id} className={styles.select} data-font-select="">
					<Dropdown.Value />
					<Dropdown.Icon />
				</Dropdown.Trigger>
				<Dropdown.Portal>
					<Dropdown.Positioner>
						<Dropdown.Popup>
							<Dropdown.List>
								{FONT_NAMES.map((value) => (
									<Dropdown.Item data-font={value} key={value} value={value}>
										<Dropdown.ItemText style={{ fontFamily: facesOf(value, style).heading }}>
											{nameOf(value)}
										</Dropdown.ItemText>
										<Dropdown.ItemIndicator />
									</Dropdown.Item>
								))}
							</Dropdown.List>
						</Dropdown.Popup>
					</Dropdown.Positioner>
				</Dropdown.Portal>
			</Dropdown.Root>
			<ErrorLine text={action.error} />
		</div>
	);
}

/** One step smaller or larger. */
export function SizeStepper() {
	const { t } = useMessages(messages);
	const id = useId();
	const action = useAction();
	const [chosen, set] = usePreference(FontSize);
	const at = SIZES.indexOf(chosen);
	const step = (by: 1 | -1) => {
		const next = SIZES[at + by];
		return (
			<IconButton
				aria-label={t(by === 1 ? "larger" : "smaller")}
				data-font-step={by}
				density="default"
				disabled={next === undefined}
				focusableWhenDisabled
				hierarchy="tertiary"
				onClick={() => {
					if (next !== undefined) void action.overlap((ctx) => set(next, ctx));
				}}
			>
				{by === 1 ? <Plus aria-hidden="true" size={16} /> : <Minus aria-hidden="true" size={16} />}
			</IconButton>
		);
	};
	return (
		<fieldset aria-labelledby={id} className={styles.row}>
			<div className={styles.title} id={id}>
				{t("fontSize")}
			</div>
			<div className={styles.stepper}>
				{step(-1)}
				<output>{chosen} %</output>
				{step(1)}
			</div>
			<ErrorLine text={action.error} />
		</fieldset>
	);
}
