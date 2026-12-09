import { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import { Compass, ExternalLink, Layers, Maximize2, LocateFixed, X } from 'lucide-react';
import type { UnifiedAsset, UnifiedEntity } from '../utils/packLoader';
import { escHtml, sanitizeSvg } from '../utils/textRender';

type MapLayerKey = 'topo' | 'relief' | 'satellite' | 'modern';

const LAYER_STORAGE_KEY = 'ieum_atlas_layer_v1';

const TILE_LAYERS: Record<
  MapLayerKey,
  { label: string; desc: string; url: string; maxZoom: number; attribution: string }
> = {
  topo: {
    label: '지형·현대',
    desc: '산악 지형 + 현대 국가·도시 표시 (위치 파악에 최적)',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}',
    maxZoom: 18,
    attribution: 'Tiles &copy; Esri',
  },
  relief: {
    label: '순수 지형',
    desc: '현대 도로 없는 입체 지형도 (고대 성경 아틀라스 스타일)',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Shaded_Relief/MapServer/tile/{z}/{y}/{x}',
    maxZoom: 13,
    attribution: 'Tiles &copy; Esri',
  },
  satellite: {
    label: '위성 사진',
    desc: '실제 위성 사진 위에 성경 지명·경로 표시',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    maxZoom: 18,
    attribution: 'Tiles &copy; Esri',
  },
  modern: {
    label: '현대 지도',
    desc: '현대 국가·도시·도로가 선명하게 표시된 현대 대조 지도',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}',
    maxZoom: 18,
    attribution: 'Tiles &copy; Esri',
  },
};

const LAYER_ORDER: MapLayerKey[] = ['topo', 'relief', 'satellite', 'modern'];

// Major Biblical reference anchors shown subtly on single-point locator maps for instant orientation
const REFERENCE_ANCHORS: { id: string; name: string; lat: number; lon: number }[] = [
  { id: 'PLACE.JERUSALEM', name: '예루살렘', lat: 31.778, lon: 35.235 },
  { id: 'PLACE.GALILEE_SEA', name: '갈릴리 바다', lat: 32.823, lon: 35.583 },
  { id: 'PLACE.SALT_SEA', name: '염해', lat: 31.50, lon: 35.48 },
  { id: 'PLACE.DAMASCUS', name: '다메섹', lat: 33.513, lon: 36.292 },
  { id: 'PLACE.SINAI', name: '시내 산', lat: 28.539, lon: 33.975 },
  { id: 'PLACE.BABYLON', name: '바벨론', lat: 32.542, lon: 44.421 },
  { id: 'PLACE.NINEVEH', name: '니느웨', lat: 36.359, lon: 43.153 },
  { id: 'PLACE.SUSA', name: '수산', lat: 32.189, lon: 48.258 },
  { id: 'PLACE.ANTIOCH_SYRIA', name: '안디옥', lat: 36.202, lon: 36.160 },
  { id: 'PLACE.EPHESUS', name: '에베소', lat: 37.941, lon: 27.341 },
  { id: 'PLACE.CORINTH', name: '고린도', lat: 37.906, lon: 22.880 },
  { id: 'PLACE.ROME', name: '로마', lat: 41.902, lon: 12.496 },
];

function getSavedLayer(): MapLayerKey {
  try {
    const v = localStorage.getItem(LAYER_STORAGE_KEY) as MapLayerKey | null;
    if (v && v in TILE_LAYERS) return v;
  } catch {
    // ignore storage errors
  }
  return 'topo';
}

function getEntityLatLon(ent?: UnifiedEntity): [number, number] | null {
  const g = ent?.geo;
  if (!g) return null;
  if (typeof g.lat === 'number' && typeof g.lon === 'number') return [g.lat, g.lon];
  if (Array.isArray(g.label_at) && g.label_at.length === 2) return [g.label_at[0], g.label_at[1]];
  return null;
}

function distDeg(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const dLat = lat1 - lat2;
  const dLon = (lon1 - lon2) * Math.cos(((lat1 + lat2) / 2) * (Math.PI / 180));
  return Math.hypot(dLat, dLon);
}

