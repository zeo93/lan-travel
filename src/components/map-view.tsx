"use client";
import { useEffect, useRef } from "react";
import type * as L from "leaflet";
import { CATEGORY_META } from "@/lib/constants";
import type { PlaceCategory } from "@/lib/types";

export interface MapMarker {
  id: string; lat: number; lon: number; name: string; category: PlaceCategory;
  /** numero d'ordine nella giornata (opzionale) */
  n?: number; subtitle?: string; color?: string; href?: string;
}
export interface MapRoute { points: [number, number][]; color?: string; dashed?: boolean; }

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

interface Props {
  markers: MapMarker[];
  routes?: MapRoute[];
  center?: { lat: number; lon: number };
  selectedId?: string | null;
  onSelect?: (id: string) => void;
  onOpen?: (href: string) => void;
  user?: { lat: number; lon: number } | null;
  className?: string;
}

/** Mappa Leaflet + tile OpenStreetMap (nessuna chiave API). Marker personalizzati, popup, percorsi. */
export default function MapView({ markers, routes = [], center, selectedId, onSelect, onOpen, user, className }: Props) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const layer = useRef<L.LayerGroup | null>(null);
  const lib = useRef<typeof L | null>(null);
  const markerRefs = useRef<Record<string, L.Marker>>({});
  const fitted = useRef("");
  const cb = useRef({ onSelect, onOpen });
  cb.current = { onSelect, onOpen };

  useEffect(() => {
    let dead = false;
    (async () => {
      const Lf = (await import("leaflet")).default;
      if (dead || !el.current || map.current) return;
      lib.current = Lf;
      const m = Lf.map(el.current, { zoomControl: false, attributionControl: true }).setView([center?.lat ?? 41.9, center?.lon ?? 12.5], 13);
      Lf.control.zoom({ position: "bottomright" }).addTo(m);
      Lf.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' }).addTo(m);
      layer.current = Lf.layerGroup().addTo(m);
      map.current = m;
      m.on("popupopen", (e) => {
        const btn = (e.popup.getElement() as HTMLElement | undefined)?.querySelector<HTMLElement>("[data-open]");
        btn?.addEventListener("click", () => cb.current.onOpen?.(btn.dataset.open!));
      });
      setTimeout(() => m.invalidateSize(), 50);
      draw();
    })();
    return () => { dead = true; map.current?.remove(); map.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function draw() {
    const Lf = lib.current, m = map.current, g = layer.current;
    if (!Lf || !m || !g) return;
    g.clearLayers();
    markerRefs.current = {};
    const bounds: [number, number][] = [];
    for (const r of routes) {
      if (r.points.length < 2) continue;
      Lf.polyline(r.points, { color: "#fff", weight: 8, opacity: 0.9 }).addTo(g);
      Lf.polyline(r.points, { color: r.color ?? "#0f766e", weight: 5, opacity: 0.95, dashArray: r.dashed ? "2 10" : undefined, lineCap: "round" }).addTo(g);
      bounds.push(...r.points);
    }
    for (const mk of markers) {
      const color = mk.color ?? CATEGORY_META[mk.category].color;
      const icon = Lf.divIcon({
        className: "", iconSize: [32, 32], iconAnchor: [16, 30], popupAnchor: [0, -28],
        html: `<div class="pin" style="background:${color};${mk.id === selectedId ? "transform:rotate(-45deg) scale(1.25);z-index:999" : ""}"><span>${mk.n ?? CATEGORY_META[mk.category].emoji}</span></div>`,
      });
      const popup = `<div style="min-width:170px"><div style="font-weight:700;font-size:15px;line-height:1.25">${esc(mk.name)}</div>
        <div style="font-size:12px;opacity:.7;margin-top:2px">${CATEGORY_META[mk.category].label}${mk.subtitle ? " · " + esc(mk.subtitle) : ""}</div>
        ${mk.href ? `<button data-open="${esc(mk.href)}" style="margin-top:10px;width:100%;padding:8px 12px;border-radius:12px;border:0;background:#0f766e;color:#fff;font-weight:600;cursor:pointer">Scheda completa</button>` : ""}</div>`;
      const marker = Lf.marker([mk.lat, mk.lon], { icon, title: mk.name, riseOnHover: true }).bindPopup(popup, { closeButton: false }).addTo(g);
      marker.on("click", () => cb.current.onSelect?.(mk.id));
      markerRefs.current[mk.id] = marker;
      bounds.push([mk.lat, mk.lon]);
    }
    if (user) {
      Lf.circleMarker([user.lat, user.lon], { radius: 8, color: "#fff", weight: 3, fillColor: "#2563eb", fillOpacity: 1 }).bindTooltip("Sei qui").addTo(g);
    }
    const sig = markers.map((x) => x.id).join(",") + "|" + routes.length;
    if (fitted.current !== sig) {
      fitted.current = sig;
      if (bounds.length > 1) m.fitBounds(bounds, { padding: [48, 48], maxZoom: 16, animate: true });
      else if (bounds.length === 1) m.setView(bounds[0], 15);
      else if (center) m.setView([center.lat, center.lon], 13);
    }
  }

  useEffect(draw, [markers, routes, selectedId, user, center?.lat, center?.lon]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!selectedId) return;
    const mk = markerRefs.current[selectedId];
    if (mk && map.current) { map.current.panTo(mk.getLatLng(), { animate: true }); mk.openPopup(); }
  }, [selectedId]);

  return <div ref={el} className={className ?? "h-full w-full"} role="application" aria-label="Mappa interattiva" />;
}
