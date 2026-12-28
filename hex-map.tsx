import { useMemo, useRef, useState, type PointerEvent } from "react";
import type { MapSnapshot, Plugin } from "./catalogue.ts";
import styles from "./map.module.css";

const radius = 21;
const width = Math.sqrt(3) * radius;
const directions = [[1, 0], [0, 1], [-1, 1], [-1, 0], [0, -1], [1, -1]];
const vertices = Array.from({ length: 6 }, (_, i) => {
  const angle = (60 * i - 30) * Math.PI / 180;
  return [Math.cos(angle), Math.sin(angle)];
});
const center = (q: number, r: number) => [width * (q + r / 2), 1.5 * radius * r];
const point = (x: number, y: number, i: number, inset = 0) =>
  `${(x + vertices[i][0] * (radius - inset)).toFixed(1)},${(y + vertices[i][1] * (radius - inset)).toFixed(1)}`;
const polygon = (x: number, y: number) => vertices.map((_, i) => point(x, y, i, .7)).join(" ");
const key = (q: number, r: number) => `${q},${r}`;

function territories(snapshot: MapSnapshot) {
  const plugins = new Map(snapshot.catalogue.plugins.map(plugin => [plugin.id, plugin]));
  const order = snapshot.layout.order.map(id => plugins.get(id)!);
  return snapshot.layout.jobs.map(job => {
    const group = snapshot.layout.groups[job.g];
    const members = order.filter(plugin => plugin.category === job.name);
    const marked = job.marks.map(id => plugins.get(id)).filter((p): p is Plugin => !!p && p.category === job.name);
    const occupied = new Set(job.cells.map(([q, r]) => key(q, r)));
    const coords = job.cells.map(([q, r]) => {
      const [x, y] = center(q, r);
      return { q, r, x, y, points: polygon(x, y) };
    });
    const x = coords.reduce((sum, cell) => sum + cell.x, 0) / coords.length;
    const y = coords.reduce((sum, cell) => sum + cell.y, 0) / coords.length;
    const rest = new Set(coords);
    const placed = new Map<typeof coords[number], Plugin>();
    for (const plugin of marked) {
      const next = [...rest].sort((a, b) => Math.hypot(a.x-x, a.y-y) - Math.hypot(b.x-x, b.y-y))[0];
      if (!next || [...placed.values()].includes(plugin)) continue;
      placed.set(next, plugin);
      rest.delete(next);
    }
    const unmarked = members.filter(plugin => !marked.includes(plugin));
    [...rest].sort((a, b) => a.r - b.r || a.q - b.q).forEach((coord, i) => placed.set(coord, unmarked[i]));
    const anchor = [...coords].sort((a, b) => Math.hypot(a.x-x, a.y-y) - Math.hypot(b.x-x, b.y-y))[0];
    const edge = coords.flatMap(c => directions.flatMap(([dq, dr], i) =>
      occupied.has(key(c.q+dq, c.r+dr)) ? [] : [`M${point(c.x,c.y,i)}L${point(c.x,c.y,(i+1)%6)}`])).join("");
    return { name: job.name, color: group.color, anchor, edge,
      cells: coords.map(c => ({ ...c, plugin: placed.get(c)! })) };
  });
}

export function HexMap({ snapshot, matching, filtered, selected, onSelect }: {
  snapshot: MapSnapshot; matching: Set<string>; filtered: boolean; selected?: string; onSelect(plugin: Plugin): void;
}) {
  const lands = useMemo(() => territories(snapshot), [snapshot]);
  const cells = lands.flatMap(land => land.cells);
  const sizeX = cells.map(c => c.x), sizeY = cells.map(c => c.y);
  const left = Math.min(...sizeX) - 50, top = Math.min(...sizeY) - 50;
  const w = Math.max(...sizeX) + 50 - left, h = Math.max(...sizeY) + 50 - top;
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const drag = useRef<{ id: number; x: number; y: number; before: typeof offset } | undefined>(undefined);
  const dragged = useRef(false);
  const reset = () => { setZoom(1); setOffset({ x: 0, y: 0 }); };
  function move(event: PointerEvent<SVGSVGElement>) {
    if (!drag.current || drag.current.id !== event.pointerId) return;
    const dx = event.clientX - drag.current.x, dy = event.clientY - drag.current.y;
    if (Math.hypot(dx, dy) < 5 && !dragged.current) return;
    const scale = event.currentTarget.getScreenCTM()?.a ?? 1;
    dragged.current = true;
    setOffset({ x: drag.current.before.x - dx / scale, y: drag.current.before.y - dy / scale });
  }
  function finish() { drag.current = undefined; }

  return <div className={styles.canvas}>
    <div className={styles.zoom}>
      <button type="button" aria-label="Zoom in" onClick={() => setZoom(z => Math.min(5, z * 1.4))}>+</button>
      <button type="button" aria-label="Zoom out" onClick={() => setZoom(z => Math.max(1, z / 1.4))}>−</button>
      <button type="button" onClick={reset}>Whole map</button>
    </div>
    <svg aria-label="Map of Pi Roam plugin territories" className={styles.map}
      viewBox={`${left + (w-w/zoom)/2 + offset.x} ${top + (h-h/zoom)/2 + offset.y} ${w/zoom} ${h/zoom}`}
      onPointerDown={event => {
        if (event.button !== 0) return;
        dragged.current = false;
        drag.current = { id: event.pointerId, x: event.clientX, y: event.clientY, before: offset };
      }}
      onPointerMove={move} onPointerUp={finish} onPointerCancel={finish} onPointerLeave={finish}>
      {lands.map(land => <g key={land.name} fill={land.color}>
        {land.cells.map(cell => <polygon key={cell.plugin.id} points={cell.points}
          className={styles.hex}
          data-plugin={cell.plugin.id}
          opacity={filtered && !matching.has(cell.plugin.id) ? .17 : 1}
          stroke={selected === cell.plugin.id ? "white" : "#203242"} strokeWidth={selected === cell.plugin.id ? 4 : 1}
          onClick={() => { if (!dragged.current) onSelect(cell.plugin); }}>
          <title>{cell.plugin.title}</title>
        </polygon>)}
        <path d={land.edge} fill="none" stroke="#152a39" strokeWidth="2.3" pointerEvents="none" />
        {land.cells.length > 9 && <text x={land.anchor.x} y={land.anchor.y}
          fill={filtered ? "#e0e8ee" : "#15212c"} stroke={filtered ? "#142634" : land.color} strokeWidth="4" paintOrder="stroke" textAnchor="middle"
          fontSize="27" fontWeight="750" pointerEvents="none">
          {land.name.split(/ (?=&|and|\()/).map((line, i) =>
            <tspan key={line} x={land.anchor.x} dy={i === 0 ? 0 : 28}>{line}</tspan>)}
        </text>}
      </g>)}
    </svg>
    <ul className={styles.legend} aria-label="Map colours">{snapshot.layout.groups.map(group =>
      <li key={group.name}><span style={{ background: group.color }} />{group.name}</li>)}</ul>
  </div>;
}
