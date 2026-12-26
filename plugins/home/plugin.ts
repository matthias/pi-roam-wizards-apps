import { plugin } from "@earendil-works/pi-roam/v1";

// Home draws the tile of the plugin whose name comes first, and Pi's own tour is in `pi.onboarding`: hence not
// `wizards.home`. In the package of one app the name ends with that app's (`scripts/pack.ts`), as Pi takes a name from
// one package only.
export const homePlugin = plugin("home.wizards");
