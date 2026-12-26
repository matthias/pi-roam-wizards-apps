import { DescriptionIcon } from "@earendil-works/pi-roam/v1/web";
import { appWeb } from "../../kit/web.tsx";
import { OfferPages } from "../../ui/apps/offers/index.tsx";
import { parts as contacts } from "../contacts/contract.ts";
import { parts } from "./contract.ts";

export default appWeb(parts, {
	icon: DescriptionIcon,
	start: "/mdl/offers",
	settings: "/mdl/offers/settings",
	pages: OfferPages,
	beside: [contacts],
});
