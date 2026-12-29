import { useEffect, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";

import { CREDITS, SATELLITE, STREET, type Layer } from "./basemaps";
import { HOURS_PER_SECOND, ROUTES, TRUCKS } from "./fleet";
import { drawOfflineMap } from "./offlineMap";
import { truckAt, type TruckState } from "./sim";
import { shotAt, type Basemap } from "./tour";

const FOLLOW_ZOOM = 9;
const ARROW = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2 20 21 12 16.5 4 21Z"/></svg>`;

function addLayers(map: L.Map, layers: Layer[], pane: string): L.TileLayer[] {
  return layers.map((l) =>
    L.tileLayer(l.url, { pane, maxNativeZoom: 19, maxZoom: 19, opacity: l.opacity ?? 1, keepBuffer: 4 }).addTo(map),
  );
}

/** Watches the map images: true while they load, false once they keep failing. */
function watchImages(layers: L.TileLayer[], onChange: (online: boolean) => void): void {
  let failures = 0;
  for (const layer of layers) {
    layer.on("tileload", () => {
      failures = 0;
      onChange(true);
    });
    layer.on("tileerror", () => {
      failures += 1;
      if (failures >= 4) onChange(false);
    });
  }
}

/** The whole demo: an edge-to-edge map that runs itself. Nothing to tap. */
export function MapDemo() {
  const el = useRef<HTMLDivElement | null>(null);
  const [basemap, setBasemap] = useState<Basemap>("satellite");
  const [focus, setFocus] = useState<TruckState | null>(null);
  const [online, setOnline] = useState(true);

  useEffect(() => {
    if (!el.current) return;
    const map = L.map(el.current, {
      zoomControl: false,
      attributionControl: false,
      dragging: false,
      touchZoom: false,
      scrollWheelZoom: false,
      doubleClickZoom: false,
      boxZoom: false,
      keyboard: false,
      zoomSnap: 0.25,
    });

    // two backgrounds in their own panes, cross-faded by CSS (demo.css)
    const satPane = map.createPane("sat");
    const streetPane = map.createPane("street");
    satPane.style.zIndex = streetPane.style.zIndex = "200";
    // the map drawn from the app's own data, under the images (offlineMap.ts)
    drawOfflineMap(map);
    watchImages([...addLayers(map, SATELLITE, "sat"), ...addLayers(map, STREET, "street")], setOnline);

    // the network, faintly, so the overview reads as a fleet on its lanes
    const all = L.latLngBounds([]);
    for (const r of ROUTES) {
      L.polyline(r.path, { color: "#38bdf8", weight: 6, opacity: 0.18, interactive: false }).addTo(map);
      L.polyline(r.path, { color: "#7dd3fc", weight: 2, opacity: 0.75, interactive: false }).addTo(map);
      r.path.forEach((p) => all.extend(p));
    }
    const overview = () => map.flyToBounds(all.pad(0.08), { duration: 3 });
    // A map placed before its box has a size ends up with no view (a blank screen on some
    // browsers): place it once the box is real, and again whenever it changes size.
    const sized = () => el.current !== null && el.current.clientWidth > 0 && el.current.clientHeight > 0;
    let placed = false;
    const place = () => {
      if (!sized()) return;
      map.invalidateSize({ animate: false });
      if (!placed) {
        map.fitBounds(all.pad(0.08));
        placed = true;
      }
    };
    map.setView([30.5, -97.5], 6); // a sane view until the box is measured
    place();
    const ro = new ResizeObserver(place);
    ro.observe(el.current);

    const markers = TRUCKS.map((t) =>
      L.marker([0, 0], {
        interactive: false,
        keyboard: false,
        icon: L.divIcon({
          className: "truck",
          iconSize: [0, 0],
          html: `<div class="truck__arrow">${ARROW}</div><div class="truck__tag">${t.id}</div>`,
        }),
      }).addTo(map),
    );

    const t0 = performance.now();
    let shotIndex = -1;
    let flying = false;
    let following = -1;
    let lastUi = 0;
    let raf = 0;
    map.on("movestart", () => (flying = true));
    map.on("moveend", () => (flying = false));

    const frame = (now: number) => {
      if (!placed) {
        place();
        raf = requestAnimationFrame(frame);
        return;
      }
      const secs = (now - t0) / 1000;
      const hours = secs * HOURS_PER_SECOND;
      const states = TRUCKS.map((t) => truckAt(t, ROUTES[t.route], hours));
      states.forEach((s, i) => {
        markers[i].setLatLng(s.pos);
        const node = markers[i].getElement();
        const arrow = node?.firstElementChild as HTMLElement | null;
        if (arrow) arrow.style.transform = `rotate(${s.bearing}deg)`;
        node?.classList.toggle("truck--focus", i === following);
      });

      const shot = shotAt(secs, TRUCKS.length);
      if (shot.index !== shotIndex) {
        shotIndex = shot.index;
        setBasemap(shot.basemap);
        if (shot.kind === "overview") {
          following = -1;
          setFocus(null);
          overview();
        } else {
          following = shot.truck;
          map.flyTo(states[following].pos, FOLLOW_ZOOM, { duration: 3 });
        }
      }
      if (following >= 0) {
        const s = states[following];
        if (!flying) map.setView(s.pos, map.getZoom(), { animate: false });
        if (now - lastUi > 250) {
          lastUi = now;
          setFocus(s);
        }
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      map.remove();
    };
  }, []);

  return (
    <div className={`demo demo--${basemap}`}>
      <div ref={el} className="demo__map" />
      <div className="demo__scrim" aria-hidden="true" />
      <div className="demo__brand">
        <span className="demo__live" aria-hidden="true" />
        Fleet live
        <span className="demo__tag">demo · time-lapse</span>
        {!online && <span className="demo__tag demo__tag--offline">offline map</span>}
      </div>
      <div className={`demo__card${focus ? " demo__card--on" : ""}`} aria-live="polite">
        {focus && (
          <>
            <div className="demo__truck">{focus.id}</div>
            <div className="demo__lane">
              {focus.origin} <span aria-hidden="true">→</span> {focus.heading}
            </div>
            <div className="demo__figures">
              <span><b>{focus.mph}</b> mph</span>
              <span><b>{focus.milesLeft}</b> mi to go</span>
            </div>
          </>
        )}
        {!focus && (
          <div className="demo__lane">
            <b>{TRUCKS.length}</b> trucks on <b>{ROUTES.length}</b> Texas lanes
          </div>
        )}
      </div>
      <div className="demo__credit">{online ? `© ${CREDITS[basemap]}` : "Map data: Natural Earth"}</div>
    </div>
  );
}
