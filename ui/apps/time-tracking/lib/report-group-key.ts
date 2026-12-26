/** Stable id for a report aggregation leaf — must match the server serializer. */
export function serializeReportGroupKey(key: Record<string, string | null>): string {
	return JSON.stringify(
		Object.keys(key)
			.sort()
			.map((field) => [field, key[field]]),
	);
}
