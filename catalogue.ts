export const MAP_URL = "https://lab.fishbiscuit.me/pi-roam-map/";
export const CATALOGUE_URL = MAP_URL + "catalogue.json";
const MAX_BYTES = 3_000_000;
const TTL = 5 * 60_000;

export type Plugin = {
  id: string; title: string; description: string; author: string; category: string;
  source: string | null; requires: string[]; licenseNote: string | null;
};
export type Catalogue = { schemaVersion: 1; updatedAt: string; count: number; plugins: Plugin[] };
type Cell = [number, number];
export type Layout = {
  groups: { name: string; color: string }[];
  jobs: { name: string; g: number; cells: Cell[]; marks: string[] }[];
  builtins: { id: string; t: string }[];
  order: string[];
};
export type MapSnapshot = { catalogue: Catalogue; layout: Layout; cached: boolean };

async function read(url: string) {
  const response = await fetch(url, { redirect: "error", signal: AbortSignal.timeout(12_000) });
  if (!response.ok || !response.body) throw new Error(`Fishbiscuit returned HTTP ${response.status}.`);
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let text = "", size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return text + decoder.decode();
      size += value.length;
      if (size > MAX_BYTES) throw new Error("The catalogue exceeded the size limit.");
      text += decoder.decode(value, { stream: true });
    }
  } finally {
    await reader.cancel().catch(() => {});
  }
}

export async function fetchCatalogue(): Promise<Catalogue> {
  const result: Catalogue = JSON.parse(await read(CATALOGUE_URL));
  if (result.schemaVersion !== 1 || typeof result.updatedAt !== "string"
      || !Array.isArray(result.plugins) || result.plugins.length !== result.count || result.count > 5000
      || new Set(result.plugins.map(plugin => plugin.id)).size !== result.count
      || result.plugins.some(plugin => ![plugin.id, plugin.title, plugin.description, plugin.author, plugin.category]
        .every(value => typeof value === "string") || !Array.isArray(plugin.requires)
        || plugin.requires.some(value => typeof value !== "string"))) {
    throw new Error("The live catalogue format changed.");
  }
  return result;
}

async function fetchMap(): Promise<MapSnapshot> {
  const [catalogue, html] = await Promise.all([fetchCatalogue(), read(MAP_URL)]);
  const embedded = html.match(/<script type="application\/json" id="data">([\s\S]+?)<\/script>/)?.[1];
  if (!embedded) throw new Error("The public map did not provide its hex layout.");
  // Only the inert data block is used. Public page scripts and markup never enter the app.
  const { groups, jobs, builtins, plugins } = JSON.parse(embedded);
  const byId = new Map(catalogue.plugins.map(plugin => [plugin.id, plugin]));
  const counts = new Map<string, number>();
  for (const plugin of catalogue.plugins) counts.set(plugin.category, (counts.get(plugin.category) ?? 0) + 1);
  const order: string[] = plugins.map((plugin: { id: string }) => plugin.id);
  if (order.length !== byId.size || new Set(order).size !== byId.size
    || plugins.some((plugin: { id: string; j: string }) => byId.get(plugin.id)?.category !== plugin.j)
    || jobs.length !== counts.size
    || jobs.some((job: Layout["jobs"][number]) => counts.get(job.name) !== job.cells.length)) {
    throw new Error("The website is publishing a new catalogue. Try again shortly.");
  }
  return { catalogue, layout: { groups, jobs, builtins, order }, cached: false };
}

let last: MapSnapshot | undefined;
let at = 0;
let loading: Promise<MapSnapshot> | undefined;
export function loadMap(): Promise<MapSnapshot> {
  if (last && Date.now() - at < TTL) return Promise.resolve(last);
  loading ??= fetchMap().then(snapshot => {
    last = snapshot;
    at = Date.now();
    return snapshot;
  }).catch(error => {
    if (!last) throw error;
    return { ...last, cached: true };
  }).finally(() => { loading = undefined; });
  return loading;
}

export function matches(plugin: Plugin, query: string) {
  const haystack = [plugin.id, plugin.title, plugin.description, plugin.author, plugin.category, ...plugin.requires]
    .join(" ").toLowerCase();
  return query.toLowerCase().trim().split(/\s+/).every(word => haystack.includes(word));
}
