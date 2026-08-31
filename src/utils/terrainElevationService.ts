import { MapElevationSample, MapFeatureSet, MapGeographicZone } from '../types/map3d';

function polygonCenter(points: Array<{ lat: number; lng: number }>) {
  const total = points.reduce((sum, point) => ({ lat: sum.lat + point.lat, lng: sum.lng + point.lng }), { lat: 0, lng: 0 });
  return { lat: total.lat / points.length, lng: total.lng / points.length };
}

export async function fetchTerrainGeography(
  centerLat: number,
  centerLng: number,
  radiusMeters: number,
  features: Pick<MapFeatureSet, 'terrains'>
): Promise<{ samples: MapElevationSample[]; zones: MapGeographicZone[] }> {
  const gridSize = 5;
  const latitudes: number[] = [];
  const longitudes: number[] = [];
  const stepMeters = (radiusMeters * 2) / (gridSize - 1);
  const metersPerLng = 111320 * Math.max(0.2, Math.cos((centerLat * Math.PI) / 180));
  for (let row = 0; row < gridSize; row += 1) {
    for (let column = 0; column < gridSize; column += 1) {
      const northMeters = radiusMeters - row * stepMeters;
      const eastMeters = -radiusMeters + column * stepMeters;
      latitudes.push(centerLat + northMeters / 111000);
      longitudes.push(centerLng + eastMeters / metersPerLng);
    }
  }

  let samples: MapElevationSample[] = [];
  try {
    const response = await fetch('/api/elevation-proxy', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ latitudes, longitudes }),
    });
    if (response.ok) {
      const payload = await response.json() as { elevations?: number[] };
      if (Array.isArray(payload.elevations) && payload.elevations.length === latitudes.length) {
        samples = payload.elevations.map((elevationMeters, index) => ({
          lat: latitudes[index],
          lng: longitudes[index],
          elevationMeters: Number(elevationMeters),
        }));
      }
    }
  } catch {
    // Procedural terrain remains active when elevation data is unavailable.
  }

  const zones: MapGeographicZone[] = [];
  features.terrains.forEach((terrain) => {
    if (terrain.points.length < 3) return;
    const center = polygonCenter(terrain.points);
    if (terrain.category === 'forest') {
      zones.push({
        id: `dense_forest_${terrain.id}`,
        type: 'dense_forest',
        ...center,
        radiusMeters: 90,
        source: 'osm',
      });
    } else if (terrain.category === 'sand' || terrain.category === 'beach' || terrain.category === 'rock') {
      zones.push({
        id: `desert_${terrain.id}`,
        type: 'desert',
        ...center,
        radiusMeters: 110,
        source: 'osm',
      });
    }
  });

  if (samples.length > 0) {
    const elevations = samples.map((sample) => sample.elevationMeters);
    const minimum = Math.min(...elevations);
    const maximum = Math.max(...elevations);
    const relief = maximum - minimum;
    samples.forEach((sample, index) => {
      const row = Math.floor(index / gridSize);
      const column = index % gridSize;
      const neighbours = [
        row > 0 ? samples[index - gridSize] : undefined,
        row < gridSize - 1 ? samples[index + gridSize] : undefined,
        column > 0 ? samples[index - 1] : undefined,
        column < gridSize - 1 ? samples[index + 1] : undefined,
      ].filter(Boolean) as MapElevationSample[];
      const slope = neighbours.length > 0
        ? Math.max(...neighbours.map((other) => Math.abs(other.elevationMeters - sample.elevationMeters))) / stepMeters
        : 0;
      if (relief >= 6 && sample.elevationMeters <= minimum + relief * 0.28 && slope < 0.16) {
        zones.push({
          id: `valley_${index}`,
          type: 'valley',
          lat: sample.lat,
          lng: sample.lng,
          radiusMeters: Math.max(70, stepMeters * 0.7),
          elevationMeters: sample.elevationMeters,
          slope,
          source: 'elevation',
        });
      } else if (sample.elevationMeters >= maximum - relief * 0.24 || slope >= 0.16) {
        zones.push({
          id: `highland_${index}`,
          type: 'highland',
          lat: sample.lat,
          lng: sample.lng,
          radiusMeters: Math.max(65, stepMeters * 0.65),
          elevationMeters: sample.elevationMeters,
          slope,
          source: 'elevation',
        });
      }
    });
  }

  return { samples, zones: zones.slice(0, 18) };
}
