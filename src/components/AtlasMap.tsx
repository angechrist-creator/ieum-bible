import { useMemo, useState } from 'react';
import { Maximize2, X } from 'lucide-react';
import type { UnifiedAsset, UnifiedEntity } from '../utils/packLoader';
import { sanitizeSvg } from '../utils/textRender';

interface Bounds {
  minLat: number;
  maxLat: number;
  minLon: number;
  maxLon: number;
  label: string;
}

const BASE_BOUNDS: Record<string, Bounds> = {
  'BASE.GALILEE': { minLat: 32.35, maxLat: 33.35, minLon: 35.15, maxLon: 35.85, label: '갈릴리' },
  'BASE.CANAAN': { minLat: 30.95, maxLat: 33.45, minLon: 34.2, maxLon: 36.25, label: '가나안' },
  'BASE.SINAI': { minLat: 27.4, maxLat: 31.85, minLon: 31.9, maxLon: 35.7, label: '시내·광야' },
  'BASE.LEVANT': { minLat: 28.9, maxLat: 34.6, minLon: 33.4, maxLon: 37.6, label: '가나안·레반트' },
  'BASE.ANE': { minLat: 21.8, maxLat: 39.2, minLon: 27.8, maxLon: 50.5, label: '고대 근동 전역' },
  'BASE.MEDITERRANEAN': { minLat: 29.8, maxLat: 45.8, minLon: 10.0, maxLon: 40.5, label: '지중해 전역' },
};

// Geographic polygons [lon, lat][] for accurate biblical atlas rendering
const MED_SEA_POLY: [number, number][] = [
  [9.0, 44.5], [13.5, 45.6], [19.0, 40.5], [22.8, 37.8], [26.0, 40.5], [27.0, 36.8],
  [30.5, 36.8], [34.5, 36.6], [36.1, 36.8], [35.85, 35.5], [35.95, 34.4], [35.5, 33.9],
  [35.1, 33.1], [34.95, 32.8], [34.75, 32.0], [34.45, 31.5], [33.8, 31.1], [32.3, 31.25],
  [30.0, 31.25], [27.0, 31.3], [22.0, 32.7], [15.0, 32.2], [10.0, 36.8], [9.0, 44.5],
];

const RED_SEA_POLY: [number, number][] = [
  [32.55, 29.95], [32.72, 29.5], [33.25, 28.8], [33.8, 27.8], [34.28, 27.75],
  [34.55, 28.5], [34.95, 29.52], [35.02, 29.45], [34.85, 28.4], [34.62, 27.8],
  [35.4, 26.5], [37.0, 24.0], [38.5, 21.5], [36.8, 21.5], [35.5, 24.0],
  [34.0, 26.5], [33.3, 27.9], [32.5, 29.2], [32.38, 29.92], [32.55, 29.95],
];

const PERSIAN_GULF_POLY: [number, number][] = [
  [48.5, 30.0], [49.7, 29.8], [51.0, 28.5], [52.0, 26.8], [51.2, 25.2],
  [49.8, 26.5], [48.2, 28.8], [47.9, 29.6], [48.5, 30.0],
];

const DEAD_SEA_POLY: [number, number][] = [
  [35.43, 31.76], [35.57, 31.75], [35.58, 31.42], [35.48, 31.25],
  [35.51, 31.05], [35.38, 31.07], [35.36, 31.45], [35.43, 31.76],
];

const GALILEE_SEA_POLY: [number, number][] = [
  [35.55, 32.89], [35.64, 32.87], [35.65, 32.76], [35.59, 32.70],
  [35.53, 32.74], [35.52, 32.84], [35.55, 32.89],
];

const CYPRUS_POLY: [number, number][] = [
  [32.3, 35.1], [33.2, 35.35], [34.55, 35.7], [33.9, 34.95], [32.9, 34.65], [32.3, 35.1],
];

const CRETE_POLY: [number, number][] = [
  [23.5, 35.5], [24.8, 35.35], [26.3, 35.25], [25.6, 34.95], [24.0, 35.1], [23.5, 35.5],
];

