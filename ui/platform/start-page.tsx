// The first page of an app that is in no place yet: what it is for, and one button.

import { Loader2 } from "lucide-react";
import { type ReactNode, useEffect } from "react";
import type { Words } from "../../kit/define.ts";
import { Button } from "../ui-core/components/ui/button.tsx";
import { loadFonts } from "./fonts.ts";
import { followLanguage, language, useTranslation } from "./i18n.ts";
import "../generated/wizards.css";

/** A place by its id; without a name it is the whole Pi. */
type Named = { readonly id: string; readonly name: string | undefined };

export function StartPage({
	icon,
	title,
	intro,
	places,
	to,
	adding,
	error,
	onOpen,
	onAdd,
}: {
	readonly icon: ReactNode;
	readonly title: Words;
	readonly intro: Words;
	/** Where the app is already. */
	readonly places: readonly Named[];
	/** Where the person may add it, the likeliest first. */
	readonly to: readonly Named[];
	readonly adding: boolean;
	readonly error: string | undefined;
	readonly onOpen: (id: string) => void;
	readonly onAdd: (id: string) => void;
}) {
	const { t } = useTranslation();
	useEffect(followLanguage, []);
	useEffect(loadFonts, []);
	const nameOf = ({ name }: Named) => name ?? t("start.everywhere");
	return (
		<div className="wizards-ui">
			<main className="mx-auto flex max-w-lg flex-col items-start gap-5 px-6 pt-[14vh] pb-16">
				<span className="flex size-12 items-center justify-center rounded-xl bg-tinted text-2xl">{icon}</span>
				<div>
					<h1 className="font-heading font-semibold text-3xl tracking-tight">{title[language()]}</h1>
					<p className="mt-2 text-muted-foreground leading-relaxed">{intro[language()]}</p>
				</div>
				{places.length === 0 ? null : (
					<div className="flex flex-wrap gap-2">
						{places.map((place) => (
							<Button key={place.id} onClick={() => onOpen(place.id)} variant="outline">
								{t("start.open", { place: nameOf(place) })}
							</Button>
						))}
					</div>
				)}
				<div className="flex flex-wrap items-center gap-2">
					{to.map((place, at) => (
						<Button
							disabled={adding}
							key={place.id}
							onClick={() => onAdd(place.id)}
							variant={at === 0 && places.length === 0 ? "default" : "outline"}
						>
							{adding && at === 0 ? <Loader2 className="size-4 animate-spin" /> : null}
							{place.name !== undefined
								? t("start.addTo", { place: place.name })
								: t(to.length + places.length === 1 ? "start.begin" : "start.addToPi")}
						</Button>
					))}
				</div>
				{places.length + to.length === 0 ? (
					<p className="text-muted-foreground text-sm">{t("start.mayNot")}</p>
				) : null}
				{error === undefined ? null : (
					<p className="text-destructive text-sm" role="alert">
						{error}
					</p>
				)}
			</main>
		</div>
	);
}
