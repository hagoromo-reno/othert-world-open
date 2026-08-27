import {
  MapFeatureSet,
  MapRoadSegment,
  MapTerrainPolygon,
  RoadCategory,
  TerrainCategory,
} from '../types/map3d';
import { BiomeType } from '../types/game';

// In-memory cache for fetched areas (keyed by rounded lat/lng)
const mapCache = new Map<string, MapFeatureSet>();

function getCacheKey(lat: number, lng: number): string {
  // Round to ~150 meters grid to prevent redundant fetches
  const rLat = lat.toFixed(3);
  const rLng = lng.toFixed(3);
  return `${rLat}_${rLng}`;
}

// Map OSM highway tag to RoadCategory & width
function parseHighwayCategory(tag: string): { category: RoadCategory; width: number } {
  switch (tag) {
    case 'motorway':
    case 'trunk':
      return { category: 'motorway', width: 6.0 };
    case 'primary':
      return { category: 'primary', width: 5.2 };
    case 'secondary':
      return { category: 'secondary', width: 4.4 };
    case 'tertiary':
      return { category: 'tertiary', width: 3.8 };
    case 'residential':
    case 'living_street':
    case 'unclassified':
      return { category: 'residential', width: 3.2 };
    case 'footway':
    case 'pedestrian':
    case 'path':
    case 'steps':
      return { category: 'footway', width: 2.0 };
    case 'cycleway':
      return { category: 'cycleway', width: 2.2 };
    case 'service':
    case 'track':
      return { category: 'service', width: 2.6 };
    default:
      return { category: 'residential', width: 3.0 };
  }
}

