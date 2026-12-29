import { describe, expect, it } from "vitest";
import { FOLLOW_S, OVERVIEW_S, shotAt } from "./tour";

describe("tour", () => {
  it("opens wide on satellite, then rides along", () => {
    expect(shotAt(0, 5)).toMatchObject({ kind: "overview", basemap: "satellite" });
    expect(shotAt(OVERVIEW_S + 1, 5)).toMatchObject({ kind: "follow", truck: 0 });
  });
  it("swaps the map each cycle and moves to another truck", () => {
    const next = shotAt(OVERVIEW_S + FOLLOW_S + 1, 5);
    expect(next).toMatchObject({ kind: "overview", basemap: "street" });
    const ride = shotAt(2 * OVERVIEW_S + FOLLOW_S + 1, 5);
    expect(ride.kind === "follow" && ride.truck).toBe(3);
  });
  it("each shot has its own index, so the camera moves once per shot", () => {
    const seen = new Set<number>();
    for (let s = 0; s < 300; s += 1) seen.add(shotAt(s, 11).index);
    expect(seen.size).toBe(Math.ceil(300 / (OVERVIEW_S + FOLLOW_S)) * 2 - (300 % (OVERVIEW_S + FOLLOW_S) <= OVERVIEW_S ? 1 : 0));
  });
});
