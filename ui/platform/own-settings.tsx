// Who sends an app's documents and what they are priced with, while the place has no Organization app to say it.

import type { Entity, PlainRow } from "../../kit/define.ts";
import { OWN_FIELDS } from "../../logic/commercial/document.ts";
import { language } from "./i18n.ts";
import { useLiveDraft } from "./live-draft.ts";
import { type FieldValues, PlainFields } from "./plain-fields.tsx";
import { useQuery } from "./query.ts";
import { differing, isThere, ONLY, records, rowOf } from "./records.ts";

const FIELDS = Object.keys(OWN_FIELDS);

const ownOf = (row: PlainRow): FieldValues => Object.fromEntries(FIELDS.map((name) => [name, row[name] ?? null]));

const read = async () => ownOf(await rowOf("settings", ONLY));

async function save(from: FieldValues, to: FieldValues): Promise<boolean> {
	const set = differing(from, to);
	if (Object.keys(set).length > 0) await records().change([{ entity: "settings", id: ONLY, set }]);
	return Object.keys(set).length > 0;
}

/** Another person's change of a field this one left alone is taken in. */
const merge = (base: FieldValues, mine: FieldValues, theirs: FieldValues): FieldValues =>
	Object.fromEntries(FIELDS.map((name) => [name, mine[name] === base[name] ? theirs[name]! : mine[name]!]));

/** Nothing while Organization is there: it says all of this for every app of the place. */
export function OwnSettings({ entity }: { readonly entity: Entity }) {
	const says = !isThere("organization");
	const { data } = useQuery({ queryKey: [records().app, "own-settings"], queryFn: read, enabled: says });
	const { draft, change } = useLiveDraft<FieldValues>({
		id: ONLY,
		server: data,
		merge,
		save,
		read,
	});
	if (!says || draft === undefined) return null;
	return (
		<div className="space-y-3">
			<h3 className="font-semibold text-base">
				{language() === "de" ? "Absender und Preise" : "Sender and prices"}
			</h3>
			<div className="ui-card-panel p-4">
				<PlainFields
					entity={entity}
					fields={FIELDS}
					onChange={(name, value) => change((now) => ({ ...now, [name]: value }))}
					values={draft}
				/>
			</div>
		</div>
	);
}
