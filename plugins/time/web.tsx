import { CalendarMonthIcon } from "@earendil-works/pi-roam/v1/web";
import { appWeb } from "../../kit/web.tsx";
import { TimePages } from "../../ui/apps/time-tracking/index.tsx";
import { parts as contacts } from "../contacts/contract.ts";
import { parts as invoices } from "../invoices/contract.ts";
import { parts as tasks } from "../tasks/contract.ts";
import { parts } from "./contract.ts";

export default appWeb(parts, {
	icon: CalendarMonthIcon,
	start: "/mdl/time-tracking",
	pages: TimePages,
	beside: [contacts, tasks, invoices],
});
