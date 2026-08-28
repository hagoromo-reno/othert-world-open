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
  // Round to ~100 meters grid
  const rLat = lat.toFixed(3);
  const rLng = lng.toFixed(3);
  return `${rLat}_${rLng}`;
}

// Map OSM highway tag to RoadCategory & width in meters
export function parseHighwayCategory(tag: string): { category: RoadCategory; width: number } {
  switch (tag) {
    case 'motorway':
    case 'trunk':
      return { category: 'motorway', width: 8.0 };
    case 'primary':
      return { category: 'primary', width: 6.5 };
    case 'secondary':
      return { category: 'secondary', width: 5.4 };
    case 'tertiary':
      return { category: 'tertiary', width: 4.6 };
    case 'residential':
    case 'living_street':
    case 'unclassified':
      return { category: 'residential', width: 3.8 };
    case 'footway':
    case 'pedestrian':
    case 'path':
    case 'steps':
      return { category: 'footway', width: 2.4 };
    case 'cycleway':
      return { category: 'cycleway', width: 2.6 };
    case 'service':
    case 'track':
      return { category: 'service', width: 3.2 };
    default:
      return { category: 'residential', width: 3.5 };
  }
}

// Slippy Map Math Helpers
export function lng2tile(lng: number, zoom: number): number {
  return ((lng + 180) / 360) * Math.pow(2, zoom);
}

export function lat2tile(lat: number, zoom: number): number {
  const rad = (lat * Math.PI) / 180;
  return (
    ((1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2) * Math.pow(2, zoom)
  );
}

export function tile2lng(x: number, zoom: number): number {
  return (x / Math.pow(2, zoom)) * 360 - 180;
}

export function tile2lat(y: number, zoom: number): number {
  const n = Math.PI - (2 * Math.PI * y) / Math.pow(2, zoom);
  return (180 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n)));
}

