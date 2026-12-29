// The camera's script: a wide view of the whole network, then a few seconds riding along with one
// truck, then wide again, the next truck, and so on. The map changes between satellite and street
// at each wide view. Pure: give it the elapsed seconds, it says what the camera should be doing.

export type Basemap = "satellite" | "street";

export type Shot =
  | { kind: "overview"; basemap: Basemap; index: number }
  | { kind: "follow"; truck: number; basemap: Basemap; index: number };

export const OVERVIEW_S = 10;
export const FOLLOW_S = 18;
const CYCLE_S = OVERVIEW_S + FOLLOW_S;

export function shotAt(seconds: number, trucks: number): Shot {
  const n = Math.max(1, trucks);
  const s = Math.max(0, seconds);
  const cycle = Math.floor(s / CYCLE_S);
  const inCycle = s - cycle * CYCLE_S;
  // satellite first; each cycle swaps, so both maps get their turn
  const basemap: Basemap = cycle % 2 === 0 ? "satellite" : "street";
  if (inCycle < OVERVIEW_S) return { kind: "overview", basemap, index: cycle * 2 };
  // spread the picks so consecutive rides are on different routes
  return { kind: "follow", truck: (cycle * 3) % n, basemap, index: cycle * 2 + 1 };
}
