import { method, obj, Server, str } from "@earendil-works/pi-roam/v1";

import { mapPlugin } from "./plugin.ts";
export { mapPlugin };
export const MapApp = mapPlugin.app("map");
export const MapData = mapPlugin.remote("catalogue", {
  version: 1,
  params: {},
  hostAddress: () => Server(),
  admission: obj({}),
  state: {},
  methods: { read: method(obj({}), str()) },
});
