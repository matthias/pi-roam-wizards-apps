import { TaskAltIcon } from "@earendil-works/pi-roam/v1/web";
import { appWeb } from "../../kit/web.tsx";
import { InvoicePages } from "../../ui/apps/invoices/index.tsx";
import { parts as contacts } from "../contacts/contract.ts";
import { parts } from "./contract.ts";

export default appWeb(parts, {
	icon: TaskAltIcon,
	start: "/mdl/invoices",
	settings: "/mdl/invoices/settings",
	pages: InvoicePages,
	beside: [contacts],
});
