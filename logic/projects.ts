// What a project's cover is, as it is kept in the project.

export type Cover =
	| { readonly type: "color"; readonly value: string }
	| { readonly type: "gradient"; readonly value: string }
	/** `value` is the id of a cover image of the project. */
	| { readonly type: "image"; readonly value: string };

/** The cover kept as `text`; none when it says something else. */
export function coverOf(text: unknown): Cover | null {
	if (typeof text !== "string" || text === "") return null;
	try {
		const { type, value } = JSON.parse(text) as Partial<Cover>;
		return (type === "color" || type === "gradient" || type === "image") && typeof value === "string"
			? { type, value }
			: null;
	} catch {
		return null;
	}
}
