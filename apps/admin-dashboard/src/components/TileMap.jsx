// patch-tile-map: (same file in the supplier portal) a small map drawn inside the page, with no WebGL and no map library (OpenStreetMap's embed needs WebGL now).
// Map pictures: in mainland China from Amap (fast there; Amap's map is shifted from GPS, so the pin is shifted the same way), elsewhere from
// OpenStreetMap. Drag to move, + / − to zoom, ⌖ to come back to the pin.
import React, { useEffect, useRef, useState } from "react";

const TILE = 256;
const clampLat = (v) => Math.max(-85.05, Math.min(85.05, v));

// mainland China (the usual rough box; Taiwan, Hong Kong and Macau use GPS as is)
export function inChina(lat, lng) {
  if (lng < 72.004 || lng > 137.8347 || lat < 0.8293 || lat > 55.8271) return false;
  if (lat > 21.9 && lat < 25.4 && lng > 119.9 && lng < 122.1) return false;      // Taiwan
  if (lat > 22.13 && lat < 22.57 && lng > 113.8 && lng < 114.45) return false;      // Hong Kong, Macau
  return true;
}

// GPS (WGS-84) to the shifted Chinese system (GCJ-02) that Amap's map uses
export function toGcj(lat, lng) {
  const a = 6378245.0, ee = 0.00669342162296594323;
  const x = lng - 105.0, y = lat - 35.0;
  let dLat = -100.0 + 2.0 * x + 3.0 * y + 0.2 * y * y + 0.1 * x * y + 0.2 * Math.sqrt(Math.abs(x));
  dLat += (20.0 * Math.sin(6.0 * x * Math.PI) + 20.0 * Math.sin(2.0 * x * Math.PI)) * 2.0 / 3.0;
  dLat += (20.0 * Math.sin(y * Math.PI) + 40.0 * Math.sin(y / 3.0 * Math.PI)) * 2.0 / 3.0;
  dLat += (160.0 * Math.sin(y / 12.0 * Math.PI) + 320 * Math.sin(y * Math.PI / 30.0)) * 2.0 / 3.0;
  let dLng = 300.0 + x + 2.0 * y + 0.1 * x * x + 0.1 * x * y + 0.1 * Math.sqrt(Math.abs(x));
  dLng += (20.0 * Math.sin(6.0 * x * Math.PI) + 20.0 * Math.sin(2.0 * x * Math.PI)) * 2.0 / 3.0;
  dLng += (20.0 * Math.sin(x * Math.PI) + 40.0 * Math.sin(x / 3.0 * Math.PI)) * 2.0 / 3.0;
  dLng += (150.0 * Math.sin(x / 12.0 * Math.PI) + 300.0 * Math.sin(x / 30.0 * Math.PI)) * 2.0 / 3.0;
  const radLat = lat / 180.0 * Math.PI;
  let magic = Math.sin(radLat); magic = 1 - ee * magic * magic;
  const sqrtMagic = Math.sqrt(magic);
  dLat = (dLat * 180.0) / ((a * (1 - ee)) / (magic * sqrtMagic) * Math.PI);
  dLng = (dLng * 180.0) / (a / sqrtMagic * Math.cos(radLat) * Math.PI);
  return [lat + dLat, lng + dLng];
}