const ITALY_POLY: [number, number][] = [
  [9.0, 44.4], [12.3, 45.4], [14.0, 43.5], [16.2, 41.9], [18.5, 40.1], [17.2, 39.8],
  [16.6, 38.9], [15.65, 38.0], [16.1, 39.2], [14.1, 40.8], [12.1, 42.0], [10.3, 43.8], [9.0, 44.4],
];

const SICILY_POLY: [number, number][] = [
  [12.5, 38.0], [15.6, 38.25], [15.1, 36.7], [13.5, 37.3], [12.5, 38.0],
];

const GREECE_POLY: [number, number][] = [
  [19.5, 40.8], [22.8, 40.6], [25.8, 40.9], [26.2, 40.1], [24.0, 38.5], [23.8, 37.7],
  [22.9, 37.9], [23.1, 36.5], [21.6, 36.8], [21.3, 38.2], [20.1, 39.5], [19.5, 40.8],
];

const ASIA_MINOR_WEST: [number, number][] = [
  [26.2, 40.1], [29.0, 41.2], [35.0, 41.8], [36.8, 37.0], [36.1, 36.8], [34.5, 36.6],
  [30.5, 36.8], [27.3, 37.0], [26.6, 38.4], [26.2, 39.6], [26.2, 40.1],
];

const RIVERS: { id: string; name: string; pts: [number, number][] }[] = [
  {
    id: 'RIVER.JORDAN',
    name: '요단강',
    pts: [[35.64, 33.25], [35.62, 33.02], [35.59, 32.89], [35.57, 32.70], [35.56, 32.42], [35.54, 32.1], [35.53, 31.76]],
  },
  {
    id: 'RIVER.NILE',
    name: '나일강',
    pts: [[31.2, 21.5], [32.8, 24.1], [32.6, 25.7], [31.2, 27.2], [31.1, 28.8], [31.22, 30.05], [30.1, 31.25]],
  },
  {
    id: 'RIVER.NILE_EAST',
    name: '',
    pts: [[31.22, 30.05], [31.8, 31.45]],
  },
  {
    id: 'RIVER.EUPHRATES',
    name: '유브라데',
    pts: [[38.5, 38.6], [38.0, 36.8], [39.1, 35.9], [40.2, 35.3], [41.5, 34.2], [43.5, 33.4], [44.4, 32.5], [45.6, 31.3], [46.5, 30.9], [48.2, 30.1]],
  },
  {
    id: 'RIVER.TIGRIS',
    name: '힛데겔',
    pts: [[40.5, 38.0], [42.5, 37.1], [43.15, 36.35], [43.6, 35.0], [44.4, 33.3], [46.0, 32.1], [47.4, 31.0], [48.2, 30.1]],
  },
  {
    id: 'RIVER.JABBOK',
    name: '얍복',
    pts: [[36.0, 32.15], [35.75, 32.22], [35.55, 32.1]],
  },
  {
    id: 'RIVER.ARNON',
    name: '아르논',
    pts: [[36.1, 31.42], [35.8, 31.46], [35.57, 31.46]],
  },
  {
    id: 'RIVER.KISHON',
    name: '기손',
    pts: [[35.3, 32.55], [35.12, 32.72], [35.02, 32.81]],
  },
];

const HIGHLANDS: [number, number][][] = [
  // Judean-Samarian ridge
  [[35.05, 31.4], [35.28, 31.45], [35.34, 32.15], [35.18, 32.45], [35.05, 32.2], [35.02, 31.65]],
  // Lebanon & Hermon
  [[35.4, 33.35], [35.95, 33.45], [36.2, 34.4], [35.75, 34.45], [35.4, 33.35]],
  // Sinai Massif
  [[33.55, 28.25], [34.2, 28.3], [34.3, 29.0], [33.7, 29.1], [33.55, 28.25]],
  // Transjordan plateau
  [[35.65, 30.2], [36.15, 30.25], [36.15, 32.5], [35.72, 32.5], [35.65, 30.2]],
];

