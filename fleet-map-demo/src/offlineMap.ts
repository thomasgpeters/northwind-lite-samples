// Draws the offline map (data and colours in offlineData.ts). It sits under the satellite and
// street images: wherever those load they cover it, wherever they can't it shows.
import L from "leaflet";
import { OFFLINE, OFFLINE_COLORS, type OfflineData } from "./offlineData";

export function drawOfflineMap(map: L.Map, data: OfflineData = OFFLINE): void {
  const pane = "offline";
  const el = map.createPane(pane);
  el.style.zIndex = "150"; // under the map images (200)
  el.style.pointerEvents = "none";
  const renderer = L.canvas({ pane, padding: 0.5 });
  const c = OFFLINE_COLORS;

  for (const area of data.land) {
    L.polygon(area.rings, { renderer, pane, color: c.border, weight: 1, fillColor: c.land, fillOpacity: 1, interactive: false }).addTo(map);
  }
  for (const lake of data.lakes) {
    L.polygon(lake, { renderer, pane, stroke: false, fillColor: c.water, fillOpacity: 1, interactive: false }).addTo(map);
  }
  for (const road of data.roads) {
    L.polyline(road, { renderer, pane, color: c.road, weight: 1.2, opacity: 0.9, interactive: false }).addTo(map);
  }
  for (const [name, lat, lng, rank] of data.cities) {
    L.marker([lat, lng], {
      pane,
      interactive: false,
      keyboard: false,
      icon: L.divIcon({ className: `offline-city offline-city--r${rank}`, iconSize: [0, 0], html: `<span></span><b>${name}</b>` }),
    }).addTo(map);
  }
}
