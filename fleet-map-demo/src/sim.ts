// Trucks moving along road polylines. Pure: no map, no clock.

export type LatLng = [number, number];

export interface Route {
  from: string;
  to: string;
  path: LatLng[];
  /** miles from the start to each vertex */
  cum: number[];
  miles: number;
}

export interface TruckSpec {
  id: string;
  route: number;
  /** where on the route it starts, 0..1 */
  start: number;
  /** cruising speed */
  mph: number;
}

export interface TruckState {
  id: string;
  pos: LatLng;
  /** degrees clockwise from north */
  bearing: number;
  mph: number;
  /** the city it is heading for */
  heading: string;
  /** the city it left */
  origin: string;
  milesLeft: number;
}

const EARTH_MI = 3958.76;

export function miles(a: LatLng, b: LatLng): number {
  const r = Math.PI / 180;
  const dLat = (b[0] - a[0]) * r;
  const dLng = (b[1] - a[1]) * r;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a[0] * r) * Math.cos(b[0] * r) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_MI * Math.asin(Math.sqrt(h));
}

export function bearing(a: LatLng, b: LatLng): number {
  const r = Math.PI / 180;
  const y = Math.sin((b[1] - a[1]) * r) * Math.cos(b[0] * r);
  const x = Math.cos(a[0] * r) * Math.sin(b[0] * r) - Math.sin(a[0] * r) * Math.cos(b[0] * r) * Math.cos((b[1] - a[1]) * r);
  return ((Math.atan2(y, x) / r) + 360) % 360;
}

export function makeRoute(from: string, to: string, path: LatLng[]): Route {
  const cum = [0];
  for (let i = 1; i < path.length; i++) cum.push(cum[i - 1] + miles(path[i - 1], path[i]));
  return { from, to, path, cum, miles: cum[cum.length - 1] };
}

/** The point `mi` miles along the route (clamped), and the direction of travel there. */
export function pointAt(route: Route, mi: number): { pos: LatLng; bearing: number } {
  const d = Math.max(0, Math.min(route.miles, mi));
  let i = 1;
  while (i < route.cum.length - 1 && route.cum[i] < d) i++;
  const a = route.path[i - 1];
  const b = route.path[i];
  const seg = route.cum[i] - route.cum[i - 1] || 1;
  const t = (d - route.cum[i - 1]) / seg;
  return { pos: [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], bearing: bearing(a, b) };
}

/**
 * Where a truck is after `hours` of driving: it runs out and back along its route without end,
 * with a gentle speed wobble so the fleet doesn't move in lockstep.
 */
export function truckAt(spec: TruckSpec, route: Route, hours: number): TruckState {
  const wobble = 1 + 0.06 * Math.sin(hours * 1.7 + spec.start * 20);
  const travelled = spec.start * 2 * route.miles + spec.mph * hours;
  const lap = 2 * route.miles;
  const m = ((travelled % lap) + lap) % lap;
  const outbound = m <= route.miles;
  const along = outbound ? m : lap - m;
  const p = pointAt(route, along);
  return {
    id: spec.id,
    pos: p.pos,
    bearing: outbound ? p.bearing : (p.bearing + 180) % 360,
    mph: Math.round(spec.mph * wobble),
    heading: outbound ? route.to : route.from,
    origin: outbound ? route.from : route.to,
    milesLeft: Math.round(outbound ? route.miles - along : along),
  };
}
