/** Whether the day of a date is over. */
export function isOverdue(value: string): boolean {
	const due = new Date(value);
	due.setHours(23, 59, 59, 999);
	return due.getTime() < Date.now();
}
