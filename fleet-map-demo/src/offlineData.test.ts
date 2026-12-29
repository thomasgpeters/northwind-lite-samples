import { describe, expect, it } from "vitest";
import { OFFLINE } from "./offlineData";
import { ROUTES } from "./fleet";

describe("offline map data", () => {
  it("has the land, lakes, highways and cities", () => {
    expect(OFFLINE.land.some((a) => a.name === "Texas")).toBe(true);
    expect(OFFLINE.land.some((a) => a.name === "Mexico")).toBe(true);
    expect(OFFLINE.roads.length).toBeGreaterThan(100);
    expect(OFFLINE.lakes.length).toBeGreaterThan(0);
  });
  it("names every city a truck drives between", () => {
    const names = new Set(OFFLINE.cities.map((c) => c[0]));
    for (const r of ROUTES) {
      expect(names.has(r.from)).toBe(true);
      expect(names.has(r.to)).toBe(true);
    }
  });
  it("points are [lat, lng] in the Texas region", () => {
    const tx = OFFLINE.land.find((a) => a.name === "Texas")!;
    for (const [lat, lng] of tx.rings[0]) {
      expect(lat).toBeGreaterThan(25);
      expect(lat).toBeLessThan(37);
      expect(lng).toBeGreaterThan(-107);
      expect(lng).toBeLessThan(-93);
    }
  });
});
