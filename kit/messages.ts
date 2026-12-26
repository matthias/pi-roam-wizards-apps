// The texts every app's page and tools share, in an app's own name space, with its titles from its description.

import type { plugin } from "@earendil-works/pi-roam/v1";
import type { App } from "./define.ts";

export type Maker = ReturnType<typeof plugin>;

export function appMessages(maker: Maker, app: App) {
	return maker.messages({
		en: {
			title: app.label.en,
			view: app.label.en,
			record: app.entities[app.mention ?? ""]?.label.en ?? app.label.en,
			overview: "Overview",
			tickRead: "Read",
			tickWrite: "Change",
			refused: (why: string) => why,
			notInside: "This belongs to a place you are not in.",
			notAllInside:
				"Somebody in this chat may not do this where it is kept, so its agents can't either. A private chat can.",
			mayNotSend: "You may not write in this chat.",
			approval: `${app.label.en}: approve?`,
			approve: "Approve",
			reject: "Reject",
			answerFailed: "That was not saved. Please try again.",
			add: app.adds?.en ?? "",
			importTable: `Import ${app.label.en.toLowerCase()}`,
			openSettings: `${app.label.en} settings`,
			startWith: `Start with ${app.label.en}`,
		},
		de: {
			title: app.label.de,
			view: app.label.de,
			record: app.entities[app.mention ?? ""]?.label.de ?? app.label.de,
			overview: "Überblick",
			tickRead: "Lesen",
			tickWrite: "Ändern",
			refused: (why: string) => why,
			notInside: "Das gehört zu einem Ort, in dem du nicht bist.",
			notAllInside:
				"Jemand in diesem Chat darf das dort nicht, wo es liegt, also dürfen es die Agenten auch nicht. Ein privater Chat darf es.",
			mayNotSend: "Du darfst in diesem Chat nicht schreiben.",
			approval: `${app.label.de}: freigeben?`,
			approve: "Freigeben",
			reject: "Ablehnen",
			answerFailed: "Das wurde nicht gespeichert. Bitte versuche es noch einmal.",
			add: app.adds?.de ?? "",
			importTable: `${app.label.de} importieren`,
			openSettings: `${app.label.de}: Einstellungen`,
			startWith: `${app.label.de} starten`,
		},
	});
}

export type AppMessages = ReturnType<typeof appMessages>;