function getEntityLatLon(ent?: UnifiedEntity): [number, number] | null {
  const g = ent?.geo;
  if (!g) return null;
  if (typeof g.lat === 'number' && typeof g.lon === 'number') return [g.lat, g.lon];
  if (Array.isArray(g.label_at) && g.label_at.length === 2) return [g.label_at[0], g.label_at[1]];
  return null;
}

interface AtlasMapProps {
  asset: UnifiedAsset;
  entities: Record<string, UnifiedEntity>;
  highlightStop?: number | null;
}

export function AtlasMap({ asset, entities, highlightStop }: AtlasMapProps) {
  const [zoomed, setZoomed] = useState(false);

  // If custom schematic/inline SVG is provided, render sanitized SVG directly
  if (typeof asset.svg === 'string' && asset.svg.includes('<svg')) {
    const clean = sanitizeSvg(asset.svg);
    return (
      <div className="space-y-2">
        <div className="relative overflow-hidden rounded-xl border border-[var(--line-soft)] bg-[#F5F2EA]">
          <div className="mapwrap" dangerouslySetInnerHTML={{ __html: clean }} />
          <button
            type="button"
            onClick={() => setZoomed(true)}
            title="지도 크게 보기"
            className="absolute right-2 top-2 inline-flex items-center gap-1 rounded-md border border-[var(--line)] bg-white/90 px-2 py-1 text-[11px] font-semibold text-[var(--navy)] shadow-xs hover:bg-white"
          >
            <Maximize2 className="h-3 w-3" /> 확대
          </button>
        </div>
        {asset.note && (
          <p className="rounded-lg bg-[var(--paper)] px-3 py-2 text-xs leading-relaxed text-[var(--ink-soft)]">
            {asset.note}
          </p>
        )}
        {zoomed && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
            onClick={() => setZoomed(false)}
          >
            <div
              className="relative max-h-[90vh] w-full max-w-5xl overflow-auto rounded-2xl border border-[var(--line)] bg-[#F5F2EA] p-4 shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                onClick={() => setZoomed(false)}
                className="sticky top-0 float-right rounded-lg bg-[var(--navy)] p-1.5 text-white"
              >
                <X className="h-4 w-4" />
              </button>
              <div className="mapwrap" dangerouslySetInnerHTML={{ __html: clean }} />
            </div>
          </div>
        )}
      </div>
    );
  }

  // Compute map viewport bounds
  const { bounds, plottedPoints, routeStops, regionRects } = useMemo(() => {
    const pts: {
      id: string;
      name: string;
      lat: number;
      lon: number;
      kind: 'focus' | 'context' | 'uncertain' | 'stop';
      seq?: number;
      note?: string;
    }[] = [];
    const rects: {
      name: string;
      minLat: number;
      maxLat: number;
      minLon: number;
      maxLon: number;
      labelLat: number;
      labelLon: number;
    }[] = [];
    const stops: {
      seq: number;
      name: string;
      lat: number | null;
      lon: number | null;
      ref: string;
      note: string;
      uncertain: boolean;
      documented: boolean;
    }[] = [];

    const subtype = asset.subtype || (asset.stops?.length ? 'route' : asset.places?.length ? 'places' : 'locator');

    if (subtype === 'locator') {
      const targetEnt = asset.place_id ? entities[asset.place_id] : undefined;
      const targetName = targetEnt?.display_name || targetEnt?.name || String(asset.title || '').replace(/의 (위치|범위)$/, '');
      const m = asset.marker;
      if (m?.kind === 'region' && Array.isArray(m.extent) && m.extent.length === 2) {
        const [[sLat, wLon], [nLat, eLon]] = m.extent;
        const [lLat, lLon] = Array.isArray(m.label_at) ? m.label_at : [(sLat + nLat) / 2, (wLon + eLon) / 2];
        rects.push({ name: targetName, minLat: sLat, maxLat: nLat, minLon: wLon, maxLon: eLon, labelLat: lLat, labelLon: lLon });
      } else if (m?.kind === 'city' && typeof m.lat === 'number' && typeof m.lon === 'number') {
        pts.push({ id: asset.place_id || 'target', name: targetName, lat: m.lat, lon: m.lon, kind: 'focus' });
      } else if (m?.kind === 'uncertain' && Array.isArray(m.candidates) && m.candidates.length > 0) {
        for (const c of m.candidates) {
          if (typeof c.lat === 'number' && typeof c.lon === 'number') {
            pts.push({ id: `${asset.place_id}:${c.name}`, name: `${targetName}${c.name && c.name !== targetName ? ` (${c.name})` : ''}`, lat: c.lat, lon: c.lon, kind: 'uncertain' });
          }
        }
      } else if (m?.kind === 'feature' && Array.isArray(m.label_at)) {
        pts.push({ id: asset.place_id || 'feat', name: targetName, lat: m.label_at[0], lon: m.label_at[1], kind: 'focus' });
      } else {
        const ll = getEntityLatLon(targetEnt);
        if (ll) pts.push({ id: asset.place_id || 'target', name: targetName, lat: ll[0], lon: ll[1], kind: 'focus' });
      }

      for (const cpId of asset.context_places || []) {
        const ce = entities[cpId];
        const ll = getEntityLatLon(ce);
        if (ce && ll) {
          pts.push({ id: cpId, name: ce.name, lat: ll[0], lon: ll[1], kind: 'context' });
        }
      }
    } else if (subtype === 'places' && Array.isArray(asset.places)) {
      for (const pid of asset.places) {
        const pe = entities[pid];
        if (!pe) continue;
        if (pe.geo?.precision === 'region' && pe.geo.extent && pe.geo.label_at) {
          const [[sLat, wLon], [nLat, eLon]] = pe.geo.extent;
          rects.push({ name: pe.name, minLat: sLat, maxLat: nLat, minLon: wLon, maxLon: eLon, labelLat: pe.geo.label_at[0], labelLon: pe.geo.label_at[1] });
        } else {
          const ll = getEntityLatLon(pe);
          if (ll) {
            const isUnc = pe.confidence?.location === 'C' || pe.confidence?.location === 'D';
            pts.push({ id: pid, name: pe.display_name || pe.name, lat: ll[0], lon: ll[1], kind: isUnc ? 'uncertain' : 'focus' });
          }
        }
      }
    } else if (Array.isArray(asset.stops) && asset.stops.length > 0) {
      for (let i = 0; i < asset.stops.length; i++) {
        const st = asset.stops[i];
        const pe = st.place_id ? entities[st.place_id] : undefined;
        let lat: number | null = null;
        let lon: number | null = null;
        if (Array.isArray(st.coord) && st.coord.length === 2) {
          lon = Number(st.coord[0]);
          lat = Number(st.coord[1]);
        } else {
          const ll = getEntityLatLon(pe);
          if (ll) {
            lat = ll[0];
            lon = ll[1];
          }
        }
        const seq = Number(st.sequence ?? i + 1);
        const name = st.name || pe?.name || `지점 ${seq}`;
        const uncertain = st.location_confidence === 'C' || st.location_confidence === 'D' || pe?.confidence?.location === 'D';
        stops.push({
          seq,
          name,
          lat,
          lon,
          ref: st.reference || st.ref || '',
          note: st.note || '',
          uncertain,
          documented: st.leg_style === 'solid',
        });
        if (lat != null && lon != null) {
          pts.push({ id: `stop_${seq}`, name, lat, lon, kind: 'stop', seq, note: st.note });
        }
      }
    }

    // Determine bounds: explicit view -> base_map preset -> auto-fit
    let b: Bounds = BASE_BOUNDS[asset.base_map] || BASE_BOUNDS['BASE.LEVANT'];
    if (asset.view?.lat?.length === 2 && asset.view?.lon?.length === 2) {
      b = {
        minLat: Number(asset.view.lat[0]) - 0.2,
        maxLat: Number(asset.view.lat[1]) + 0.2,
        minLon: Number(asset.view.lon[0]) - 0.2,
        maxLon: Number(asset.view.lon[1]) + 0.2,
        label: b.label,
      };
    } else if (pts.length > 0 || rects.length > 0) {
      const allLats = [...pts.map((p) => p.lat), ...rects.flatMap((r) => [r.minLat, r.maxLat])];
      const allLons = [...pts.map((p) => p.lon), ...rects.flatMap((r) => [r.minLon, r.maxLon])];
      const outOfBounds =
        Math.min(...allLats) < b.minLat ||
        Math.max(...allLats) > b.maxLat ||
        Math.min(...allLons) < b.minLon ||
        Math.max(...allLons) > b.maxLon;
      if (outOfBounds) {
        const padLat = Math.max(0.8, (Math.max(...allLats) - Math.min(...allLats)) * 0.18);
        const padLon = Math.max(0.8, (Math.max(...allLons) - Math.min(...allLons)) * 0.18);
        b = {
          minLat: Math.min(...allLats) - padLat,
          maxLat: Math.max(...allLats) + padLat,
          minLon: Math.min(...allLons) - padLon,
          maxLon: Math.max(...allLons) + padLon,
          label: '자동 영역',
        };
      }
    }

    return { bounds: b, plottedPoints: pts, routeStops: stops, regionRects: rects };
  }, [asset, entities]);

  const W = 680;
  const H = 390;

  const project = (lon: number, lat: number, b: Bounds = bounds, w = W, h = H): [number, number] => {
    const x = ((lon - b.minLon) / Math.max(0.01, b.maxLon - b.minLon)) * w;
    const y = h - ((lat - b.minLat) / Math.max(0.01, b.maxLat - b.minLat)) * h;
    return [Number(x.toFixed(1)), Number(y.toFixed(1))];
  };

  const polyToPath = (poly: [number, number][], b: Bounds = bounds, w = W, h = H) =>
    poly.map(([lon, lat], idx) => {
      const [x, y] = project(lon, lat, b, w, h);
      return `${idx === 0 ? 'M' : 'L'}${x},${y}`;
    }).join(' ') + ' Z';

  const lineToPath = (pts: [number, number][], b: Bounds = bounds, w = W, h = H) =>
    pts.map(([lon, lat], idx) => {
      const [x, y] = project(lon, lat, b, w, h);
      return `${idx === 0 ? 'M' : 'L'}${x},${y}`;
    }).join(' ');

  // Simple collision avoidance for labels
  const placedLabels = useMemo(() => {
    const placed: { x: number; y: number; text: string; kind: string; seq?: number }[] = [];
    for (const p of plottedPoints) {
      const [px, py] = project(p.lon, p.lat);
      let ly = py - 10;
      let lx = px;
      for (const prev of placed) {
        if (Math.abs(prev.x - lx) < 58 && Math.abs(prev.y - ly) < 15) {
          ly = prev.y + 16;
        }
      }
      lx = Math.max(36, Math.min(W - 36, lx));
      ly = Math.max(18, Math.min(H - 12, ly));
      placed.push({ x: lx, y: ly, text: p.name, kind: p.kind, seq: p.seq });
    }
    return placed;
  }, [plottedPoints, bounds]);

  const insetBounds = asset.inset && BASE_BOUNDS[asset.inset] ? BASE_BOUNDS[asset.inset] : null;

  const renderSvg = (full = false) => (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className={`block w-full ${full ? '' : 'max-h-[380px]'} select-none`}
      role="img"
      aria-label={asset.title || '성경 지도'}
    >
      <defs>
        <clipPath id="atlas-clip">
          <rect x="0" y="0" width={W} height={H} />
        </clipPath>
        <marker id="route-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
          <path d="M 0 1 L 10 5 L 0 9 z" fill="#B87555" />
        </marker>
      </defs>

      <g clipPath="url(#atlas-clip)">
        {/* Land background */}
        <rect x="0" y="0" width={W} height={H} fill="#EDE7D5" />

        {/* Subtle mountain shading */}
        {HIGHLANDS.map((poly, i) => (
          <path key={`hl-${i}`} d={polyToPath(poly)} fill="#DDD6C4" opacity="0.72" />
        ))}

        {/* Seas & Lakes */}
        <path d={polyToPath(MED_SEA_POLY)} fill="#CFDDE9" stroke="#9DBDD3" strokeWidth="1.2" />
        <path d={polyToPath(ITALY_POLY)} fill="#EDE7D5" stroke="#9DBDD3" strokeWidth="1" />
        <path d={polyToPath(SICILY_POLY)} fill="#EDE7D5" stroke="#9DBDD3" strokeWidth="1" />
        <path d={polyToPath(GREECE_POLY)} fill="#EDE7D5" stroke="#9DBDD3" strokeWidth="1" />
        <path d={polyToPath(ASIA_MINOR_WEST)} fill="#EDE7D5" stroke="#9DBDD3" strokeWidth="1" />
        <path d={polyToPath(CYPRUS_POLY)} fill="#EDE7D5" stroke="#9DBDD3" strokeWidth="1" />
        <path d={polyToPath(CRETE_POLY)} fill="#EDE7D5" stroke="#9DBDD3" strokeWidth="1" />
        <path d={polyToPath(RED_SEA_POLY)} fill="#CFDDE9" stroke="#9DBDD3" strokeWidth="1.2" />
        <path d={polyToPath(PERSIAN_GULF_POLY)} fill="#CFDDE9" stroke="#9DBDD3" strokeWidth="1.2" />
        <path d={polyToPath(DEAD_SEA_POLY)} fill="#B8CFE0" stroke="#658AA6" strokeWidth="1.2" />
        <path d={polyToPath(GALILEE_SEA_POLY)} fill="#B8CFE0" stroke="#658AA6" strokeWidth="1.2" />

        {/* Rivers */}
        {RIVERS.map((rv) => {
          const isHighlight = asset.marker?.feature_id === rv.id;
          return (
            <path
              key={rv.id}
              d={lineToPath(rv.pts)}
              fill="none"
              stroke={isHighlight ? '#B87555' : '#8CB2CD'}
              strokeWidth={isHighlight ? 3.2 : 1.7}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          );
        })}

        {/* Region extents */}
        {regionRects.map((r, i) => {
          const [x1, y1] = project(r.minLon, r.maxLat);
          const [x2, y2] = project(r.maxLon, r.minLat);
          const rx = Math.min(x1, x2);
          const ry = Math.min(y1, y2);
          const rw = Math.max(24, Math.abs(x2 - x1));
          const rh = Math.max(20, Math.abs(y2 - y1));
          const [lx, ly] = project(r.labelLon, r.labelLat);
          return (
            <g key={`reg-${i}`}>
              <rect
                x={rx}
                y={ry}
                width={rw}
                height={rh}
                rx={12}
                fill="#658AA6"
                fillOpacity="0.16"
                stroke="#658AA6"
                strokeWidth="1.6"
                strokeDasharray="5 3"
              />
              <text
                x={lx}
                y={ly}
                textAnchor="middle"
                fontSize="13"
                fontWeight="700"
                fill="#3F6482"
              >
                {r.name}
              </text>
            </g>
          );
        })}

        {/* Route Path Segments */}
        {routeStops.length > 1 &&
          routeStops.slice(0, -1).map((st, idx) => {
            const next = routeStops[idx + 1];
            if (st.lat == null || st.lon == null || next.lat == null || next.lon == null) return null;
            const [x1, y1] = project(st.lon, st.lat);
            const [x2, y2] = project(next.lon, next.lat);
            return (
              <line
                key={`leg-${idx}`}
                x1={x1}
                y1={y1}
                x2={x2}
                y2={y2}
                stroke="#B87555"
                strokeWidth="2.4"
                strokeDasharray={next.documented ? undefined : '6 4'}
                markerEnd="url(#route-arrow)"
              />
            );
          })}

        {/* Markers */}
        {plottedPoints.map((p) => {
          const [x, y] = project(p.lon, p.lat);
          const isHlStop = p.kind === 'stop' && highlightStop != null && p.seq === highlightStop;
          if (p.kind === 'stop') {
            return (
              <g key={p.id}>
                <circle
                  cx={x}
                  cy={y}
                  r={isHlStop ? 11 : 8.5}
                  fill={isHlStop ? '#B87555' : '#263746'}
                  stroke="#FFFFFF"
                  strokeWidth="2"
                />
                <text x={x} y={y + 3.5} textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#FFFFFF" style={{ stroke: 'none' }}>
                  {p.seq}
                </text>
              </g>
            );
          }
          if (p.kind === 'uncertain') {
            return (
              <g key={p.id}>
                <circle cx={x} cy={y} r={11} fill="#B87555" fillOpacity="0.14" stroke="#B87555" strokeWidth="1.8" strokeDasharray="3 2.5" />
                <circle cx={x} cy={y} r={3.5} fill="#B87555" />
              </g>
            );
          }
          if (p.kind === 'context') {
            return <circle key={p.id} cx={x} cy={y} r={3.5} fill="#263746" stroke="#F5F2EA" strokeWidth="1.5" />;
          }
          return (
            <g key={p.id}>
              <circle cx={x} cy={y} r={9} fill="#B87555" fillOpacity="0.22" />
              <circle cx={x} cy={y} r={5} fill="#B87555" stroke="#FFFFFF" strokeWidth="1.8" />
            </g>
          );
        })}

        {/* Labels rendered LAST with ivory halo */}
        <g>
          {placedLabels.map((lb, idx) => (
            <text
              key={`lb-${idx}`}
              x={lb.x}
              y={lb.y}
              textAnchor="middle"
              fontSize={lb.kind === 'context' ? '10.5' : '12'}
              fontWeight={lb.kind === 'context' ? '500' : '700'}
              fill={lb.kind === 'context' ? '#4A5B6B' : '#263746'}
            >
              {lb.text}
            </text>
          ))}
        </g>

        {/* Sea / Water Labels */}
        {bounds.minLon < 35.1 && (
          <text
            x={project(Math.max(bounds.minLon + 0.5, 33.4), Math.min(bounds.maxLat - 0.5, 32.8))[0]}
            y={project(Math.max(bounds.minLon + 0.5, 33.4), Math.min(bounds.maxLat - 0.5, 32.8))[1]}
            fontSize="11"
            fontStyle="italic"
            fill="#567895"
            opacity="0.85"
          >
            대해 (지중해)
          </text>
        )}
      </g>

      {/* Inset Minimap */}
      {insetBounds && (
        <g transform={`translate(${W - 122}, 10)`}>
          <rect x="0" y="0" width="112" height="76" rx="6" fill="#EDE7D5" stroke="#263746" strokeWidth="1.2" />
          <clipPath id="inset-clip">
            <rect x="0" y="0" width="112" height="76" rx="6" />
          </clipPath>
          <g clipPath="url(#inset-clip)">
            <path d={polyToPath(MED_SEA_POLY, insetBounds, 112, 76)} fill="#CFDDE9" />
            <path d={polyToPath(DEAD_SEA_POLY, insetBounds, 112, 76)} fill="#9DBDD3" />
            {(() => {
              const [ix1, iy1] = project(bounds.minLon, bounds.maxLat, insetBounds, 112, 76);
              const [ix2, iy2] = project(bounds.maxLon, bounds.minLat, insetBounds, 112, 76);
              return (
                <rect
                  x={Math.min(ix1, ix2)}
                  y={Math.min(iy1, iy2)}
                  width={Math.max(8, Math.abs(ix2 - ix1))}
                  height={Math.max(8, Math.abs(iy2 - iy1))}
                  fill="#B87555"
                  fillOpacity="0.22"
                  stroke="#B87555"
                  strokeWidth="1.4"
                />
              );
            })()}
          </g>
        </g>
      )}

      {/* Map Scope Badge */}
      <g transform="translate(10, 10)">
        <rect x="0" y="0" width="116" height="22" rx="5" fill="#263746" fillOpacity="0.86" />
        <text x="58" y="14.5" textAnchor="middle" fontSize="10.5" fontWeight="600" fill="#F5F2EA" style={{ stroke: 'none' }}>
          {bounds.label}
        </text>
      </g>
    </svg>
  );

  return (
    <div className="space-y-2.5">
      <div className="relative overflow-hidden rounded-xl border border-[var(--line-soft)] bg-[#EDE7D5]">
        <div className="mapwrap">{renderSvg(false)}</div>
        <button
          type="button"
          onClick={() => setZoomed(true)}
          title="지도 크게 보기"
          className="absolute bottom-2 right-2 inline-flex items-center gap-1 rounded-md border border-[var(--line)] bg-white/90 px-2 py-1 text-[11px] font-semibold text-[var(--navy)] shadow-xs hover:bg-white"
        >
          <Maximize2 className="h-3 w-3" /> 확대
        </button>
      </div>

      {/* Legend */}
      <div className="flex flex-wrap items-center gap-3 text-[11px] text-[var(--ink-soft)]">
        <span className="inline-flex items-center gap-1">
          <span className="h-2.5 w-2.5 rounded-full bg-[#B87555]" /> 핵심 지명
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="h-2.5 w-2.5 rounded-full border border-dashed border-[#B87555] bg-[#B87555]/20" /> 추정·후보 위치
        </span>
        {routeStops.length > 0 && (
          <span className="inline-flex items-center gap-1">
            <span className="inline-block w-4 border-t-2 border-dashed border-[#B87555]" /> 추정 이동 경로
          </span>
        )}
      </div>

      {/* Route stops table if route map */}
      {routeStops.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-xs">
            <thead>
              <tr className="border-b border-[var(--line)] bg-[var(--paper)] text-left text-[var(--navy)]">
                <th className="px-2 py-1.5 font-bold">순서</th>
                <th className="px-2 py-1.5 font-bold">장소</th>
                <th className="px-2 py-1.5 font-bold">근거 구절</th>
                <th className="px-2 py-1.5 font-bold">비고</th>
              </tr>
            </thead>
            <tbody>
              {routeStops.map((st) => (
                <tr
                  key={st.seq}
                  className={`border-b border-[var(--line-soft)] ${
                    highlightStop === st.seq ? 'bg-[var(--gold-soft)] font-semibold' : ''
                  }`}
                >
                  <td className="px-2 py-1.5 font-bold text-[var(--navy)] tabular-nums">{st.seq}</td>
                  <td className="px-2 py-1.5 font-semibold text-[var(--navy)]">{st.name}</td>
                  <td className="px-2 py-1.5 text-[var(--blue)] whitespace-nowrap">{st.ref}</td>
                  <td className="px-2 py-1.5 text-[var(--ink-soft)]">{st.note}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {asset.uncertainty_note && (
        <p className="rounded-lg bg-[var(--paper)] px-3 py-2 text-[11.5px] text-[var(--ink-soft)]">
          {asset.uncertainty_note}
        </p>
      )}

      {zoomed && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
          onClick={() => setZoomed(false)}
        >
          <div
            className="relative max-h-[90vh] w-full max-w-5xl overflow-auto rounded-2xl border border-[var(--line)] bg-[#EDE7D5] p-3 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setZoomed(false)}
              className="absolute right-3 top-3 z-10 rounded-lg bg-[var(--navy)] p-1.5 text-white"
            >
              <X className="h-4 w-4" />
            </button>
            <div className="mapwrap">{renderSvg(true)}</div>
          </div>
        </div>
      )}
    </div>
  );
}
