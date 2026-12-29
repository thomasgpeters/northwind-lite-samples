// A simple map drawn from data inside the app (state outlines, lakes, highways, city names),
// so the demo never shows an empty screen. It sits under the satellite and street images:
// wherever those load they cover it, wherever they can't (offline, slow network) it shows.
import raw from "./data/offline.json";

type Pt = [number, number];

export interface OfflineData {
  land: { name: string; rings: Pt[][] }[];
  lakes: Pt[][];
  roads: Pt[][];
  /** name, lat, lng, rank (1 = biggest) */
  cities: [string, number, number, number][];
}

export const OFFLINE = raw as unknown as OfflineData;

export const OFFLINE_COLORS = {
  water: "#06121e",
  land: "#1d3349",
  border: "#2c4a63",
  road: "#3d5d78",
  label: "#a9bccd",
};
