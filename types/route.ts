export type GeoPoint = {
  lat: number;
  lng: number;
  label: string;
};

export type GeocodeResult = {
  lat: number;
  lng: number;
  label: string;
  displayName: string;
};

export type RouteStep = {
  instruction: string;
  distanceMeters: number;
  durationSeconds: number;
};

export type RouteOption = {
  id: string;
  label: string;
  summary: string;
  distanceMeters: number;
  durationSeconds: number;
  coordinates: [number, number][];
  steps: RouteStep[];
};
