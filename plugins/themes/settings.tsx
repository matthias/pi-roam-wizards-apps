// The section of a person's settings for the themes: every theme as a small picture of the page in it, then Pi Roam's
// own light and dark, and the style.

import type { Preference } from "@earendil-works/pi-roam/v1";
import { CheckIcon, ErrorLine, ShapesIcon, useAction, useMessages } from "@earendil-works/pi-roam/v1/web";
import { Theme as Scheme } from "@earendil-works/pi-roam/v1/web/chrome";
import { usePreference } from "@earendil-works/pi-roam/v1/web/preferences";
import { Contrast } from "lucide-react";
import { type ReactNode, useId, useSyncExternalStore } from "react";
import { messages } from "./messages.ts";
import { CHOICES, type Choice, Look, SCHEMES, STYLES, Style, type StyleChoice } from "./preference.ts";
import { Preview } from "./preview.tsx";
import styles from "./settings.module.css";

const NIGHT = "(prefers-color-scheme: dark)";
const onNight = (changed: () => void) => {
	const night = window.matchMedia(NIGHT);
	night.addEventListener("change", changed);
	return () => night.removeEventListener("change", changed);
};

export function ThemesSection() {
	const { t } = useMessages(messages);
	const [scheme] = usePreference(Scheme);
	const [style] = usePreference(Style);
	const isNight = useSyncExternalStore(onNight, () => window.matchMedia(NIGHT).matches);
	// What the person asked for, not what the page is in: a theme in a color of its own puts the page in the scheme it needs.
	const isDark = scheme === "system" ? isNight : scheme === "dark";
	return (
		<div className={styles.section}>
			<Choices
				options={CHOICES}
				picture={(look) => <Preview className={styles.picture} isDark={isDark} look={look} style={style} />}
				preference={Look}
				title={t("colors")}
			/>
			<Choices
				icon={<Contrast aria-hidden="true" size={20} strokeWidth={1.75} />}
				options={SCHEMES}
				preference={Scheme}
				title={t("scheme")}
			/>
			<Choices icon={<ShapesIcon />} options={STYLES} preference={Style} title={t("style")} />
		</div>
	);
}

type Option = Choice | StyleChoice | (typeof SCHEMES)[number];

/** One preference as radio buttons: cards with a `picture` each, else the parts of one bar beside the title. */
function Choices<Value extends Option>({
	title,
	icon,
	preference,
	options,
	picture,
}: {
	readonly title: string;
	readonly icon?: ReactNode;
	readonly preference: Preference<Value>;
	readonly options: readonly Value[];
	readonly picture?: (value: Value) => ReactNode;
}) {
	const { t } = useMessages(messages);
	const [chosen, set] = usePreference(preference);
	const action = useAction();
	const id = useId();
	return (
		<div
			aria-labelledby={id}
			className={picture ? styles.gallery : styles.row}
			data-preference-choice={preference.name}
			role="radiogroup"
		>
			<div className={styles.title} id={id}>
				{icon}
				{title}
			</div>
			<div className={picture ? styles.cards : styles.bar}>
				{options.map((value) => (
					<label className={picture ? styles.card : styles.part} key={value}>
						<input
							checked={value === chosen}
							className={styles.input}
							name={id}
							onChange={() => void action.overlap((ctx) => set(value, ctx))}
							type="radio"
							value={value}
						/>
						{picture?.(value)}
						<span className={styles.name}>
							{t(value as Option)}
							{picture && value === chosen ? <CheckIcon /> : null}
						</span>
					</label>
				))}
			</div>
			<ErrorLine text={action.error} />
		</div>
	);
}