// Generate realistic deterministic procedural terrain & road network based on real GPS coordinates
export function generateProceduralMapFeatures(
  centerLat: number,
  centerLng: number,
  radiusMeters: number = 550,
  biome: BiomeType = 'primeval_forest'
): MapFeatureSet {
  const roads: MapRoadSegment[] = [];
  const terrains: MapTerrainPolygon[] = [];

  const rad = Math.PI / 180;
  const metersPerLat = 111000;
  const metersPerLng = 111320 * Math.cos(centerLat * rad || 1);

  const deltaLat = radiusMeters / metersPerLat;
  const deltaLng = radiusMeters / metersPerLng;

  // 1. Generate Main Avenues and Intersecting Street Grid aligned with real coordinates
  const gridSpacingMeters = 80;
  const stepLat = gridSpacingMeters / metersPerLat;
  const stepLng = gridSpacingMeters / metersPerLng;

  // Deterministic angle rotation based on coordinates
  const seedAngle = (Math.abs(Math.sin(centerLat * 1000 + centerLng * 500)) * 0.4 - 0.2);

  // Main Boulevard (North-South with slight curvature)
  const boulevardPoints: { lat: number; lng: number }[] = [];
  for (let t = -1.5; t <= 1.5; t += 0.2) {
    const curveOffset = Math.sin(t * 3) * (0.00012 * Math.cos(centerLng * 100));
    boulevardPoints.push({
      lat: centerLat + t * deltaLat,
      lng: centerLng + (t * deltaLng * seedAngle) + curveOffset,
    });
  }
  roads.push({
    id: `road_boulevard_${centerLat.toFixed(4)}`,
    name: 'Avenida Imperial',
    category: 'primary',
    points: boulevardPoints,
    width: 6.0,
  });

  // Cross Avenues (East-West)
  for (let i = -4; i <= 4; i++) {
    const offsetLat = i * stepLat * 0.9;
    const isMajor = i === 0 || i === 2 || i === -2;
    const roadPoints: { lat: number; lng: number }[] = [];

    for (let s = -1.5; s <= 1.5; s += 0.3) {
      const curveY = Math.cos(s * 2.5 + i) * 0.00008;
      roadPoints.push({
        lat: centerLat + offsetLat + curveY,
        lng: centerLng + s * deltaLng,
      });
    }

    roads.push({
      id: `road_cross_${i}_${centerLat.toFixed(4)}`,
      name: isMajor ? `Via Transversal ${i + 5}` : `Rua Local ${i + 5}`,
      category: isMajor ? 'secondary' : 'residential',
      points: roadPoints,
      width: isMajor ? 4.6 : 3.2,
    });
  }

  // Cross Streets (North-South grid)
  for (let j = -4; j <= 4; j++) {
    if (j === 0) continue; // Already have boulevard
    const offsetLng = j * stepLng * 0.95;
    const roadPoints: { lat: number; lng: number }[] = [];

    for (let t = -1.5; t <= 1.5; t += 0.3) {
      roadPoints.push({
        lat: centerLat + t * deltaLat,
        lng: centerLng + offsetLng + (t * deltaLng * seedAngle * 0.5),
      });
    }

    roads.push({
      id: `road_grid_ns_${j}_${centerLng.toFixed(4)}`,
      name: `Travessa do Vale ${j + 5}`,
      category: 'residential',
      points: roadPoints,
      width: 3.2,
    });
  }

  // Pedestrian Nature Trails (winding curves in green areas)
  const trailPoints1: { lat: number; lng: number }[] = [];
  const trailCenterLat = centerLat + deltaLat * 0.45;
  const trailCenterLng = centerLng - deltaLng * 0.45;
  for (let a = 0; a <= Math.PI * 2; a += Math.PI / 8) {
    const rLat = (deltaLat * 0.3) * (0.8 + Math.sin(a * 3) * 0.2);
    const rLng = (deltaLng * 0.3) * (0.8 + Math.cos(a * 2) * 0.2);
    trailPoints1.push({
      lat: trailCenterLat + Math.sin(a) * rLat,
      lng: trailCenterLng + Math.cos(a) * rLng,
    });
  }
  roads.push({
    id: `trail_park_1_${centerLat.toFixed(4)}`,
    name: 'Trilha do Bosque',
    category: 'footway',
    points: trailPoints1,
    width: 2.2,
  });

  // 2. Generate 3D Terrain Polygons (Water Bodies, Parks, Forests, Urban Zones)
  // A. Nature Park / Forest Reserve (North-West quadrant)
  const parkPoints: { lat: number; lng: number }[] = [];
  const parkLat = centerLat + deltaLat * 0.45;
  const parkLng = centerLng - deltaLng * 0.45;
  const parkRadiusLat = deltaLat * 0.4;
  const parkRadiusLng = deltaLng * 0.4;
  for (let angle = 0; angle < Math.PI * 2; angle += Math.PI / 6) {
    const wobble = 0.85 + Math.sin(angle * 4 + centerLat) * 0.2;
    parkPoints.push({
      lat: parkLat + Math.sin(angle) * parkRadiusLat * wobble,
      lng: parkLng + Math.cos(angle) * parkRadiusLng * wobble,
    });
  }
  terrains.push({
    id: `terrain_park_nw_${centerLat.toFixed(4)}`,
    name: 'Bosque dos Anciões',
    category: biome === 'primeval_forest' || biome === 'redwood_highlands' ? 'forest' : 'park',
    points: parkPoints,
    elevation: 0.12,
  });

  // B. River / Water Canal (Meandering through South-East to North-East)
  const riverPolygonPoints: { lat: number; lng: number }[] = [];
  const riverWidthLat = deltaLat * 0.09;
  const riverWidthLng = deltaLng * 0.09;

  // Left bank of river
  for (let t = -1.5; t <= 1.5; t += 0.2) {
    const rx = centerLng + deltaLng * 0.55 + Math.sin(t * 2.5) * (deltaLng * 0.18);
    const ry = centerLat + t * deltaLat;
    riverPolygonPoints.push({ lat: ry, lng: rx - riverWidthLng });
  }
  // Right bank of river (reverse)
  for (let t = 1.5; t >= -1.5; t -= 0.2) {
    const rx = centerLng + deltaLng * 0.55 + Math.sin(t * 2.5) * (deltaLng * 0.18);
    const ry = centerLat + t * deltaLat;
    riverPolygonPoints.push({ lat: ry, lng: rx + riverWidthLng });
  }
  terrains.push({
    id: `terrain_river_se_${centerLat.toFixed(4)}`,
    name: 'Rio das Águas Claras',
    category: 'river',
    points: riverPolygonPoints,
    elevation: -0.28,
  });

  // C. Urban Plaza / Village Center (South-West quadrant)
  const plazaLat = centerLat - deltaLat * 0.35;
  const plazaLng = centerLng - deltaLng * 0.35;
  const plazaPoints = [
    { lat: plazaLat - deltaLat * 0.25, lng: plazaLng - deltaLng * 0.25 },
    { lat: plazaLat + deltaLat * 0.25, lng: plazaLng - deltaLng * 0.25 },
    { lat: plazaLat + deltaLat * 0.25, lng: plazaLng + deltaLng * 0.25 },
    { lat: plazaLat - deltaLat * 0.25, lng: plazaLng + deltaLng * 0.25 },
  ];
  terrains.push({
    id: `terrain_plaza_sw_${centerLat.toFixed(4)}`,
    name: 'Distrito Central & Mercado',
    category: 'urban',
    points: plazaPoints,
    elevation: 0.04,
  });

  return {
    roads,
    terrains,
    centerLat,
    centerLng,
    radiusMeters,
    source: 'procedural',
    timestamp: Date.now(),
    dominantTerrain: biome === 'primeval_forest' ? 'forest' : 'grass',
  };
}

