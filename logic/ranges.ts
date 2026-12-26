// Numbers in a handful of ranges with round bounds, for showing many of them in groups.

export type Range = { readonly from: number; readonly to: number };

/** The ranges that hold something, from the lowest up; none when there are only a few numbers. */
export function rangesOf(values: readonly number[]): Range[] {
	const sorted = values.filter(Number.isFinite).toSorted((a, b) => a - b);
	if (new Set(sorted).size <= 4) return [];
	const min = sorted[0]!;
	const max = sorted.at(-1)!;
	const holding = (bounds: readonly number[]) =>
		bounds
			.slice(0, -1)
			.map((from, at) => ({ from, to: bounds[at + 1]! }))
			.filter(({ from, to }) => sorted.some((value) => value >= from && value < to));
	// Far apart, each range is a few times the one before.
	if (min > 0 && max / min >= 30) {
		const last = Math.floor(Math.log10(max)) + 1;
		for (const steps of [[1, 2, 5], [1, 3], [1]]) {
			const bounds: number[] = [];
			for (let power = Math.floor(Math.log10(min)); power <= last; power++)
				bounds.push(...steps.map((step) => Number(`${step}e${power}`)));
			const ranges = holding(bounds);
			if (ranges.length <= 7) return ranges;
		}
	}
	const rough = (max - min) / 5;
	const power = 10 ** Math.floor(Math.log10(rough));
	const width = [1, 2, 2.5, 5, 10].map((step) => step * power).find((one) => one >= rough) ?? rough;
	const first = Math.floor(min / width);
	const bounds = Array.from({ length: Math.floor(max / width) - first + 2 }, (_, at) => (first + at) * width);
	return holding(bounds);
}