interface PlottedPoint {
  key: string;
  lat: number;
  lon: number;
  name: string;
  modern?: string;
  note?: string;
  orig?: string;
  kind: 'primary' | 'site' | 'ctx' | 'uncertain' | 'route';
  seq?: number;
  ref?: string;
  active?: boolean;
}

interface MapGeometry {
  points: PlottedPoint[];
  routeCoords: [number, number][];
  regionBounds: [[number, number], [number, number]] | null;
  uncertainCircle: { lat: number; lon: number; radiusMeters: number } | null;
  center: [number, number];
  defaultZoom: number;
}

function buildPopupHtml(pt: PlottedPoint): string {
  const parts: string[] = [];
  const head = pt.seq != null ? `<span style="color:#B87555;font-weight:800;margin-right:4px;">${pt.seq}.</span>${escHtml(pt.name)}` : escHtml(pt.name);
  parts.push(`<div style="font-weight:800;color:#263746;font-size:13px;">${head}${pt.orig ? ` <span style="font-weight:400;color:#6E695C;font-size:12px;">${escHtml(pt.orig)}</span>` : ''}</div>`);
  if (pt.modern) {
    parts.push(`<div style="margin-top:3px;font-size:11px;color:#567895;font-weight:600;">현대 위치: ${escHtml(pt.modern)}</div>`);
  }
  if (pt.note) {
    parts.push(`<div style="margin-top:4px;font-size:11.5px;color:#2C333B;line-height:1.45;">${escHtml(pt.note)}</div>`);
  }
  if (pt.ref) {
    parts.push(`<div style="margin-top:4px;font-size:10.5px;color:#658AA6;font-weight:600;">근거: ${escHtml(pt.ref)}</div>`);
  }
  parts.push(
    `<div style="margin-top:6px;padding-top:4px;border-top:1px solid #ECE7D9;display:flex;justify-content:space-between;align-items:center;font-size:10.5px;color:#8A8373;"><span>${pt.lat.toFixed(3)}°N, ${pt.lon.toFixed(3)}°E</span><a href="https://www.google.com/maps?q=${pt.lat},${pt.lon}" target="_blank" rel="noopener noreferrer" style="color:#B87555;font-weight:700;text-decoration:none;">구글 지도 ↗</a></div>`
  );
  return parts.join('');
}