// Fetch real OpenStreetMap vector data via Overpass API with reliable fallback
export async function fetchMapFeatures(
  centerLat: number,
  centerLng: number,
  radiusMeters: number = 350,
  biome: BiomeType = 'primeval_forest'
): Promise<MapFeatureSet> {
  const cacheKey = getCacheKey(centerLat, centerLng);
  const cached = mapCache.get(cacheKey);
  if (cached && Date.now() - cached.timestamp < 1000 * 60 * 15) {
    return cached;
  }

  const rad = Math.PI / 180;
  const metersPerLat = 111000;
  const metersPerLng = 111320 * Math.cos(centerLat * rad || 1);

  const deltaLat = radiusMeters / metersPerLat;
  const deltaLng = radiusMeters / metersPerLng;

  const minLat = centerLat - deltaLat;
  const maxLat = centerLat + deltaLat;
  const minLng = centerLng - deltaLng;
  const maxLng = centerLng + deltaLng;

  // Optimized Overpass QL query: only ways with highways, water, parks, leisure, and landuse
  const overpassQuery = `
    [out:json][timeout:6];
    (
      way["highway"](${minLat},${minLng},${maxLat},${maxLng});
      way["leisure"~"park|garden|pitch"](${minLat},${minLng},${maxLat},${maxLng});
      way["landuse"~"forest|grass|meadow|recreation_ground|village_green"](${minLat},${minLng},${maxLat},${maxLng});
      way["natural"~"water|wood|scrub|sand|beach"](${minLat},${minLng},${maxLat},${maxLng});
      way["waterway"~"river|stream|canal"](${minLat},${minLng},${maxLat},${maxLng});
    );
    out body geom;
  `;

  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 4500);

    const response = await fetch('https://overpass-api.de/api/interpreter', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
      },
      body: `data=${encodeURIComponent(overpassQuery)}`,
      signal: controller.signal,
    });

    clearTimeout(timeoutId);

    if (!response.ok) {
      throw new Error(`Overpass API responded with status ${response.status}`);
    }

    const data = await response.json();
    if (!data || !data.elements || !Array.isArray(data.elements)) {
      throw new Error('Invalid Overpass JSON response');
    }

    const roads: MapRoadSegment[] = [];
    const terrains: MapTerrainPolygon[] = [];

    data.elements.forEach((elem: any) => {
      if (elem.type !== 'way' || !elem.geometry || elem.geometry.length < 2) return;

      const points = elem.geometry.map((pt: any) => ({ lat: pt.lat, lng: pt.lon }));
      const tags = elem.tags || {};

      // 1. Highways / Roads / Footpaths
      if (tags.highway) {
        const { category, width } = parseHighwayCategory(tags.highway);
        roads.push({
          id: `osm_road_${elem.id}`,
          name: tags.name || undefined,
          category,
          points,
          width,
          isBridge: tags.bridge === 'yes',
          isTunnel: tags.tunnel === 'yes',
        });
      }

      // 2. Water Bodies & Waterways
      else if (tags.natural === 'water' || tags.water || tags.waterway) {
        let cat: TerrainCategory = 'water';
        if (tags.waterway === 'river' || tags.waterway === 'stream' || tags.waterway === 'canal') {
          cat = 'river';
        } else if (tags.natural === 'water' || tags.water === 'lake') {
          cat = 'lake';
        }

        // If it's a linear waterway with <4 points or open geometry, expand as ribbon/polygon
        terrains.push({
          id: `osm_water_${elem.id}`,
          name: tags.name || undefined,
          category: cat,
          points,
          elevation: -0.28,
        });
      }

      // 3. Parks, Forests & Green spaces
      else if (
        tags.leisure === 'park' ||
        tags.leisure === 'garden' ||
        tags.landuse === 'forest' ||
        tags.landuse === 'grass' ||
        tags.landuse === 'meadow' ||
        tags.natural === 'wood' ||
        tags.natural === 'scrub'
      ) {
        const isForest = tags.landuse === 'forest' || tags.natural === 'wood';
        terrains.push({
          id: `osm_green_${elem.id}`,
          name: tags.name || undefined,
          category: isForest ? 'forest' : 'park',
          points,
          elevation: 0.1,
        });
      }

      // 4. Sand / Beach / Rocky
      else if (tags.natural === 'sand' || tags.natural === 'beach') {
        terrains.push({
          id: `osm_sand_${elem.id}`,
          name: tags.name || undefined,
          category: 'sand',
          points,
          elevation: 0.02,
        });
      }
    });

    // If Overpass returned zero roads or very sparse area, merge with procedural roads
    if (roads.length < 3) {
      const fallback = generateProceduralMapFeatures(centerLat, centerLng, radiusMeters, biome);
      roads.push(...fallback.roads);
      if (terrains.length === 0) {
        terrains.push(...fallback.terrains);
      }
    }

    const featureSet: MapFeatureSet = {
      roads,
      terrains,
      centerLat,
      centerLng,
      radiusMeters,
      source: 'osm',
      timestamp: Date.now(),
      dominantTerrain: terrains.length > 0 ? terrains[0].category : 'grass',
    };

    mapCache.set(cacheKey, featureSet);
    return featureSet;
  } catch {
    // Graceful fallback to rich procedural reconstruction
    const fallback = generateProceduralMapFeatures(centerLat, centerLng, radiusMeters, biome);
    mapCache.set(cacheKey, fallback);
    return fallback;
  }
}

