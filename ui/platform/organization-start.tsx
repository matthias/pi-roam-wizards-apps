// The first page of a Pi without an organization: its name, the apps it is to have, one button.

import { Loader2 } from "lucide-react";
import { type ReactNode, useEffect, useState } from "react";
import type { Words } from "../../kit/define.ts";
import { Button } from "../ui-core/components/ui/button.tsx";
import { Checkbox } from "../ui-core/components/ui/checkbox.tsx";
import { Input } from "../ui-core/components/ui/input.tsx";
import { Wizard } from "../wizard/wizard.tsx";
import { loadFonts } from "./fonts.ts";
import { followLanguage, language, useTranslation } from "./i18n.ts";
import "../generated/wizards.css";

export type Choice = {
	readonly name: string;
	readonly label: Words;
	readonly intro: Words;
	/** Not in this Pi yet: it is installed first. */
	readonly missing: boolean;
	/** In Pi itself already: it moves into the organization. */
	readonly moves: boolean;
};

export function OrganizationStart({
	apps,
	installs,
	offersWizards,
	offersThemes,
	named = "",
	doing,
	error,
	onStart,
	children,
}: {
	readonly apps: readonly Choice[];
	/** The person may install what is missing. */
	readonly installs: boolean;
	/** The wizards can be installed too: they are for the whole Pi, not for the organization's place alone. */
	readonly offersWizards: boolean;
	/** So can Themes, which are for the whole Pi too. */
	readonly offersThemes: boolean;
	/** The name at first. */
	readonly named?: string | undefined;
	/** What is going on after the button was pressed. */
	readonly doing: "installing" | "making" | undefined;
	readonly error: string | undefined;
	readonly onStart: (
		name: string,
		apps: readonly string[],
		also: { readonly wizards: boolean; readonly themes: boolean },
	) => void;
	/** Below the form. */
	readonly children?: ReactNode;
}) {
	const { t } = useTranslation();
	const [name, setName] = useState(named);
	const [left, setLeft] = useState<ReadonlySet<string>>(new Set());
	const [wizards, setWizards] = useState(true);
	const [themes, setThemes] = useState(true);
	useEffect(followLanguage, []);
	useEffect(loadFonts, []);
	const offered = apps.filter(({ missing }) => installs || !missing);
	const chosen = offered.filter((app) => !left.has(app.name));
	const toInstall = chosen.some(({ missing }) => missing) || (offersWizards && wizards) || (offersThemes && themes);
	return (
		<div className="wizards-ui">
			<form
				className="@container mx-auto max-w-3xl px-6 pt-[8vh] pb-16"
				onSubmit={(event) => {
					event.preventDefault();
					if (doing === undefined && name.trim() !== "" && chosen.length > 0)
						onStart(
							name.trim(),
							chosen.map((app) => app.name),
							{ wizards: offersWizards && wizards, themes: offersThemes && themes },
						);
				}}
			>
				<Wizard kind="drop" size={72} />
				<h1 className="mt-4 font-heading font-semibold text-3xl tracking-tight">{t("organizationStart.title")}</h1>
				<p className="mt-2 text-muted-foreground leading-relaxed">{t("organizationStart.hint")}</p>
				<label className="mt-8 block font-medium text-sm" htmlFor="organization-start-name">
					{t("organizationStart.name")}
				</label>
				<Input
					autoComplete="organization"
					autoFocus
					className="mt-1.5 max-w-md"
					disabled={doing !== undefined}
					id="organization-start-name"
					onChange={(event) => setName(event.target.value)}
					value={name}
				/>
				<fieldset className="mt-8" disabled={doing !== undefined}>
					<legend className="font-medium text-sm">{t("organizationStart.apps")}</legend>
					<div className="mt-3 grid gap-x-6 gap-y-4 @xl:grid-cols-2">
						{offered.map((app) => (
							<Option
								checked={!left.has(app.name)}
								disabled={doing !== undefined}
								hint={app.moves ? t("organizationStart.moves") : app.intro[language()]}
								key={app.name}
								label={app.label[language()]}
								name={app.name}
								onChange={(on) =>
									setLeft((now) => {
										const next = new Set(now);
										if (on) next.delete(app.name);
										else next.add(app.name);
										return next;
									})
								}
							/>
						))}
						{offersWizards ? (
							<Option
								checked={wizards}
								disabled={doing !== undefined}
								hint={t("organizationStart.wizardsHint")}
								label={t("organizationStart.wizards")}
								name="wizards"
								onChange={setWizards}
							/>
						) : null}
						{offersThemes ? (
							<Option
								checked={themes}
								disabled={doing !== undefined}
								hint={t("organizationStart.themesHint")}
								label={t("organizationStart.themes")}
								name="themes"
								onChange={setThemes}
							/>
						) : null}
					</div>
				</fieldset>
				{offered.length === 0 ? (
					<p className="mt-3 text-muted-foreground text-sm">{t("organizationStart.none")}</p>
				) : null}
				<div className="mt-8 flex flex-wrap items-center gap-4">
					<Button disabled={doing !== undefined || name.trim() === "" || chosen.length === 0} type="submit">
						{doing === undefined ? null : <Loader2 className="size-4 animate-spin" />}
						{t(doing === undefined ? "organizationStart.start" : `organizationStart.${doing}`)}
					</Button>
					{toInstall ? (
						<span className="text-muted-foreground text-sm">{t("organizationStart.installs")}</span>
					) : null}
				</div>
				{error === undefined ? null : (
					<p className="mt-4 text-destructive text-sm" role="alert">
						{error}
					</p>
				)}
				{children}
			</form>
		</div>
	);
}

function Option({
	name,
	label,
	hint,
	checked,
	disabled,
	onChange,
}: {
	readonly name: string;
	readonly label: string;
	readonly hint: string;
	readonly checked: boolean;
	readonly disabled: boolean;
	readonly onChange: (on: boolean) => void;
}) {
	const id = `organization-start-${name}`;
	return (
		<label className="flex cursor-pointer items-start gap-3" htmlFor={id}>
			<Checkbox
				checked={checked}
				className="mt-0.5"
				disabled={disabled}
				id={id}
				onCheckedChange={(on) => onChange(on === true)}
			/>
			<span className="min-w-0">
				<span className="block font-medium text-sm leading-tight">{label}</span>
				<span className="mt-1 block text-muted-foreground text-sm leading-snug">{hint}</span>
			</span>
		</label>
	);
}