function extractGeometry(
  asset: UnifiedAsset,
  entities: Record<string, UnifiedEntity>,
  highlightStop?: number | null
): MapGeometry {
  const points: PlottedPoint[] = [];
  const routeCoords: [number, number][] = [];
  let regionBounds: [[number, number], [number, number]] | null = null;
  let uncertainCircle: { lat: number; lon: number; radiusMeters: number } | null = null;

  const isRoute = asset.subtype === 'route' || (Array.isArray(asset.stops) && asset.stops.length > 0);
  const isLocator = asset.subtype === 'locator';

  const getOrig = (ent?: UnifiedEntity) => {
    const o = ent?.orig as Record<string, string | undefined> | undefined;
    return o?.hebrew || o?.heb || o?.greek || o?.grc || o?.aramaic || o?.arc || '';
  };

  // 1. Route map stops
  if (isRoute && Array.isArray(asset.stops)) {
    asset.stops.forEach((st, idx) => {
      const ent = st.place_id ? entities[st.place_id] : undefined;
      let latLon: [number, number] | null = null;
      if (Array.isArray(st.coord) && st.coord.length === 2) {
        const [lon, lat] = st.coord;
        if (Number.isFinite(lat) && Number.isFinite(lon)) latLon = [Number(lat), Number(lon)];
      } else if (ent) {
        latLon = getEntityLatLon(ent);
      }
      if (!latLon) return;
      routeCoords.push(latLon);
      const seq = st.sequence ?? idx + 1;
      points.push({
        key: `stop-${idx}`,
        lat: latLon[0],
        lon: latLon[1],
        name: st.name || ent?.display_name || ent?.name || `경유지 ${seq}`,
        modern: ent?.geo?.modern,
        note: st.note || ent?.note,
        orig: getOrig(ent),
        kind: 'route',
        seq,
        ref: st.reference,
        active: highlightStop != null && (highlightStop === idx || highlightStop === seq),
      });
    });
  }

  // 2. Locator map (single place/region + context places + auto nearby anchors)
  if (isLocator) {
    const mainEnt = asset.place_id ? entities[asset.place_id] : undefined;
    const m = asset.marker;
    let mainLatLon: [number, number] | null = null;

    if (m?.kind === 'region' && Array.isArray(m.extent) && m.extent.length === 2) {
      const [[lat1, lon1], [lat2, lon2]] = m.extent;
      regionBounds = [
        [Math.min(lat1, lat2), Math.min(lon1, lon2)],
        [Math.max(lat1, lat2), Math.max(lon1, lon2)],
      ];
      mainLatLon = Array.isArray(m.label_at)
        ? [m.label_at[0], m.label_at[1]]
        : [(lat1 + lat2) / 2, (lon1 + lon2) / 2];
    } else if (m?.kind === 'uncertain' && Array.isArray(m.candidates) && m.candidates.length > 0) {
      const c0 = m.candidates[0];
      mainLatLon = [c0.lat, c0.lon];
      uncertainCircle = { lat: c0.lat, lon: c0.lon, radiusMeters: 18000 };
    } else if (m && typeof m.lat === 'number' && typeof m.lon === 'number') {
      mainLatLon = [m.lat, m.lon];
    } else if (m && Array.isArray(m.label_at) && m.label_at.length === 2) {
      mainLatLon = [m.label_at[0], m.label_at[1]];
    } else if (mainEnt) {
      mainLatLon = getEntityLatLon(mainEnt);
      if (mainEnt.geo?.extent && mainEnt.geo.extent.length === 2) {
        const [[lat1, lon1], [lat2, lon2]] = mainEnt.geo.extent;
        regionBounds = [
          [Math.min(lat1, lat2), Math.min(lon1, lon2)],
          [Math.max(lat1, lat2), Math.max(lon1, lon2)],
        ];
      }
    }

    if (mainLatLon) {
      points.push({
        key: asset.place_id || 'main',
        lat: mainLatLon[0],
        lon: mainLatLon[1],
        name:
          mainEnt?.display_name ||
          mainEnt?.name ||
          asset.title.replace(/의 (위치|범위)$/, ''),
        modern: mainEnt?.geo?.modern,
        note: mainEnt?.note || asset.note,
        orig: getOrig(mainEnt),
        kind: m?.kind === 'uncertain' ? 'uncertain' : 'primary',
      });

      const seenCtx = new Set<string>([asset.place_id || '']);
      for (const cpId of asset.context_places || []) {
        if (seenCtx.has(cpId)) continue;
        const cp = entities[cpId];
        const cpLL = getEntityLatLon(cp);
        if (!cp || !cpLL) continue;
        seenCtx.add(cpId);
        points.push({
          key: `ctx-${cpId}`,
          lat: cpLL[0],
          lon: cpLL[1],
          name: cp.display_name || cp.name,
          modern: cp.geo?.modern,
          note: cp.note,
          orig: getOrig(cp),
          kind: 'ctx',
        });
      }

      // Auto-add up to 2 nearest major biblical landmarks if context is sparse, so user immediately knows where it sits
      if (seenCtx.size <= 2) {
        const nearby = REFERENCE_ANCHORS.filter((a) => !seenCtx.has(a.id))
          .map((a) => ({ ...a, d: distDeg(mainLatLon![0], mainLatLon![1], a.lat, a.lon) }))
          .filter((a) => a.d > 0.08 && a.d < 4.5)
          .sort((a, b) => a.d - b.d)
          .slice(0, 2);
        for (const a of nearby) {
          seenCtx.add(a.id);
          const ent = entities[a.id];
          points.push({
            key: `anchor-${a.id}`,
            lat: a.lat,
            lon: a.lon,
            name: a.name,
            modern: ent?.geo?.modern,
            note: ent?.note,
            kind: 'ctx',
          });
        }
      }
    }
  }

  // 3. Overview / Places map
  if (!isRoute && !isLocator && Array.isArray(asset.places)) {
    const seen = new Set<string>();
    for (const pid of asset.places) {
      if (seen.has(pid)) continue;
      const ent = entities[pid];
      const ll = getEntityLatLon(ent);
      if (!ent || !ll) continue;
      seen.add(pid);
      points.push({
        key: pid,
        lat: ll[0],
        lon: ll[1],
        name: ent.display_name || ent.name,
        modern: ent.geo?.modern,
        note: ent.note,
        orig: getOrig(ent),
        kind: 'site',
      });
    }
  }

  // Fallback center (Jerusalem)
  let center: [number, number] = [31.778, 35.235];
  let defaultZoom = 8;
  const primary = points.find((p) => p.kind === 'primary' || p.kind === 'uncertain');
  if (primary) {
    center = [primary.lat, primary.lon];
    defaultZoom = regionBounds ? 7 : 8;
  } else if (points.length > 0) {
    const avgLat = points.reduce((s, p) => s + p.lat, 0) / points.length;
    const avgLon = points.reduce((s, p) => s + p.lon, 0) / points.length;
    center = [avgLat, avgLon];
    defaultZoom = 7;
  }

  return { points, routeCoords, regionBounds, uncertainCircle, center, defaultZoom };
}