// the point in world pixels at a zoom level
export function worldPixel(lat, lng, z) {
  const n = TILE * 2 ** z;
  const s = Math.sin(clampLat(lat) * Math.PI / 180);
  return [((lng + 180) / 360) * n, (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * n];
}

export function tileUrl(china, x, y, z) {
  if (china) return `https://webrd0${1 + ((x + y) % 4)}.is.autonavi.com/appmaptile?lang=zh_cn&size=1&scale=1&style=8&x=${x}&y=${y}&z=${z}`;
  return `https://tile.openstreetmap.org/${z}/${x}/${y}.png`;
}

export default function TileMap({ lat, lng, height = 240, startZoom = 16, style }) {
  const box = useRef(null);
  const drag = useRef(null);
  const [width, setWidth] = useState(480);
  const [zoom, setZoom] = useState(startZoom);
  const [shift, setShift] = useState([0, 0]);      // how far the person dragged the map, in pixels
  const china = inChina(lat, lng);
  const [pLat, pLng] = china ? toGcj(lat, lng) : [lat, lng];

  useEffect(() => { setShift([0, 0]); }, [lat, lng, zoom]);
  useEffect(() => {
    const el = box.current;
    if (!el) return undefined;
    const measure = () => setWidth(el.clientWidth || 480);
    measure();
    if (typeof ResizeObserver === "undefined") return undefined;
    const ro = new ResizeObserver(measure); ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const [px, py] = worldPixel(pLat, pLng, zoom);
  const cx = px - shift[0], cy = py - shift[1];      // the world pixel at the middle of the box
  const left = cx - width / 2, top = cy - height / 2;
  const n = 2 ** zoom;
  const tiles = [];
  for (let ty = Math.floor(top / TILE); ty <= Math.floor((top + height) / TILE); ty++) {
    if (ty < 0 || ty >= n) continue;
    for (let tx = Math.floor(left / TILE); tx <= Math.floor((left + width) / TILE); tx++) {
      const wx = ((tx % n) + n) % n;
      tiles.push(<img key={`${zoom}-${tx}-${ty}`} data-testid="map-tile" src={tileUrl(china, wx, ty, zoom)} alt="" draggable={false}
        style={{ position: "absolute", left: tx * TILE - left, top: ty * TILE - top, width: TILE, height: TILE, userSelect: "none", pointerEvents: "none" }} />);
    }
  }
  const down = (e) => { drag.current = { x: e.clientX, y: e.clientY, s: shift }; e.currentTarget.setPointerCapture?.(e.pointerId); };
  const move = (e) => { const d = drag.current; if (d) setShift([d.s[0] + e.clientX - d.x, d.s[1] + e.clientY - d.y]); };
  const up = () => { drag.current = null; };
  const btn = { width: 32, height: 32, border: "1px solid #D5D9DF", background: "#fff", borderRadius: 8, fontSize: 18, fontWeight: 800, lineHeight: "28px", cursor: "pointer", color: "#0B3146", padding: 0 };
  return (
    <div ref={box} data-testid="tile-map" data-source={china ? "amap" : "osm"}
      onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
      style={{ position: "relative", overflow: "hidden", height, borderRadius: 12, border: "1px solid #E4E6EA", background: "#E9EDF1", cursor: drag.current ? "grabbing" : "grab", touchAction: "none", ...style }}>
      {tiles}
      <svg data-testid="map-pin" width="34" height="44" viewBox="0 0 34 44" style={{ position: "absolute", left: px - left - 17, top: py - top - 42, pointerEvents: "none", filter: "drop-shadow(0 2px 3px rgba(0,0,0,.35))" }}>
        <path d="M17 1C8.2 1 1 8 1 16.8 1 28.5 17 43 17 43s16-14.5 16-26.2C33 8 25.8 1 17 1z" fill="#0B3146" stroke="#fff" strokeWidth="2" />
        <circle cx="17" cy="16.5" r="6" fill="#F8B11B" />
      </svg>
      <div style={{ position: "absolute", right: 8, top: 8, display: "flex", flexDirection: "column", gap: 6 }} onPointerDown={(e) => e.stopPropagation()}>
        <button type="button" aria-label="Zoom in" data-testid="map-zoom-in" onClick={() => setZoom((z) => Math.min(18, z + 1))} style={btn}>+</button>
        <button type="button" aria-label="Zoom out" data-testid="map-zoom-out" onClick={() => setZoom((z) => Math.max(3, z - 1))} style={btn}>−</button>
        <button type="button" aria-label="Back to the pin" data-testid="map-recenter" onClick={() => setShift([0, 0])} style={{ ...btn, fontSize: 15 }}>⌖</button>
      </div>
      <div style={{ position: "absolute", right: 0, bottom: 0, background: "rgba(255,255,255,.85)", fontSize: 10, padding: "1px 6px", borderTopLeftRadius: 6, color: "#444", pointerEvents: "none" }}>
        {china ? "© 高德地图 AutoNavi" : "© OpenStreetMap contributors"}
      </div>
    </div>
  );
}
