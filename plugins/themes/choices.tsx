// One preference as radio buttons: cards with a picture each, or the parts of one bar beside the title.

import type { JsonValue, Preference } from "@earendil-works/pi-roam/v1";
import { CheckIcon, ErrorLine, useAction } from "@earendil-works/pi-roam/v1/web";
import { usePreference } from "@earendil-works/pi-roam/v1/web/preferences";
import { type ReactNode, useId } from "react";
import styles from "./settings.module.css";

type Look<Value> = {
	readonly title: string;
	readonly icon?: ReactNode;
	readonly options: readonly Value[];
	readonly label: (value: Value) => ReactNode;
	/** With one the options are cards. */
	readonly picture?: (value: Value) => ReactNode;
	/** Cards two in a row, whose pictures say their names themselves. */
	readonly isWide?: boolean;
	/** Below the options. */
	readonly children?: ReactNode;
};

export function Choices<Value extends string | number>({
	preference,
	...look
}: Look<Value> & { readonly preference: Preference<Value & JsonValue> }) {
	const [chosen, set] = usePreference(preference);
	const action = useAction();
	return (
		<Options
			{...look}
			chosen={chosen}
			error={action.error}
			name={preference.name}
			onPick={(value) => void action.overlap((ctx) => set(value as Value & JsonValue, ctx))}
		/>
	);
}

export function Options<Value extends string | number>({
	title,
	icon,
	options,
	label,
	picture,
	isWide,
	children,
	name,
	chosen,
	onPick,
	error,
}: Look<Value> & {
	readonly name: string;
	readonly chosen: Value;
	readonly onPick: (value: Value) => void;
	readonly error?: string | undefined;
}) {
	const id = useId();
	const cards = isWide ? `${styles.cards} ${styles.wide}` : styles.cards;
	return (
		<div
			aria-labelledby={id}
			className={picture ? styles.gallery : styles.row}
			data-preference-choice={name}
			role="radiogroup"
		>
			<div className={styles.title} id={id}>
				{icon}
				{title}
			</div>
			<div className={picture ? cards : styles.bar}>
				{options.map((value) => (
					<label className={picture ? styles.card : styles.part} key={value}>
						<input
							aria-label={isWide ? String(label(value)) : undefined}
							checked={value === chosen}
							className={styles.input}
							name={id}
							onChange={() => onPick(value)}
							type="radio"
							value={value}
						/>
						{picture?.(value)}
						<span className={isWide ? styles.mark : styles.name}>
							{isWide ? null : label(value)}
							{picture && value === chosen ? <CheckIcon /> : null}
						</span>
					</label>
				))}
			</div>
			{children}
			<ErrorLine text={error} />
		</div>
	);
}