// Point-in-polygon algorithm to test what terrain type a coordinate lies inside
export function detectTerrainAtCoordinates(
  lat: number,
  lng: number,
  featureSet: MapFeatureSet | null
): { terrain: TerrainCategory | 'road' | 'wildland'; name?: string; description: string } {
  if (!featureSet) {
    return { terrain: 'wildland', description: 'Planície Selvagem' };
  }

  // 1. Check if near any road (within road width distance)
  const rad = Math.PI / 180;
  const metersPerLat = 111000;
  const metersPerLng = 111320 * Math.cos(lat * rad || 1);

  for (const road of featureSet.roads) {
    const thresholdMeters = (road.width || 3.5) / 2 + 1.5;
    for (let i = 0; i < road.points.length - 1; i++) {
      const p1 = road.points[i];
      const p2 = road.points[i + 1];

      // Distance from point to line segment
      const dx = (p2.lng - p1.lng) * metersPerLng;
      const dy = (p2.lat - p1.lat) * metersPerLat;
      const lenSq = dx * dx + dy * dy;

      if (lenSq === 0) continue;

      const px = (lng - p1.lng) * metersPerLng;
      const py = (lat - p1.lat) * metersPerLat;

      const t = Math.max(0, Math.min(1, (px * dx + py * dy) / lenSq));
      const projX = p1.lng * metersPerLng + t * dx;
      const projY = p1.lat * metersPerLat + t * dy;

      const dist = Math.sqrt(
        Math.pow(lng * metersPerLng - projX, 2) + Math.pow(lat * metersPerLat - projY, 2)
      );

      if (dist <= thresholdMeters) {
        return {
          terrain: 'road',
          name: road.name || (road.category === 'primary' ? 'Avenida Principal' : 'Estrada Asfaltada'),
          description:
            road.category === 'footway'
              ? 'Trilha de Pedestres / Caminho'
              : road.category === 'primary'
              ? 'Avenida Pavimentada (Asfalto)'
              : 'Rua Urbana Calçada',
        };
      }
    }
  }

  // 2. Check if inside any polygon (water, park, forest)
  for (const polygon of featureSet.terrains) {
    if (polygon.points.length < 3) continue;

    let inside = false;
    for (let i = 0, j = polygon.points.length - 1; i < polygon.points.length; j = i++) {
      const xi = polygon.points[i].lng;
      const yi = polygon.points[i].lat;
      const xj = polygon.points[j].lng;
      const yj = polygon.points[j].lat;

      const intersect =
        yi > lat !== yj > lat && lng < ((xj - xi) * (lat - yi)) / (yj - yi) + xi;
      if (intersect) inside = !inside;
    }

    if (inside) {
      if (polygon.category === 'river' || polygon.category === 'water' || polygon.category === 'lake') {
        return {
          terrain: polygon.category,
          name: polygon.name || 'Águas Cristalinas',
          description: 'Área Aquática / Ribeirinha (Pesca Favorável)',
        };
      }
      if (polygon.category === 'park' || polygon.category === 'forest') {
        return {
          terrain: polygon.category,
          name: polygon.name || 'Parque & Bosque Natural',
          description: 'Zona de Vegetação & Árvores (Coleta & Madeira)',
        };
      }
      if (polygon.category === 'urban' || polygon.category === 'residential') {
        return {
          terrain: polygon.category,
          name: polygon.name || 'Área Urbana',
          description: 'Centro Urbano / Calçadão',
        };
      }
    }
  }

  return {
    terrain: 'wildland',
    description: 'Terreno Natural & Bioma da Região',
  };
}