interface LeafletCanvasProps {
  geom: MapGeometry;
  layerKey: MapLayerKey;
  heightClass: string;
  interactiveWheel: boolean;
  focusKey: string | null;
  fitNonce: number;
}

function LeafletCanvas({
  geom,
  layerKey,
  heightClass,
  interactiveWheel,
  focusKey,
  fitNonce,
}: LeafletCanvasProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileRef = useRef<L.TileLayer | null>(null);
  const overlayRef = useRef<L.LayerGroup | null>(null);
  const markerByKeyRef = useRef<Map<string, L.Marker>>(new Map());

  const fitMapToGeometry = (map: L.Map, animate = false) => {
    const allLatLngs: [number, number][] = [];
    for (const pt of geom.points) allLatLngs.push([pt.lat, pt.lon]);
    if (geom.regionBounds) {
      allLatLngs.push(geom.regionBounds[0], geom.regionBounds[1]);
    }
    if (allLatLngs.length >= 2) {
      const bounds = L.latLngBounds(allLatLngs);
      map.fitBounds(bounds, {
        padding: [42, 42],
        maxZoom: geom.regionBounds ? 8 : 9,
        animate,
      });
    } else if (allLatLngs.length === 1) {
      map.setView(allLatLngs[0], geom.defaultZoom, { animate });
    } else {
      map.setView(geom.center, 7, { animate });
    }
  };

  // Initialize Leaflet map once
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const map = L.map(el, {
      center: geom.center,
      zoom: geom.defaultZoom,
      zoomControl: true,
      scrollWheelZoom: interactiveWheel,
      attributionControl: true,
      minZoom: 3,
      maxZoom: 18,
    });
    mapRef.current = map;

    const overlay = L.layerGroup().addTo(map);
    overlayRef.current = overlay;

    const ro = new ResizeObserver(() => {
      map.invalidateSize({ animate: false });
    });
    ro.observe(el);

    const timer = window.setTimeout(() => {
      map.invalidateSize({ animate: false });
    }, 80);

    return () => {
      window.clearTimeout(timer);
      ro.disconnect();
      map.remove();
      mapRef.current = null;
      tileRef.current = null;
      overlayRef.current = null;
      markerByKeyRef.current.clear();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [interactiveWheel]);

  // Swap tile layer smoothly on layerKey change
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (tileRef.current) {
      map.removeLayer(tileRef.current);
      tileRef.current = null;
    }
    const cfg = TILE_LAYERS[layerKey];
    const tile = L.tileLayer(cfg.url, {
      maxZoom: cfg.maxZoom,
      attribution: cfg.attribution,
      crossOrigin: true,
    });
    tile.addTo(map);
    tileRef.current = tile;
    if (map.getZoom() > cfg.maxZoom) {
      map.setZoom(cfg.maxZoom);
    }
  }, [layerKey]);

  // Draw markers, route polylines, and region overlays whenever geometry changes
  useEffect(() => {
    const map = mapRef.current;
    const overlay = overlayRef.current;
    if (!map || !overlay) return;

    overlay.clearLayers();
    markerByKeyRef.current.clear();

    // Region shaded rectangle
    if (geom.regionBounds) {
      L.rectangle(geom.regionBounds, {
        color: '#B87555',
        weight: 2,
        dashArray: '6 5',
        fillColor: '#B87555',
        fillOpacity: 0.16,
      }).addTo(overlay);
    }

    // Uncertain radius ring
    if (geom.uncertainCircle) {
      L.circle([geom.uncertainCircle.lat, geom.uncertainCircle.lon], {
        radius: geom.uncertainCircle.radiusMeters,
        color: '#B87555',
        weight: 2,
        dashArray: '5 5',
        fillColor: '#B87555',
        fillOpacity: 0.14,
      }).addTo(overlay);
    }

    // Route path (halo + terracotta dashed line)
    if (geom.routeCoords.length >= 2) {
      L.polyline(geom.routeCoords, {
        color: '#FFFFFF',
        weight: 6,
        opacity: 0.75,
        lineCap: 'round',
        lineJoin: 'round',
      }).addTo(overlay);
      L.polyline(geom.routeCoords, {
        color: '#B87555',
        weight: 3.2,
        opacity: 0.95,
        dashArray: '8 6',
        lineCap: 'round',
        lineJoin: 'round',
      }).addTo(overlay);
    }

    const permanentLabels = geom.points.length <= 12;

    // Render markers (ctx first so primary/route stay on top)
    const sorted = [...geom.points].sort((a, b) => {
      const rank = (k: PlottedPoint['kind']) =>
        k === 'ctx' ? 0 : k === 'site' ? 1 : k === 'route' ? 2 : 3;
      return rank(a.kind) - rank(b.kind);
    });

    for (const pt of sorted) {
      let html = '';
      let size: [number, number] = [14, 14];
      let zIndexOffset = 0;

      if (pt.kind === 'primary') {
        html = `<div class="ieum-pin-primary"></div>`;
        size = [22, 22];
        zIndexOffset = 500;
      } else if (pt.kind === 'uncertain') {
        html = `<div class="ieum-pin-uncertain">?</div>`;
        size = [18, 18];
        zIndexOffset = 450;
      } else if (pt.kind === 'route') {
        html = `<div class="ieum-route-num${pt.active ? ' is-active' : ''}">${pt.seq ?? ''}</div>`;
        size = [22, 22];
        zIndexOffset = pt.active ? 600 : 350;
      } else if (pt.kind === 'ctx') {
        html = `<div class="ieum-pin-ctx"></div>`;
        size = [9, 9];
        zIndexOffset = 100;
      } else {
        html = `<div class="ieum-pin-site"></div>`;
        size = [13, 13];
        zIndexOffset = 250;
      }

      const icon = L.divIcon({
        className: 'ieum-pin-wrap',
        html,
        iconSize: size,
        iconAnchor: [size[0] / 2, size[1] / 2],
      });

      const marker = L.marker([pt.lat, pt.lon], { icon, zIndexOffset }).addTo(overlay);
      marker.bindPopup(buildPopupHtml(pt), { maxWidth: 270 });

      const showPermanent =
        pt.kind === 'primary' ||
        pt.kind === 'uncertain' ||
        pt.kind === 'ctx' ||
        pt.active ||
        permanentLabels;

      const tooltipCls =
        pt.kind === 'primary' || pt.kind === 'uncertain' || pt.active
          ? 'ieum-map-tooltip ieum-map-tooltip-main'
          : pt.kind === 'ctx'
            ? 'ieum-map-tooltip ieum-map-tooltip-ctx'
            : 'ieum-map-tooltip';

      marker.bindTooltip(pt.name, {
        permanent: showPermanent,
        direction: 'top',
        offset: [0, -Math.ceil(size[1] / 2) - 2],
        className: tooltipCls,
      });

      markerByKeyRef.current.set(pt.key, marker);
    }

    fitMapToGeometry(map, false);
    const t = window.setTimeout(() => map.invalidateSize({ animate: false }), 60);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [geom]);

  // Refit view when user clicks "전체 보기"
  useEffect(() => {
    if (fitNonce === 0) return;
    const map = mapRef.current;
    if (map) fitMapToGeometry(map, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fitNonce]);

  // Fly to a specific stop/place when user clicks a chip or table row
  useEffect(() => {
    if (!focusKey) return;
    const map = mapRef.current;
    const marker = markerByKeyRef.current.get(focusKey);
    if (!map || !marker) return;
    const ll = marker.getLatLng();
    map.flyTo(ll, Math.max(map.getZoom(), 9), { duration: 0.5 });
    marker.openPopup();
  }, [focusKey]);

  return (
    <div
      className={`ieum-leaflet-wrap relative w-full overflow-hidden rounded-xl border border-[var(--line)] ${heightClass}`}
    >
      <div ref={containerRef} className="absolute inset-0 h-full w-full" />
    </div>
  );
}

interface AtlasMapProps {
  asset: UnifiedAsset;
  entities: Record<string, UnifiedEntity>;
  highlightStop?: number | null;
}

export function AtlasMap({ asset, entities, highlightStop }: AtlasMapProps) {
  const [layerKey, setLayerKey] = useState<MapLayerKey>(getSavedLayer);
  const [zoomed, setZoomed] = useState(false);
  const [focusKey, setFocusKey] = useState<string | null>(null);
  const [fitNonce, setFitNonce] = useState(0);

  const hasCustomSvg = typeof asset.svg === 'string' && asset.svg.includes('<svg');
  const geom = useMemo(
    () => extractGeometry(asset, entities, highlightStop),
    [asset, entities, highlightStop]
  );
  const hasGeoPoints = geom.points.length > 0 || geom.regionBounds !== null;

  // Prefer interactive Leaflet map whenever real GPS coordinates exist; allow switching to custom SVG diagram if provided
  const [viewSvg, setViewSvg] = useState<boolean>(!hasGeoPoints && hasCustomSvg);

  const selectLayer = (k: MapLayerKey) => {
    setLayerKey(k);
    setViewSvg(false);
    try {
      localStorage.setItem(LAYER_STORAGE_KEY, k);
    } catch {
      // ignore
    }
  };

  const isRoute = asset.subtype === 'route' || (Array.isArray(asset.stops) && asset.stops.length > 0);
  const cleanSvg = useMemo(() => (hasCustomSvg ? sanitizeSvg(asset.svg || '') : ''), [hasCustomSvg, asset.svg]);

  // Google Maps link for primary point / center
  const gmapsUrl = `https://www.google.com/maps?q=${geom.center[0]},${geom.center[1]}&z=${geom.defaultZoom}`;

  const renderToolbar = (inModal = false) => (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--line-soft)] bg-[var(--paper)] px-2.5 py-1.5 text-[11px]">
      <div className="flex flex-wrap items-center gap-1">
        <Layers className="mr-0.5 h-3.5 w-3.5 text-[var(--gold)]" />
        {hasGeoPoints &&
          LAYER_ORDER.map((k) => {
            const on = !viewSvg && layerKey === k;
            return (
              <button
                key={k}
                type="button"
                title={TILE_LAYERS[k].desc}
                onClick={() => selectLayer(k)}
                className={`rounded-md px-2 py-0.5 font-semibold transition-colors ${
                  on
                    ? 'bg-[var(--navy)] text-white shadow-2xs'
                    : 'bg-[var(--card)] text-[var(--ink-soft)] border border-[var(--line-soft)] hover:text-[var(--navy)]'
                }`}
              >
                {TILE_LAYERS[k].label}
              </button>
            );
          })}
        {hasCustomSvg && (
          <button
            type="button"
            onClick={() => setViewSvg(true)}
            className={`rounded-md px-2 py-0.5 font-semibold transition-colors ${
              viewSvg
                ? 'bg-[var(--gold)] text-white shadow-2xs'
                : 'bg-[var(--card)] text-[var(--ink-soft)] border border-[var(--line-soft)] hover:text-[var(--navy)]'
            }`}
          >
            도해 SVG
          </button>
        )}
      </div>

      <div className="flex items-center gap-1.5">
        {hasGeoPoints && !viewSvg && (
          <>
            <button
              type="button"
              onClick={() => {
                setFocusKey(null);
                setFitNonce((n) => n + 1);
              }}
              title="모든 지점이 보이도록 화면 맞춤"
              className="inline-flex items-center gap-1 rounded-md border border-[var(--line)] bg-[var(--card)] px-2 py-0.5 font-semibold text-[var(--navy)] hover:bg-[var(--night-2)]"
            >
              <LocateFixed className="h-3 w-3" /> 전체 보기
            </button>
            <a
              href={gmapsUrl}
              target="_blank"
              rel="noopener noreferrer"
              title="구글 지도에서 실제 위치 열기"
              className="inline-flex items-center gap-1 rounded-md border border-[var(--line)] bg-[var(--card)] px-2 py-0.5 font-semibold text-[var(--blue)] hover:bg-[var(--blue-soft)]"
            >
              <ExternalLink className="h-3 w-3" /> 구글 지도
            </a>
          </>
        )}
        {!inModal && (
          <button
            type="button"
            onClick={() => setZoomed(true)}
            className="inline-flex items-center gap-1 rounded-md border border-[var(--line)] bg-[var(--card)] px-2 py-0.5 font-semibold text-[var(--navy)] hover:bg-[var(--gold-soft)]"
          >
            <Maximize2 className="h-3 w-3" /> 크게 보기
          </button>
        )}
      </div>
    </div>
  );

  // Pure SVG schematic with no GPS coordinates
  if (!hasGeoPoints && hasCustomSvg) {
    return (
      <div className="space-y-2">
        {renderToolbar(false)}
        <div className="relative overflow-hidden rounded-xl border border-[var(--line-soft)] bg-[#F5F2EA]">
          <div className="mapwrap" dangerouslySetInnerHTML={{ __html: cleanSvg }} />
        </div>
        {asset.note && (
          <p className="rounded-lg bg-[var(--paper)] px-3 py-2 text-xs text-[var(--ink-soft)]">
            {asset.note}
          </p>
        )}
        {zoomed && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs"
            onClick={() => setZoomed(false)}
          >
            <div
              className="relative flex max-h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-[var(--line)] bg-[#F5F2EA] p-4 shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="mb-2 flex shrink-0 items-center justify-between gap-2">
                <h4 className="text-sm font-bold text-[var(--navy)]">{asset.title}</h4>
                <button
                  type="button"
                  onClick={() => setZoomed(false)}
                  className="inline-flex items-center gap-1 rounded-lg border border-[var(--line)] bg-white px-2.5 py-1 text-xs font-semibold text-[var(--navy)]"
                >
                  <X className="h-3.5 w-3.5" /> 닫기
                </button>
              </div>
              <div className="min-h-0 flex-1 overflow-auto">
                <div className="mapwrap" dangerouslySetInnerHTML={{ __html: cleanSvg }} />
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-2.5">
      {renderToolbar(false)}

      {viewSvg && hasCustomSvg ? (
        <div className="relative overflow-hidden rounded-xl border border-[var(--line-soft)] bg-[#F5F2EA]">
          <div className="mapwrap" dangerouslySetInnerHTML={{ __html: cleanSvg }} />
        </div>
      ) : (
        <LeafletCanvas
          geom={geom}
          layerKey={layerKey}
          heightClass="h-[340px]"
          interactiveWheel={false}
          focusKey={focusKey}
          fitNonce={fitNonce}
        />
      )}

      {/* Interactive quick-focus chips for overview places maps */}
      {!isRoute && geom.points.filter((p) => p.kind !== 'ctx').length > 1 && !viewSvg && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--ink-soft)]">
            <Compass className="h-3 w-3 text-[var(--gold)]" /> 지명 클릭 이동:
          </span>
          {geom.points
            .filter((p) => p.kind !== 'ctx')
            .map((pt) => (
              <button
                key={pt.key}
                type="button"
                onClick={() => setFocusKey(pt.key)}
                className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold transition-colors ${
                  focusKey === pt.key
                    ? 'border-[var(--navy)] bg-[var(--navy)] text-white'
                    : 'border-[var(--line)] bg-[var(--paper)] text-[var(--navy)] hover:bg-[var(--gold-soft)]'
                }`}
              >
                {pt.name}
              </button>
            ))}
        </div>
      )}

      {/* Interactive route itinerary table (click any stop to fly to it on the map!) */}
      {isRoute && Array.isArray(asset.stops) && asset.stops.length > 0 && (
        <div className="overflow-x-auto rounded-lg border border-[var(--line-soft)]">
          <table className="w-full border-collapse text-xs">
            <thead>
              <tr className="bg-[var(--navy)] text-left text-white">
                <th className="w-10 px-2 py-1.5 font-bold text-center">순서</th>
                <th className="px-2.5 py-1.5 font-bold">장소 (클릭 시 이동)</th>
                <th className="px-2.5 py-1.5 font-bold">근거</th>
                <th className="px-2.5 py-1.5 font-bold">비고</th>
              </tr>
            </thead>
            <tbody>
              {asset.stops.map((st, idx) => {
                const ent = st.place_id ? entities[st.place_id] : undefined;
                const stopKey = `stop-${idx}`;
                const isHl =
                  focusKey === stopKey ||
                  (highlightStop != null && (highlightStop === idx || highlightStop === st.sequence));
                return (
                  <tr
                    key={idx}
                    onClick={() => {
                      setViewSvg(false);
                      setFocusKey(stopKey);
                    }}
                    className={`cursor-pointer border-b border-[var(--line-soft)] transition-colors ${
                      isHl ? 'bg-[var(--gold-soft)] font-semibold' : 'hover:bg-[var(--paper)]'
                    }`}
                  >
                    <td className="px-2 py-1.5 text-center font-bold text-[var(--gold)] tabular-nums">
                      {st.sequence ?? idx + 1}
                    </td>
                    <td className="px-2.5 py-1.5 font-bold text-[var(--navy)] whitespace-nowrap">
                      {st.name || ent?.name || '—'}
                      {ent?.geo?.modern && (
                        <span className="ml-1.5 font-normal text-[10.5px] text-[var(--ink-soft)]">
                          ({ent.geo.modern})
                        </span>
                      )}
                    </td>
                    <td className="px-2.5 py-1.5 text-[var(--blue)] whitespace-nowrap">
                      {st.reference || '—'}
                    </td>
                    <td className="px-2.5 py-1.5 text-[var(--ink-soft)]">{st.note || ''}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {asset.note && (
        <p className="rounded-lg bg-[var(--paper)] px-3 py-2 text-xs text-[var(--ink-soft)]">
          {asset.note}
        </p>
      )}

      {/* Fullscreen interactive lightbox modal */}
      {zoomed && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs"
          onClick={() => setZoomed(false)}
        >
          <div
            className="relative flex h-[88vh] w-full max-w-6xl flex-col gap-2 overflow-hidden rounded-2xl border border-[var(--line)] bg-[var(--paper)] p-3.5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex shrink-0 items-center justify-between gap-2">
              <div className="min-w-0">
                <h4 className="truncate text-sm font-bold text-[var(--navy)]">{asset.title}</h4>
                <p className="text-[11px] text-[var(--ink-soft)]">
                  마우스 휠로 확대·축소, 드래그로 이동, 핀을 클릭하면 상세 설명과 구글 지도 링크가 열립니다.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setZoomed(false)}
                className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[var(--line)] bg-white px-2.5 py-1 text-xs font-semibold text-[var(--navy)] hover:bg-[var(--night-2)]"
              >
                <X className="h-3.5 w-3.5" /> 닫기
              </button>
            </div>
            <div className="shrink-0">{renderToolbar(true)}</div>
            <div className="relative flex min-h-0 flex-1 flex-col">
              {viewSvg && hasCustomSvg ? (
                <div className="min-h-0 flex-1 overflow-auto rounded-xl border border-[var(--line)] bg-[#F5F2EA]">
                  <div className="mapwrap" dangerouslySetInnerHTML={{ __html: cleanSvg }} />
                </div>
              ) : (
                <LeafletCanvas
                  geom={geom}
                  layerKey={layerKey}
                  heightClass="min-h-0 flex-1"
                  interactiveWheel={true}
                  focusKey={focusKey}
                  fitNonce={fitNonce}
                />
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
