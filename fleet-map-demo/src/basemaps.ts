// Map backgrounds. Both from Esri's public tile services, which need no key for demos; the credit
// line on screen is required by the provider.

export interface Layer {
  url: string;
  opacity?: number;
}

const ESRI = "https://server.arcgisonline.com/ArcGIS/rest/services";

export const SATELLITE: Layer[] = [
  { url: `${ESRI}/World_Imagery/MapServer/tile/{z}/{y}/{x}` },
  { url: `${ESRI}/Reference/World_Transportation/MapServer/tile/{z}/{y}/{x}`, opacity: 0.6 },
  { url: `${ESRI}/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}` },
];

export const STREET: Layer[] = [{ url: `${ESRI}/World_Street_Map/MapServer/tile/{z}/{y}/{x}` }];

export const CREDITS = {
  satellite: "Esri, Maxar, Earthstar Geographics",
  street: "Esri, HERE, Garmin, © OpenStreetMap contributors",
};
