import { defineFacet } from "@earendil-works/pi-roam/v1";
import { admitOwner } from "@earendil-works/pi-roam/v1/server";
import { MapData } from "./contract.ts";
import { loadMap } from "./catalogue.ts";

export default defineFacet(host => {
  host.serve(MapData, () => ({ read: async () => JSON.stringify(await loadMap()) }), { admit: admitOwner });
});
