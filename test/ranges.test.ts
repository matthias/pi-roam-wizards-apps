import assert from "node:assert/strict";
import { test } from "node:test";
import { rangesOf } from "../logic/ranges.ts";

test("a few numbers need no ranges", () => assert.deepEqual(rangesOf([1, 2, 2, 3, 4]), []));

test("each number is in exactly one range, with round bounds", () => {
	for (const values of [
		[3, 14, 22, 37, 41, 50],
		[12, 90, 450, 2_300, 18_000, 250_000],
		[-20, -5, 0, 5, 12, 40],
	]) {
		const ranges = rangesOf(values);
		assert.ok(ranges.length >= 2 && ranges.length <= 7, JSON.stringify(ranges));
		for (const value of values)
			assert.equal(ranges.filter(({ from, to }) => value >= from && value < to).length, 1, `${value}`);
	}
	assert.deepEqual(rangesOf([3, 14, 22, 37, 41, 50])[0], { from: 0, to: 10 });
});
