const BASE = "/mdl/tasks";

export const tasksPaths = {
	list: BASE,
	settings: `${BASE}/settings`,
	taskDetail: (id: string) => `${BASE}/${encodeURIComponent(id)}`,
};