// Download and stitch real OpenStreetMap raster tiles to a Canvas with exact coordinate alignment and vector overlay
export async function generateRealMapTileCanvas(
  centerLat: number,
  centerLng: number,
  spanMeters: number = 800,
  biome: BiomeType = 'primeval_forest',
  features?: MapFeatureSet
): Promise<HTMLCanvasElement> {
  const canvas = document.createElement('canvas');
  canvas.width = 2048;
  canvas.height = 2048;
  const ctx = canvas.getContext('2d');

  if (!ctx) return canvas;

  // 1. Biome-themed stylized RPG palettes
  const biomePalette: Record<BiomeType, {
    ground: string;
    road: string;
    roadBorder: string;
    roadHighlight: string;
    water: string;
    waterBorder: string;
    grass: string;
    grassBorder: string;
    accent: string;
    contour: string;
  }> = {
    primeval_forest: {
      ground: '#1c2e21',
      road: '#a1724a',
      roadBorder: '#472a15',
      roadHighlight: '#c6956f',
      water: '#0ea5e9',
      waterBorder: '#38bdf8',
      grass: '#15803d',
      grassBorder: '#22c55e',
      accent: '#22c55e',
      contour: 'rgba(34, 197, 94, 0.05)',
    },
    volcanic_crags: {
      ground: '#1e1412',
      road: '#543b32',
      roadBorder: '#2b1b16',
      roadHighlight: '#735246',
      water: '#ea580c',
      waterBorder: '#f97316',
      grass: '#451a03',
      grassBorder: '#7c2d12',
      accent: '#ef4444',
      contour: 'rgba(239, 68, 68, 0.05)',
    },
    tundra_peaks: {
      ground: '#131e2b',
      road: '#555463',
      roadBorder: '#2e2c38',
      roadHighlight: '#7a788c',
      water: '#38bdf8',
      waterBorder: '#7dd3fc',
      grass: '#0369a1',
      grassBorder: '#0ea5e9',
      accent: '#38bdf8',
      contour: 'rgba(56, 189, 248, 0.04)',
    },
    coastal_shallows: {
      ground: '#112224',
      road: '#b48356',
      roadBorder: '#5d3e1f',
      roadHighlight: '#d4aa7f',
      water: '#06b6d4',
      waterBorder: '#22d3ee',
      grass: '#0f766e',
      grassBorder: '#14b8a6',
      accent: '#06b6d4',
      contour: 'rgba(6, 182, 212, 0.05)',
    },
    ancient_ruins: {
      ground: '#181222',
      road: '#5c4d6b',
      roadBorder: '#32253d',
      roadHighlight: '#7d6d8f',
      water: '#8b5cf6',
      waterBorder: '#a78bfa',
      grass: '#4c1d95',
      grassBorder: '#6d28d9',
      accent: '#a855f7',
      contour: 'rgba(168, 85, 247, 0.04)',
    },
    redwood_highlands: {
      ground: '#261b15',
      road: '#92400e',
      roadBorder: '#451a03',
      roadHighlight: '#b45309',
      water: '#0284c7',
      waterBorder: '#0ea5e9',
      grass: '#166534',
      grassBorder: '#15803d',
      accent: '#22c55e',
      contour: 'rgba(34, 197, 94, 0.05)',
    },
    swamp_marsh: {
      ground: '#151e12',
      road: '#6b5c43',
      roadBorder: '#362d1d',
      roadHighlight: '#8c7a5c',
      water: '#166534',
      waterBorder: '#22c55e',
      grass: '#3f6212',
      grassBorder: '#4d7c0f',
      accent: '#84cc16',
      contour: 'rgba(132, 204, 22, 0.05)',
    }
  };

  const palette = biomePalette[biome] || biomePalette.primeval_forest;

  // 2. Base Ground Fill with Biome Color
  ctx.fillStyle = palette.ground;
  ctx.fillRect(0, 0, 2048, 2048);

  // 3. Draw Beautiful Procedural RPG Grass / Terrain Texture (Fine grain)
  ctx.fillStyle = 'rgba(255, 255, 255, 0.015)';
  for (let i = 0; i < 60; i++) {
    const rx = Math.random() * 2048;
    const ry = Math.random() * 2048;
    const radius = 50 + Math.random() * 150;
    ctx.beginPath();
    ctx.arc(rx, ry, radius, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.fillStyle = 'rgba(0, 0, 0, 0.02)';
  for (let i = 0; i < 40; i++) {
    const rx = Math.random() * 2048;
    const ry = Math.random() * 2048;
    const radius = 80 + Math.random() * 180;
    ctx.beginPath();
    ctx.arc(rx, ry, radius, 0, Math.PI * 2);
    ctx.fill();
  }

  // 4. Draw Topographical Contour Rings (Fantasy Map effect)
  ctx.strokeStyle = palette.contour;
  ctx.lineWidth = 2.5;
  const numContours = 12;
  const cx = 1024;
  const cy = 1024;
  for (let j = 1; j <= numContours; j++) {
    const baseRadius = j * 120;
    ctx.beginPath();
    for (let angle = 0; angle <= Math.PI * 2 + 0.1; angle += 0.08) {
      // Add winding noise to make contours organic and mountain-like
      const noise = Math.sin(angle * 5) * 12 + Math.cos(angle * 3) * 8 + Math.sin(angle * 12) * 4;
      const r = baseRadius + noise;
      const px = cx + Math.cos(angle) * r;
      const py = cy + Math.sin(angle) * r;
      if (angle === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
  }

  // 5. Directly paint vector features (Roads, Parks, Lakes, Rivers) using exact coordinate alignment
  const rad = (centerLat * Math.PI) / 180;
  const metersPerLat = 111000;
  const metersPerLng = 111320 * Math.cos(rad || 1);

  const pixelsPerMeter = 2048 / spanMeters;
  const projectToCanvas = (lat: number, lng: number) => {
    const dLngMeters = (lng - centerLng) * metersPerLng;
    const dLatMeters = (lat - centerLat) * metersPerLat;
    return {
      x: 1024 + dLngMeters * pixelsPerMeter,
      y: 1024 - dLatMeters * pixelsPerMeter,
    };
  };

  if (features) {
    // 5a. Draw Parks, Forests & Grasslands from OSM Vector Polygons
    features.terrains.forEach((terr) => {
      if (terr.points.length < 3) return;
      if (terr.category === 'park' || terr.category === 'forest' || terr.category === 'grass') {
        ctx.beginPath();
        const p0 = projectToCanvas(terr.points[0].lat, terr.points[0].lng);
        ctx.moveTo(p0.x, p0.y);
        for (let i = 1; i < terr.points.length; i++) {
          const pi = projectToCanvas(terr.points[i].lat, terr.points[i].lng);
          ctx.lineTo(pi.x, pi.y);
        }
        ctx.closePath();
        ctx.fillStyle = terr.category === 'forest' ? 'rgba(15, 118, 110, 0.22)' : 'rgba(21, 128, 61, 0.18)';
        ctx.fill();
        ctx.strokeStyle = palette.grassBorder;
        ctx.lineWidth = 3;
        ctx.stroke();
      } 
      // 5b. Draw Water Bodies & Lakes from OSM Vector Polygons
      else if (terr.category === 'water' || terr.category === 'river' || terr.category === 'lake') {
        ctx.beginPath();
        const p0 = projectToCanvas(terr.points[0].lat, terr.points[0].lng);
        ctx.moveTo(p0.x, p0.y);
        for (let i = 1; i < terr.points.length; i++) {
          const pi = projectToCanvas(terr.points[i].lat, terr.points[i].lng);
          ctx.lineTo(pi.x, pi.y);
        }
        ctx.closePath();
        ctx.fillStyle = 'rgba(2, 132, 199, 0.45)';
        ctx.fill();
        ctx.strokeStyle = palette.waterBorder;
        ctx.lineWidth = 4;
        ctx.stroke();
      }
    });

    // 5c. Draw Roads as Earthy Dirt Paths matching 3D road ribbons exactly
    features.roads.forEach((road) => {
      if (road.points.length < 2) return;
      const isFootway = road.category === 'footway' || road.category === 'path';
      const isMajor = road.category === 'primary' || road.category === 'motorway' || road.category === 'secondary';
      const pathWidthPx = Math.max(8, (isFootway ? 5.0 : isMajor ? 12.0 : 8.5) * pixelsPerMeter);

      // Dark soil base/shoulder underbed
      ctx.beginPath();
      const p0 = projectToCanvas(road.points[0].lat, road.points[0].lng);
      ctx.moveTo(p0.x, p0.y);
      for (let i = 1; i < road.points.length; i++) {
        const pi = projectToCanvas(road.points[i].lat, road.points[i].lng);
        ctx.lineTo(pi.x, pi.y);
      }
      ctx.strokeStyle = palette.roadBorder;
      ctx.lineWidth = pathWidthPx * 1.3;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.stroke();

      // Core Stylized Dirt Road
      ctx.strokeStyle = palette.road;
      ctx.lineWidth = pathWidthPx;
      ctx.stroke();

      // Light worn-out center dual track
      ctx.strokeStyle = palette.roadHighlight;
      ctx.lineWidth = Math.max(2, pathWidthPx * 0.3);
      ctx.stroke();
    });
  }

  // 6. Subtle Edge Vignette
  const grad = ctx.createRadialGradient(1024, 1024, 750, 1024, 1024, 1350);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0)');
  grad.addColorStop(0.7, 'rgba(0, 0, 0, 0.2)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0.65)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 2048, 2048);

  // 7. Cartographic Framing Border
  ctx.lineWidth = 14;
  ctx.strokeStyle = 'rgba(217, 119, 6, 0.35)'; // Antique bronze
  ctx.strokeRect(15, 15, 2018, 2018);

  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(254, 240, 138, 0.25)'; // Gold thin border
  ctx.strokeRect(30, 30, 1988, 1988);

  return canvas;
}

// Fetch real OpenStreetMap vector data (roads, water, green spaces) via Overpass API with multi-endpoint failover
export async function fetchMapFeatures(
  centerLat: number,
  centerLng: number,
  radiusMeters: number = 450,
  biome: BiomeType = 'primeval_forest'
): Promise<MapFeatureSet> {
  const cacheKey = getCacheKey(centerLat, centerLng);
  const cached = mapCache.get(cacheKey);
  if (cached && Date.now() - cached.timestamp < 1000 * 60 * 20) {
    return cached;
  }

  const rad = (centerLat * Math.PI) / 180;
  const metersPerLat = 111000;
  const metersPerLng = 111320 * Math.cos(rad || 1);

  const deltaLat = radiusMeters / metersPerLat;
  const deltaLng = radiusMeters / metersPerLng;

  const minLat = (centerLat - deltaLat).toFixed(6);
  const maxLat = (centerLat + deltaLat).toFixed(6);
  const minLng = (centerLng - deltaLng).toFixed(6);
  const maxLng = (centerLng + deltaLng).toFixed(6);

  // Compact Overpass QL query: Highways, Leisure Parks, Landuse Greens, Naturals/Waters, Waterways, and Buildings
  const bbox = `${minLat},${minLng},${maxLat},${maxLng}`;

  // Calculate a tighter building bbox (200m radius instead of 650m) to keep the response size tiny and prevent timeouts in dense cities
  const deltaLatBldg = 200 / metersPerLat;
  const deltaLngBldg = 200 / metersPerLng;
  const minLatBldg = (centerLat - deltaLatBldg).toFixed(6);
  const maxLatBldg = (centerLat + deltaLatBldg).toFixed(6);
  const minLngBldg = (centerLng - deltaLngBldg).toFixed(6);
  const maxLngBldg = (centerLng + deltaLngBldg).toFixed(6);
  const bboxBldg = `${minLatBldg},${minLngBldg},${maxLatBldg},${maxLngBldg}`;

  const overpassQuery = `[out:json][timeout:15];(way["highway"](${bbox});way["leisure"~"park|garden|pitch"](${bbox});way["landuse"~"forest|grass|meadow|village_green"](${bbox});way["natural"~"water|wood|scrub|sand|beach"](${bbox});way["waterway"~"river|stream|canal"](${bbox});way["building"](${bboxBldg});node["amenity"~"cafe|restaurant|bank|pub|pharmacy|marketplace"](${bboxBldg});node["shop"](${bboxBldg});node["tourism"~"attraction|museum|viewpoint"](${bboxBldg});node["historic"](${bboxBldg}););out geom;`;

  let rawData: any = null;
  let fetchedSource: 'osm' | 'procedural' = 'procedural';

  const directMirrors = [
    'https://overpass.openstreetmap.fr/api/interpreter',
    'https://lz4.overpass-api.de/api/interpreter',
    'https://z.overpass-api.de/api/interpreter',
    'https://overpass-api.de/api/interpreter',
    'https://overpass.kumi.systems/api/interpreter'
  ];

  // Helper to race mirrors in parallel using direct fetches and CORS proxies as highly resilient fallbacks
  const raceQuery = (queryText: string, timeoutMs: number): Promise<any> => {
    const promises: Promise<any>[] = [];

    const baseMirrors = [
      'https://overpass-api.de/api/interpreter',
      'https://overpass.openstreetmap.fr/api/interpreter',
      'https://lz4.overpass-api.de/api/interpreter',
      'https://overpass.kumi.systems/api/interpreter'
    ];

    baseMirrors.forEach((mirror) => {
      // 1. Direct GET (Bypasses OPTIONS preflight, fast and standard)
      promises.push((async () => {
        const controller = new AbortController();
        const tid = setTimeout(() => controller.abort(), timeoutMs);
        try {
          const url = `${mirror}?data=${encodeURIComponent(queryText)}`;
          const res = await fetch(url, { signal: controller.signal });
          clearTimeout(tid);
          if (res.ok) {
            const json = await res.json();
            if (json && Array.isArray(json.elements) && json.elements.length > 0) {
              const hasRoads = json.elements.some((el: any) => el.tags && el.tags.highway);
              if (hasRoads) {
                console.log(`[OSM Client Direct] Winner: ${mirror}`);
                return json;
              }
            }
          }
          throw new Error('Direct GET failed');
        } catch (err) {
          clearTimeout(tid);
          throw err;
        }
      })());

      // 2. Direct POST (Simple CORS POST bypasses options preflight)
      promises.push((async () => {
        const controller = new AbortController();
        const tid = setTimeout(() => controller.abort(), timeoutMs);
        try {
          const res = await fetch(mirror, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/x-www-form-urlencoded',
            },
            body: `data=${encodeURIComponent(queryText)}`,
            signal: controller.signal,
          });
          clearTimeout(tid);
          if (res.ok) {
            const json = await res.json();
            if (json && Array.isArray(json.elements) && json.elements.length > 0) {
              const hasRoads = json.elements.some((el: any) => el.tags && el.tags.highway);
              if (hasRoads) {
                console.log(`[OSM Client Direct POST] Winner: ${mirror}`);
                return json;
              }
            }
          }
          throw new Error('Direct POST failed');
        } catch (err) {
          clearTimeout(tid);
          throw err;
        }
      })());

      // 3. CORS Proxy Fallback: corsproxy.io (Perfect CORS wrapping)
      promises.push((async () => {
        const controller = new AbortController();
        const tid = setTimeout(() => controller.abort(), timeoutMs + 2000); // Give slightly more time for proxies
        try {
          const targetUrl = `${mirror}?data=${encodeURIComponent(queryText)}`;
          const proxyUrl = `https://corsproxy.io/?${encodeURIComponent(targetUrl)}`;
          const res = await fetch(proxyUrl, { signal: controller.signal });
          clearTimeout(tid);
          if (res.ok) {
            const json = await res.json();
            if (json && Array.isArray(json.elements) && json.elements.length > 0) {
              const hasRoads = json.elements.some((el: any) => el.tags && el.tags.highway);
              if (hasRoads) {
                console.log(`[OSM Client CORSProxy.io] Winner: ${mirror}`);
                return json;
              }
            }
          }
          throw new Error('corsproxy.io failed');
        } catch (err) {
          clearTimeout(tid);
          throw err;
        }
      })());

      // 4. CORS Proxy Fallback: api.allorigins.win (Open-source reliable proxy)
      promises.push((async () => {
        const controller = new AbortController();
        const tid = setTimeout(() => controller.abort(), timeoutMs + 3000);
        try {
          const targetUrl = `${mirror}?data=${encodeURIComponent(queryText)}`;
          const proxyUrl = `https://api.allorigins.win/raw?url=${encodeURIComponent(targetUrl)}`;
          const res = await fetch(proxyUrl, { signal: controller.signal });
          clearTimeout(tid);
          if (res.ok) {
            const json = await res.json();
            if (json && Array.isArray(json.elements) && json.elements.length > 0) {
              const hasRoads = json.elements.some((el: any) => el.tags && el.tags.highway);
              if (hasRoads) {
                console.log(`[OSM Client AllOrigins] Winner: ${mirror}`);
                return json;
              }
            }
          }
          throw new Error('api.allorigins.win failed');
        } catch (err) {
          clearTimeout(tid);
          throw err;
        }
      })());
    });

    return Promise.any(promises);
  };

  // 1. TENTATIVA DIRETA CLIENT-SIDE VIA PARALLEL MIRROR RACE
  console.log(`[OSM Client] Initiating parallel client-side mirror race...`);
  try {
    rawData = await raceQuery(overpassQuery, 8500);
    fetchedSource = 'osm';
  } catch (err) {
    console.warn('[OSM Client Race] Full query parallel race failed. Trying simple query race...', err);
    try {
      const simpleQuery = `[out:json][timeout:10];(way["highway"](${bbox});way["waterway"](${bbox});way["leisure"~"park"](${bbox}););out geom;`;
      rawData = await raceQuery(simpleQuery, 5000);
      fetchedSource = 'osm';
    } catch (simpleErr) {
      console.warn('[OSM Client Race] Simple query race failed too. Falling back to server proxy...', simpleErr);
    }
  }

  // 2. BACKUP: Se as chamadas diretas do navegador falharem, tenta o Proxy do Servidor
  if (!rawData) {
    try {
      console.log(`[OSM Proxy] Both direct client-side races failed. Requesting server proxy fallback...`);
      const response = await fetch('/api/overpass-proxy', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ query: overpassQuery }),
      });

      if (response.ok) {
        const json = await response.json();
        if (json && Array.isArray(json.elements) && json.elements.length > 0) {
          rawData = json;
          const isProcedural = json.elements.some(
            (el: any) => el.tags && el.tags.name && (el.tags.name === 'Avenida Imperial' || el.tags.name === 'Rio da Alvorada')
          );
          fetchedSource = isProcedural ? 'procedural' : 'osm';
          console.log(`[OSM Proxy] Received map features from server proxy (Source: ${fetchedSource})`);
        }
      }
    } catch (err) {
      console.warn(`[OSM Proxy] Server proxy endpoint failed:`, err);
    }
  }

  const roads: MapRoadSegment[] = [];
  const terrains: MapTerrainPolygon[] = [];
  const buildings: import('../types/map3d').MapBuildingPolygon[] = [];
  const commercialPOIs: { id: string; name: string; type: string; lat: number; lng: number; rating: number }[] = [];

  if (rawData && Array.isArray(rawData.elements)) {
    rawData.elements.forEach((elem: any) => {
      if (elem.type === 'node' && elem.lat && elem.lon) {
        const tags = elem.tags || {};
        if (tags.amenity || tags.shop || tags.tourism || tags.historic) {
          const ratingSeed = elem.id % 15;
          const rating = 3.5 + (ratingSeed / 10);
          commercialPOIs.push({
            id: `osm_poi_${elem.id}`,
            name: tags.name || (tags.amenity ? `Estabelecimento ${tags.amenity}` : tags.shop ? `Comércio ${tags.shop}` : 'Ponto Comercial'),
            type: tags.amenity || tags.shop || tags.tourism || tags.historic || 'comercial',
            lat: elem.lat,
            lng: elem.lon,
            rating: Math.min(5.0, parseFloat(rating.toFixed(1))),
          });
        }
        return;
      }

      if (elem.type !== 'way' || !elem.geometry || elem.geometry.length < 2) return;

      const points = elem.geometry.map((pt: any) => ({ lat: pt.lat, lng: pt.lon }));
      const tags = elem.tags || {};

      // 1. Highways / Real Roads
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

        terrains.push({
          id: `osm_water_${elem.id}`,
          name: tags.name || undefined,
          category: cat,
          points,
          elevation: -0.25,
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
          elevation: 0.08,
        });
      }

      // 4. Real Buildings
      else if (tags.building && points.length >= 3) {
        let height = 5.5;
        if (tags['building:levels']) {
          height = Math.max(3.8, parseInt(tags['building:levels']) * 3.2);
        } else if (tags.height) {
          height = parseFloat(tags.height) || 5.5;
        }
        buildings.push({
          id: `osm_bldg_${elem.id}`,
          name: tags.name || undefined,
          points,
          height: Math.min(22, Math.max(3.5, height)),
        });
      }
    });
  }

  // If no roads found from Overpass, generate accurate local grid aligned with GPS coordinates
  if (roads.length === 0) {
    console.warn(`[OSM] No real OSM roads found or Overpass request timed out/failed. Generating procedural fallback grid.`);
    const procedural = generateProceduralMapFeatures(centerLat, centerLng, radiusMeters, biome);
    roads.push(...procedural.roads);
    if (terrains.length === 0) {
      terrains.push(...procedural.terrains);
    }
  } else {
    console.log(`[OSM] Successfully fetched and parsed ${roads.length} real roads, ${terrains.length} terrains, and ${buildings.length} buildings.`);
  }

  const featureSet: MapFeatureSet = {
    roads,
    terrains,
    buildings,
    commercialPOIs,
    centerLat,
    centerLng,
    radiusMeters,
    source: fetchedSource,
    timestamp: Date.now(),
    dominantTerrain: terrains.length > 0 ? terrains[0].category : 'grass',
  };

  mapCache.set(cacheKey, featureSet);
  return featureSet;
}

