import { describe, expect, it } from "vitest";
import { bearing, makeRoute, miles, pointAt, truckAt, type LatLng } from "./sim";
import { ROUTES, TRUCKS } from "./fleet";

const line: LatLng[] = [[30, -97], [31, -97], [31, -96]];

describe("sim", () => {
  it("measures miles and bearings", () => {
    expect(miles([30, -97], [31, -97])).toBeCloseTo(69.1, 0);
    expect(bearing([30, -97], [31, -97])).toBeCloseTo(0, 0);
    expect(bearing([31, -97], [31, -96])).toBeCloseTo(90, 0);
  });
  it("finds a point along the route", () => {
    const r = makeRoute("A", "B", line);
    const mid = pointAt(r, r.cum[1] / 2);
    expect(mid.pos[0]).toBeCloseTo(30.5, 3);
    expect(pointAt(r, -5).pos).toEqual(line[0]);
    expect(pointAt(r, r.miles + 5).pos[1]).toBeCloseTo(-96, 6);
  });
  it("drives out and back without end", () => {
    const r = makeRoute("A", "B", line);
    const spec = { id: "T", route: 0, start: 0, mph: 60 };
    const out = truckAt(spec, r, 0.5);
    expect(out.heading).toBe("B");
    const back = truckAt(spec, r, (r.miles + 30) / 60);
    expect(back.heading).toBe("A");
    expect(back.milesLeft).toBeCloseTo(r.miles - 30, -1);
    const later = truckAt(spec, r, 1000);
    expect(later.pos[0]).toBeGreaterThanOrEqual(30);
    expect(later.pos[0]).toBeLessThanOrEqual(31);
  });
  it("every truck is on a route that exists", () => {
    expect(ROUTES.length).toBeGreaterThan(3);
    for (const t of TRUCKS) expect(ROUTES[t.route]).toBeDefined();
    for (const r of ROUTES) expect(r.miles).toBeGreaterThan(50);
  });
});
