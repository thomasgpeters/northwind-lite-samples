// The demo fleet: made-up trucks on real interstate shapes (Natural Earth roads, public domain).
import raw from "./data/routes.json";
import { makeRoute, type LatLng, type Route, type TruckSpec } from "./sim";

interface RawRoute { from: string; to: string; path: number[][] }

export const ROUTES: Route[] = (raw as RawRoute[]).map((r) => makeRoute(r.from, r.to, r.path.map(([lat, lng]) => [lat, lng] as LatLng)));

export const TRUCKS: TruckSpec[] = [
  { id: "T-101", route: 0, start: 0.1, mph: 64 },
  { id: "T-102", route: 0, start: 0.62, mph: 67 },
  { id: "T-204", route: 1, start: 0.3, mph: 66 },
  { id: "T-207", route: 1, start: 0.85, mph: 62 },
  { id: "T-310", route: 2, start: 0.45, mph: 68 },
  { id: "T-311", route: 2, start: 0.05, mph: 63 },
  { id: "T-415", route: 3, start: 0.2, mph: 60 },
  { id: "T-520", route: 4, start: 0.55, mph: 65 },
  { id: "T-622", route: 5, start: 0.35, mph: 66 },
  { id: "T-623", route: 5, start: 0.9, mph: 61 },
  { id: "T-730", route: 6, start: 0.7, mph: 64 },
];

/** Demo hours that pass per real second: a time-lapse, so the trucks visibly move. */
export const HOURS_PER_SECOND = 0.04;