// Procedural Fallback generator when offline
export function generateProceduralMapFeatures(
  centerLat: number,
  centerLng: number,
  radiusMeters: number = 450,
  biome: BiomeType = 'primeval_forest'
): MapFeatureSet {
  const roads: MapRoadSegment[] = [];
  const terrains: MapTerrainPolygon[] = [];

  const rad = (centerLat * Math.PI) / 180;
  const metersPerLat = 111000;
  const metersPerLng = 111320 * Math.cos(rad || 1);

  const deltaLat = radiusMeters / metersPerLat;
  const deltaLng = radiusMeters / metersPerLng;

  // 1. Natural Winding Main Road (North-South with organic curves)
  const mainRoadPoints: { lat: number; lng: number }[] = [];
  for (let t = -1.4; t <= 1.4; t += 0.15) {
    mainRoadPoints.push({
      lat: centerLat + t * deltaLat,
      lng: centerLng + Math.sin(t * 2.5) * (deltaLng * 0.22) + Math.cos(t * 4.2) * (deltaLng * 0.08),
    });
  }
  roads.push({
    id: `road_main_curve_${centerLat.toFixed(4)}`,
    name: 'Estrada Real dos Ventos',
    category: 'primary',
    points: mainRoadPoints,
    width: 6.5,
  });

  // 2. Cross Country Trail (East-West curvy path intersecting main road)
  const crossTrailPoints: { lat: number; lng: number }[] = [];
  for (let s = -1.4; s <= 1.4; s += 0.15) {
    crossTrailPoints.push({
      lat: centerLat + Math.sin(s * 2.2) * (deltaLat * 0.18) + Math.cos(s * 3.8) * (deltaLat * 0.05),
      lng: centerLng + s * deltaLng,
    });
  }
  roads.push({
    id: `road_cross_curve_${centerLng.toFixed(4)}`,
    name: 'Trilha do Bosque Ancestral',
    category: 'secondary',
    points: crossTrailPoints,
    width: 5.0,
  });

  // 3. Ring pathway around a scenic landmark
  const ringPoints: { lat: number; lng: number }[] = [];
  const ringLat = centerLat + deltaLat * 0.3;
  const ringLng = centerLng + deltaLng * 0.35;
  for (let a = 0; a <= Math.PI * 2 + 0.1; a += Math.PI / 8) {
    ringPoints.push({
      lat: ringLat + Math.sin(a) * (deltaLat * 0.28),
      lng: ringLng + Math.cos(a) * (deltaLng * 0.28),
    });
  }
  roads.push({
    id: `road_loop_${centerLat.toFixed(4)}`,
    name: 'Alameda da Clareira',
    category: 'residential',
    points: ringPoints,
    width: 4.0,
  });

  // 4. Branching Nature Footpaths
  const footPath1: { lat: number; lng: number }[] = [];
  for (let t = 0; t <= 1.0; t += 0.15) {
    footPath1.push({
      lat: centerLat - t * (deltaLat * 0.7) + Math.sin(t * 3.5) * (deltaLat * 0.1),
      lng: centerLng - t * (deltaLng * 0.6) + Math.cos(t * 3.5) * (deltaLng * 0.1),
    });
  }
  roads.push({
    id: `road_footpath_1`,
    name: 'Vereda das Sombras',
    category: 'footway',
    points: footPath1,
    width: 2.8,
  });

  // Nature Park Zone
  const parkPoints: { lat: number; lng: number }[] = [];
  const parkLat = centerLat + deltaLat * 0.35;
  const parkLng = centerLng - deltaLng * 0.35;
  for (let angle = 0; angle < Math.PI * 2; angle += Math.PI / 6) {
    parkPoints.push({
      lat: parkLat + (Math.sin(angle) + Math.cos(angle * 3) * 0.2) * deltaLat * 0.3,
      lng: parkLng + (Math.cos(angle) + Math.sin(angle * 2) * 0.2) * deltaLng * 0.3,
    });
  }
  terrains.push({
    id: `terrain_park_nw`,
    name: 'Bosque Natural',
    category: biome === 'primeval_forest' ? 'forest' : 'park',
    points: parkPoints,
    elevation: 0.08,
  });

  return {
    roads,
    terrains,
    centerLat,
    centerLng,
    radiusMeters,
    source: 'procedural',
    timestamp: Date.now(),
    dominantTerrain: 'grass',
  };
}

