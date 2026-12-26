// Every app an organization can have.

import { parts as contacts } from "../contacts/contract.ts";
import { parts as invoices } from "../invoices/contract.ts";
import { parts as knowledge } from "../knowledge/contract.ts";
import { parts as offers } from "../offers/contract.ts";
import { parts as organization } from "../organization/contract.ts";
import { parts as projects } from "../projects/contract.ts";
import { parts as tasks } from "../tasks/contract.ts";
import { parts as time } from "../time/contract.ts";
import { parts as setup } from "./contract.ts";

/** In the sidebar's order. It sorts by name, so each name starts with its number; a new app goes to the end. */
export const APPS = [organization, contacts, offers, invoices, projects, tasks, time, knowledge, setup].map(
	(parts, at) => ({
		...parts,
		name: `${String(at + 1).padStart(2, "0")} ${parts.app.label.en}`,
	}),
);
