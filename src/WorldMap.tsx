import { useEffect, useRef, useState } from "react";
import { Minus, Plus } from "lucide-react";
import type { Row } from "./domain";
type Shape = { name: string; d: string; c: [number, number] };
const W = 360,
  H = 180;
const project = ([lng, lat]: number[]) => [
  ((lng + 180) / 360) * W,
  ((90 - Math.max(-60, Math.min(85, lat))) / 180) * H,
];
export const unproject = (x: number, y: number) => ({
  lng: Math.round(((x / W) * 360 - 180) * 1000) / 1000,
  lat: Math.round((90 - (y / H) * 180) * 1000) / 1000,
});
// Nederlandse landnamen (Intl) gekoppeld aan de Engelse namen uit world-atlas.
const alias: Record<string, string> = {
  "united states of america": "US",
  "dem. rep. congo": "CD",
  congo: "CG",
  "bosnia and herz.": "BA",
  "dominican rep.": "DO",
  "central african rep.": "CF",
  "s. sudan": "SS",
  "eq. guinea": "GQ",
  "solomon is.": "SB",
  "falkland is.": "FK",
  "côte d'ivoire": "CI",
  "w. sahara": "EH",
  macedonia: "MK",
  eswatini: "SZ",
  "timor-leste": "TL",
  kosovo: "XK",
  "n. cyprus": "CY",
  somaliland: "SO",
  "fr. s. antarctic lands": "TF",
  czechia: "CZ",
};
const letters = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
export const countryCodes = (() => {
  const nl = new Intl.DisplayNames("nl", { type: "region" }),
    en = new Intl.DisplayNames("en", { type: "region" });
  const out: { code: string; nl: string; en: string }[] = [];
  for (const a of letters)
    for (const b of letters) {
      const code = a + b;
      try {
        const n = nl.of(code);
        if (n && n !== code && !/onbekend/i.test(n))
          out.push({ code, nl: n, en: en.of(code)!.toLowerCase() });
      } catch {}
    }
  return out;
})();
export const codeOf = (country: string) => {
  const c = country.trim().toLowerCase();
  return countryCodes.find((x) => x.nl.toLowerCase() === c || x.en === c)
    ?.code;
};
let cache: Promise<Map<string, Shape>> | null = null;
export function loadShapes() {
  cache ??= Promise.all([
    import("world-atlas/countries-110m.json"),
    import("topojson-client"),
  ]).then(([world, topo]) => {
    const t = (world.default ?? world) as unknown as Parameters<typeof topo.feature>[0];
    const fc = topo.feature(
      t,
      (t as unknown as { objects: { countries: Parameters<typeof topo.feature>[1] } }).objects.countries,
    ) as unknown as {
      features: { properties: { name: string }; geometry: { type: string; coordinates: number[][][][] | number[][][] } | null }[];
    };
    const map = new Map<string, Shape>();
    for (const f of fc.features) {
      if (!f.geometry) continue;
      const polys = (f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.coordinates) as number[][][][];
      let best = 0,
        c: [number, number] = [0, 0];
      const d = polys
        .map((poly) =>
          poly
            .map((ring, ri) => {
              const pts = ring.map(project);
              if (ri === 0) {
                const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
                const area = (Math.max(...xs) - Math.min(...xs)) * (Math.max(...ys) - Math.min(...ys));
                if (area > best && Math.max(...xs) - Math.min(...xs) < W / 2) {
                  best = area;
                  c = [(Math.max(...xs) + Math.min(...xs)) / 2, (Math.max(...ys) + Math.min(...ys)) / 2];
                }
              }
              return "M" + pts.map((p) => p[0].toFixed(1) + " " + p[1].toFixed(1)).join("L") + "Z";
            })
            .join(""),
        )
        .join("");
      const name = f.properties.name.toLowerCase();
      const code = alias[name] || countryCodes.find((x) => x.en === name)?.code || name;
      map.set(code, { name, d, c });
    }
    return map;
  });
  return cache;
}
export default function WorldMap({
  places,
  picking,
  onPick,
  onOpen,
}: {
  places: Row<"destinations">[];
  picking: boolean;
  onPick: (p: { lat: number; lng: number }) => void;
  onOpen: (id: string) => void;
}) {
  const [shapes, setShapes] = useState<Map<string, Shape> | null>(null);
  const [view, setView] = useState({ x: 0, y: 0, z: 1 });
  const svg = useRef<SVGSVGElement>(null);
  const drag = useRef<{ x: number; y: number; vx: number; vy: number; moved: boolean } | null>(null);
  useEffect(() => {
    void loadShapes().then(setShapes);
  }, []);
  const status = new Map<string, string>();
  for (const p of places) {
    const code = codeOf(p.country);
    if (code && (status.get(code) !== "visited")) status.set(code, p.status);
  }
  const w = W / view.z, h = H / view.z;
  const clamp = (v: { x: number; y: number; z: number }) => ({
    z: v.z,
    x: Math.max(0, Math.min(W - W / v.z, v.x)),
    y: Math.max(0, Math.min(H - H / v.z, v.y)),
  });
  const zoom = (f: number) =>
    setView((v) => {
      const z = Math.max(1, Math.min(8, v.z * f));
      return clamp({ z, x: v.x + W / v.z / 2 - W / z / 2, y: v.y + H / v.z / 2 - H / z / 2 });
    });
  const point = (p: Row<"destinations">) => {
    if (p.lat !== null && p.lng !== null) return project([p.lng, p.lat]);
    const s = shapes?.get(codeOf(p.country) || "");
    return s?.c;
  };
  return (
    <div className={`world ${picking ? "picking" : ""}`}>
      <svg
        ref={svg}
        viewBox={`${view.x} ${view.y} ${w} ${h}`}
        role="img"
        aria-label="Wereldkaart met bestemmingen"
        onPointerDown={(e) => {
          drag.current = { x: e.clientX, y: e.clientY, vx: view.x, vy: view.y, moved: false };
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          const d = drag.current;
          if (!d) return;
          const r = svg.current!.getBoundingClientRect();
          const dx = e.clientX - d.x, dy = e.clientY - d.y;
          if (Math.abs(dx) + Math.abs(dy) > 4) d.moved = true;
          if (d.moved && view.z > 1)
            setView((v) => clamp({ ...v, x: d.vx - (dx / r.width) * w, y: d.vy - (dy / r.height) * h }));
        }}
        onPointerUp={(e) => {
          const d = drag.current;
          drag.current = null;
          if (!d || d.moved) return;
          const r = svg.current!.getBoundingClientRect();
          const x = view.x + ((e.clientX - r.left) / r.width) * w,
            y = view.y + ((e.clientY - r.top) / r.height) * h;
          if (picking) return onPick(unproject(x, y));
          // Dichtstbijzijnde pin binnen tikafstand openen.
          let best: [number, string] | null = null;
          for (const p of places) {
            const q = point(p);
            if (!q) continue;
            const dist = Math.hypot(q[0] - x, q[1] - y) * view.z;
            if (dist < 10 && (!best || dist < best[0])) best = [dist, p.id];
          }
          if (best) onOpen(best[1]);
        }}
      >
        <rect x="0" y="0" width={W} height={H} className="sea" />
        {shapes &&
          [...shapes.entries()].map(([code, s]) => (
            <path key={code} d={s.d} className={`land ${status.get(code) || ""}`} strokeWidth={0.3 / view.z} />
          ))}
        {places.map((p) => {
          const q = point(p);
          return q ? (
            <circle key={p.id} cx={q[0]} cy={q[1]} r={3.2 / Math.sqrt(view.z)} className={`pin ${p.status}`} strokeWidth={1 / Math.sqrt(view.z)} />
          ) : null;
        })}
      </svg>
      <div className="map-zoom">
        <button className="icon" aria-label="Inzoomen" onClick={() => zoom(1.6)}>
          <Plus size={18} />
        </button>
        <button className="icon" aria-label="Uitzoomen" onClick={() => zoom(1 / 1.6)}>
          <Minus size={18} />
        </button>
      </div>
      {picking && <p className="map-hint">Tik op de kaart om de pin te plaatsen</p>}
    </div>
  );
}