// Point-in-polygon & Road Distance algorithm to detect what terrain/road the player is currently standing on
export function detectTerrainAtCoordinates(
  lat: number,
  lng: number,
  featureSet: MapFeatureSet | null
): { terrain: TerrainCategory | 'road' | 'wildland'; name?: string; description: string } {
  if (!featureSet) {
    return { terrain: 'wildland', description: 'Terreno Natural & Bioma da Região' };
  }

  const rad = (lat * Math.PI) / 180;
  const metersPerLat = 111000;
  const metersPerLng = 111320 * Math.cos(rad || 1);

  // 1. Check if on or near any road
  for (const road of featureSet.roads) {
    const thresholdMeters = (road.width || 4.0) / 2 + 2.0;
    for (let i = 0; i < road.points.length - 1; i++) {
      const p1 = road.points[i];
      const p2 = road.points[i + 1];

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
          name: road.name || (road.category === 'primary' ? 'Avenida Principal' : 'Via Urbana'),
          description:
            road.category === 'footway'
              ? 'Trilha / Caminho de Pedestres'
              : road.category === 'primary' || road.category === 'motorway'
              ? 'Avenida Principal Pavimentada'
              : 'Rua Asfaltada / Calçada',
        };
      }
    }
  }

  // 2. Check if inside any terrain polygon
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
          description: 'Área Aquática / Ribeirinha',
        };
      }
      if (polygon.category === 'park' || polygon.category === 'forest') {
        return {
          terrain: polygon.category,
          name: polygon.name || 'Parque & Vegetação',
          description: 'Bosque / Área Verde',
        };
      }
      if (polygon.category === 'urban' || polygon.category === 'residential') {
        return {
          terrain: polygon.category,
          name: polygon.name || 'Área Urbana',
          description: 'Zona Urbana / Calçadão',
        };
      }
    }
  }

  return {
    terrain: 'wildland',
    description: 'Terreno Natural & Bioma da Região',
  };
}
