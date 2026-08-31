const EARTH_RADIUS_METERS = 6378137;
const MAX_MERCATOR_LATITUDE = 85.05112878;

export interface WorldGridCell {
  id: string;
  x: number;
  y: number;
  centerLat: number;
  centerLng: number;
  sizeMeters: number;
}

export function geoToWorldMeters(lat: number, lng: number): { x: number; y: number } {
  const safeLat = Math.max(-MAX_MERCATOR_LATITUDE, Math.min(MAX_MERCATOR_LATITUDE, lat));
  const latitudeRadians = safeLat * Math.PI / 180;
  return {
    x: EARTH_RADIUS_METERS * lng * Math.PI / 180,
    y: EARTH_RADIUS_METERS * Math.log(Math.tan(Math.PI / 4 + latitudeRadians / 2)),
  };
}

export function worldMetersToGeo(x: number, y: number): { lat: number; lng: number } {
  return {
    lat: (2 * Math.atan(Math.exp(y / EARTH_RADIUS_METERS)) - Math.PI / 2) * 180 / Math.PI,
    lng: x / EARTH_RADIUS_METERS * 180 / Math.PI,
  };
}

export function getWorldGridCell(lat: number, lng: number, sizeMeters: number = 320): WorldGridCell {
  const world = geoToWorldMeters(lat, lng);
  const x = Math.floor(world.x / sizeMeters);
  const y = Math.floor(world.y / sizeMeters);
  const center = worldMetersToGeo((x + 0.5) * sizeMeters, (y + 0.5) * sizeMeters);
  return {
    id: `${sizeMeters}:${x}:${y}`,
    x,
    y,
    centerLat: center.lat,
    centerLng: center.lng,
    sizeMeters,
  };
}

