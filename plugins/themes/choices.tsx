// One preference as radio buttons: cards with a picture each, or the parts of one bar beside the title.

import type { JsonValue, Preference } from "@earendil-works/pi-roam/v1";
import { CheckIcon, ErrorLine, useAction } from "@earendil-works/pi-roam/v1/web";
import { usePreference } from "@earendil-works/pi-roam/v1/web/preferences";
import { type ReactNode, useId, useState } from "react";
import styles from "./settings.module.css";

type Look<Value> = {
	readonly title: string;
	readonly icon?: ReactNode;
	readonly options: readonly Value[];
	readonly label: (value: Value) => ReactNode;
	/** With one the options are cards. */
	readonly picture?: (value: Value) => ReactNode;
	/** `wide`: cards two in a row, whose pictures say their names themselves; `dots` and `small`: as many in a row as
	 * fit a menu, the name of the one under the pointer or else the chosen one beside the title. */
	readonly layout?: "wide" | "dots" | "small";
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
	layout,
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
	const cards = layout ? `${styles.cards} ${styles[layout]}` : styles.cards;
	const isNamedAbove = layout === "dots" || layout === "small";
	const [pointed, setPointed] = useState<Value>();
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
			{isNamedAbove ? (
				<span aria-hidden="true" className={styles.shown}>
					{label(options.find((value) => value === pointed) ?? chosen)}
				</span>
			) : null}
			<div className={picture ? cards : styles.bar}>
				{options.map((value) => (
					<label
						className={picture ? styles.card : styles.part}
						key={value}
						onPointerEnter={isNamedAbove ? () => setPointed(value) : undefined}
						onPointerLeave={isNamedAbove ? () => setPointed(undefined) : undefined}
					>
						<input
							aria-label={layout ? String(label(value)) : undefined}
							checked={value === chosen}
							className={styles.input}
							name={id}
							onChange={() => onPick(value)}
							type="radio"
							value={value}
						/>
						{picture?.(value)}
						{isNamedAbove ? null : (
							<span className={layout ? styles.mark : styles.name}>
								{layout ? null : label(value)}
								{picture && value === chosen ? <CheckIcon /> : null}
							</span>
						)}
					</label>
				))}
			</div>
			{children}
			<ErrorLine text={error} />
		</div>
	);
}
