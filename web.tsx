import { defineFacet, PI_WORKSPACE, Translations } from "@earendil-works/pi-roam/v1";
import { appView, GroupIcon, homePath, useAction, useHeld, type AppProps } from "@earendil-works/pi-roam/v1/web";
import { homePart, type HomeTileProps } from "@earendil-works/pi-roam/v1/web/home";
import { useEffect, useLayoutEffect, useMemo, useState } from "react";
import { AgentSidebar, makePrompt, type Prompt } from "./agent.tsx";
import { CATALOGUE_URL, MAP_URL, matches, type MapSnapshot, type Plugin } from "./catalogue.ts";
import { MapApp, MapData, mapPlugin } from "./contract.ts";
import { HexMap } from "./hex-map.tsx";
import styles from "./map.module.css";

const messages = mapPlugin.messages({ en: { title: "Plugin Map" } });
const NO_READ = [] as const;
const SOURCE_URL = "https://github.com/Fishbiscuit/pi-roam-plugin-map";

function PiMark() {
  // Monochrome Pi mark from the navigation on https://pi.dev/roam.
  return <svg className={styles.piMark} viewBox="0 0 560 560" aria-hidden="true" focusable="false">
    <path d="M420 280H280V140H140V280H280V420H140V560H0V0H420V280Z" />
    <path d="M560 560H420V280H560V560Z" />
  </svg>;
}

function Tile({ onTile }: HomeTileProps) {
  useLayoutEffect(() => {
    onTile({
      title: "Plugin Map", path: homePath([], MapApp),
      glyph: { columns: 5, cells: [[2, 0, "yellow"], [1, 1, "cyan"], [2, 1, "yellow"],
        [3, 1, "coral"], [1, 2, "cyan"], [2, 2, "coral"], [3, 2, "coral"], [2, 3, "cyan"]] },
    });
    return () => onTile(null);
  }, [onTile]);
  return null;
}

function PluginMap({ root, path }: AppProps) {
  const home = root ?? path[0]?.workspace ?? PI_WORKSPACE;
  const hold = useHeld(MapData, {}, NO_READ);
  const reader = hold.kind === "ready" ? hold.held.plain : undefined;
  const { run, pending, error } = useAction(reader);
  const [snapshot, setSnapshot] = useState<MapSnapshot>();
  const [query, setQuery] = useState("");
  const [dependency, setDependency] = useState("");
  const [selected, setSelected] = useState<Plugin>();
  const [prompt, setPrompt] = useState<Prompt>();
  const [sidebar, setSidebar] = useState(false);
  const [list, setList] = useState(false);

  useEffect(() => {
    if (!reader) return;
    let current = true;
    const load = () => {
      void run(async ctx => JSON.parse(await reader.read({}, ctx)) as MapSnapshot).then(result => {
        if (current && result.kind === "done") setSnapshot(result.value);
      });
    };
    load();
    // A tab left open follows future daily publications.
    const refresh = window.setInterval(load, 5 * 60_000);
    return () => { current = false; window.clearInterval(refresh); };
  }, [reader, run]);

  const results = useMemo(() => snapshot?.catalogue.plugins.filter(plugin =>
    matches(plugin, query) && (!dependency || plugin.requires.includes(dependency))) ?? [],
    [snapshot, query, dependency]);
  const matching = useMemo(() => new Set(results.map(plugin => plugin.id)), [results]);
  const filtered = !!query.trim() || !!dependency;
  const visible = filtered || list;
  const current = snapshot?.catalogue.plugins.find(plugin => plugin.id === selected?.id);

  return <div className={styles.page}>
    <main className={styles.main}>
      <header className={styles.heading}>
        <div>
          <h1><PiMark /><span>The Pi Roam plugin map</span></h1>
          {snapshot && <p>{snapshot.catalogue.count.toLocaleString("en")} plugins{snapshot.cached && " · Last loaded catalogue"}</p>}
        </div>
        <div className={styles.actions}>
          <button type="button" className={styles.ask} disabled={!snapshot} onClick={() => {
            setPrompt(makePrompt(query, current));
            setSidebar(true);
          }}>Use with your agent</button>
          <a className={styles.source} href={SOURCE_URL} target="_blank" rel="noopener noreferrer"
            aria-label="Plugin GitHub source">GitHub ↗</a>
        </div>
      </header>
      {!snapshot ? <p className={styles.notice} role="status">
        {error ?? (hold.kind === "failed" ? hold.error : hold.kind === "unavailable"
          ? "Sign in as the Pi owner to open the plugin map." : "Loading the live map…")}
        {error && reader && <button disabled={pending} onClick={() => void run(async ctx => {
          setSnapshot(JSON.parse(await reader.read({}, ctx)) as MapSnapshot);
        })}>Retry</button>}
      </p> : <>
        <div className={styles.toolbar}>
          <input type="search" aria-label="Search plugins" placeholder="Search plugins"
            value={query} onChange={event => { setQuery(event.target.value); setSelected(undefined); }} />
          <select aria-label="Filter by Pi Roam dependency" value={dependency}
            onChange={event => { setDependency(event.target.value); setSelected(undefined); }}>
            <option value="">All dependencies</option>
            {snapshot.layout.builtins.map(builtin => <option key={builtin.id} value={builtin.id}>{builtin.t}</option>)}
          </select>
          <button type="button" aria-pressed={list} onClick={() => setList(!list)}>List</button>
          <a href={MAP_URL} target="_blank" rel="noopener noreferrer">Public map ↗</a>
        </div>
        <div className={styles.content}>
          <HexMap snapshot={snapshot} matching={matching} filtered={filtered} selected={selected?.id}
            onSelect={setSelected} />
          {(visible || current) && <section className={styles.results} aria-label="Plugin results">
            {current && <div className={styles.detail}>
              <button type="button" className={styles.close} onClick={() => setSelected(undefined)} aria-label="Close plugin details">×</button>
              <h2>{current.title}</h2><code>{current.id}</code><p>{current.description}</p>
              {current.requires.length > 0 && <p>Uses {current.requires.join(", ")}</p>}
              {current.source?.startsWith("https://") &&
                <a href={current.source} target="_blank" rel="noopener noreferrer">Open source ↗</a>}
            </div>}
            {visible && <>
              <h2 aria-live="polite">{results.length.toLocaleString("en")} {results.length === 1 ? "plugin" : "plugins"}{filtered ? " found" : ""}</h2>
              <ul>{results.slice(0, 100).map(item => <li key={item.id}>
                <button type="button" aria-pressed={current?.id === item.id} onClick={() => setSelected(item)}>
                  <strong>{item.title}</strong><span>{item.author} · {item.category}</span>
                </button>
              </li>)}</ul>
              {results.length > 100 && <p>Showing the first 100. Search to narrow the list.</p>}
            </>}
          </section>}
        </div>
        <footer><a href={CATALOGUE_URL} target="_blank" rel="noopener noreferrer">Catalogue JSON ↗</a></footer>
      </>}
    </main>
    {sidebar && prompt && <AgentSidebar root={home} prompt={prompt} onClose={() => setSidebar(false)} />}
  </div>;
}

export default defineFacet((_host, self) => {
  appView(self, { id: MapApp, title: messages.message("title"), icon: GroupIcon, component: PluginMap });
  homePart(self, { slot: "tile", part: mapPlugin.id("tile"), component: Tile });
  self.contribute(Translations, messages.translations);
});
