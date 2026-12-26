// What a person points at on a page: the elements that show a record or one of its fields say so, and a right click
// or a selection reads it from them.

import { useEffect } from "react";
import { shared } from "./index.tsx";

/** Marks an element as showing a record. */
export const showsRecord = (entity: string, id: string) => ({ "data-record": `${entity} ${id}` });

/** Marks an element as showing a field of the record around it. */
export const showsField = (field: string) => ({ "data-field": field });

export type PointedAt = { readonly entity: string; readonly id: string; readonly field?: string };

/** The record and field the marked elements around `target` show. */
export function pointedFrom(target: Element | null): { readonly at: PointedAt; readonly element: Element } | undefined {
	const record = target?.closest("[data-record]");
	const [entity, id] = record?.getAttribute("data-record")?.split(" ") ?? [];
	if (record == null || entity === undefined || id === undefined) return undefined;
	const field = target!.closest("[data-field]");
	return field !== null && record.contains(field) && field.closest("[data-record]") === record
		? { at: { entity, id, field: field.getAttribute("data-field")! }, element: field }
		: { at: { entity, id }, element: record };
}

/** The records whose rows are ticked on the page. */
export function tickedOn(page: Element): PointedAt[] {
	return [...page.querySelectorAll('[data-record][data-state="selected"]')].map((element) => pointedFrom(element)!.at);
}

const shown = shared<PointedAt | undefined>(undefined);
/** The record the page is about, for a prompt that points at nothing else. */
export const useShown = shown.use;

/** Says which record the page is about. */
export function useShownRecord(entity: string, id: string | undefined): void {
	useEffect(() => {
		shown.set(id === undefined ? undefined : { entity, id });
		return () => shown.set(undefined);
	}, [entity, id]);
}
