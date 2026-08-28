import express from 'express';
import path from 'path';
import { createServer as createViteServer } from 'vite';

const app = express();
const PORT = 3000;

// Middleware to parse JSON and URL-encoded bodies
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Server-side in-memory cache for Overpass queries to guarantee instant sub-millisecond responses
const overpassCache = new Map<string, { data: any; timestamp: number }>();
const CACHE_TTL = 1000 * 60 * 30; // 30 minutes cache life

// High-fidelity procedural OpenStreetMap (OSM) element generator
function generateProceduralOsmData(query: string): any {
  const bboxMatch = query.match(/\((-?\d+\.\d+),(-?\d+\.\d+),(-?\d+\.\d+),(-?\d+\.\d+)\)/);
  let minLat = -23.5505;
  let minLng = -46.6333;
  let maxLat = -23.5405;
  let maxLng = -46.6233;

  if (bboxMatch) {
    minLat = parseFloat(bboxMatch[1]);
    minLng = parseFloat(bboxMatch[2]);
    maxLat = parseFloat(bboxMatch[3]);
    maxLng = parseFloat(bboxMatch[4]);
  }

  const centerLat = (minLat + maxLat) / 2;
  const centerLng = (minLng + maxLng) / 2;
  const dLat = maxLat - minLat;
  const dLng = maxLng - minLng;

  const elements: any[] = [];

  // 1. River (waterway)
  const riverPoints: { lat: number; lon: number }[] = [];
  for (let i = 0; i <= 10; i++) {
    const t = i / 10;
    const lng = minLng + t * dLng;
    const lat = centerLat - dLat * 0.2 + Math.sin(t * Math.PI * 2) * (dLat * 0.1);
    riverPoints.push({ lat, lon: lng });
  }
  elements.push({
    type: 'way',
    id: 100000 + Math.floor(Math.random() * 50000),
    geometry: riverPoints,
    tags: {
      waterway: 'river',
      name: 'Rio da Alvorada'
    }
  });

  // 2. Large Green Park/Forest (North-West)
  const parkCenterLat = centerLat + dLat * 0.25;
  const parkCenterLng = centerLng - dLng * 0.25;
  const rLat = dLat * 0.15;
  const rLng = dLng * 0.15;
  const parkPoints: { lat: number; lon: number }[] = [];
  const numPoints = 8;
  for (let i = 0; i < numPoints; i++) {
    const angle = (i / numPoints) * Math.PI * 2;
    const radiusNoise = 0.8 + 0.4 * Math.sin(angle * 3);
    const lat = parkCenterLat + Math.sin(angle) * rLat * radiusNoise;
    const lon = parkCenterLng + Math.cos(angle) * rLng * radiusNoise;
    parkPoints.push({ lat, lon });
  }
  parkPoints.push({ ...parkPoints[0] }); // close polygon
  elements.push({
    type: 'way',
    id: 200000 + Math.floor(Math.random() * 50000),
    geometry: parkPoints,
    tags: {
      leisure: 'park',
      landuse: 'forest',
      name: 'Reserva Florestal Primitiva'
    }
  });

  // 3. Main North-South Avenue
  const avenuePoints: { lat: number; lon: number }[] = [];
  for (let i = 0; i <= 8; i++) {
    const t = i / 8;
    const lat = minLat + t * dLat;
    const lon = centerLng + Math.sin(t * Math.PI) * (dLng * 0.05);
    avenuePoints.push({ lat, lon });
  }
  elements.push({
    type: 'way',
    id: 300000 + Math.floor(Math.random() * 50000),
    geometry: avenuePoints,
    tags: {
      highway: 'primary',
      name: 'Avenida Imperial'
    }
  });

  // 4. Main East-West Boulevard
  const blvdPoints: { lat: number; lon: number }[] = [];
  for (let i = 0; i <= 8; i++) {
    const t = i / 8;
    const lon = minLng + t * dLng;
    const lat = centerLat + Math.cos(t * Math.PI) * (dLat * 0.03);
    blvdPoints.push({ lat, lon });
  }
  elements.push({
    type: 'way',
    id: 400000 + Math.floor(Math.random() * 50000),
    geometry: blvdPoints,
    tags: {
      highway: 'secondary',
      name: 'Alameda dos Ventos'
    }
  });

  // 5. Curving Secondary Roads & Scenic Path Loops
  const loopPoints: { lat: number; lon: number }[] = [];
  const loopCenterLat = centerLat - dLat * 0.22;
  const loopCenterLng = centerLng + dLng * 0.22;
  for (let a = 0; a <= Math.PI * 2 + 0.1; a += Math.PI / 6) {
    loopPoints.push({
      lat: loopCenterLat + Math.sin(a) * (dLat * 0.18),
      lon: loopCenterLng + Math.cos(a) * (dLng * 0.18),
    });
  }
  elements.push({
    type: 'way',
    id: 500000 + Math.floor(Math.random() * 50000),
    geometry: loopPoints,
    tags: {
      highway: 'residential',
      name: 'Circuito da Colina'
    }
  });

  // 6. Walking Paths (Footways) inside the park
  for (let p = 1; p <= 3; p++) {
    const pathPoints: { lat: number; lon: number }[] = [];
    const startLat = parkCenterLat + (p - 2) * (rLat * 0.4);
    const startLng = parkCenterLng - rLng * 0.5;
    for (let i = 0; i <= 4; i++) {
      const t = i / 4;
      const lon = startLng + t * (rLng * 1.0);
      const lat = startLat + Math.sin(t * Math.PI) * (rLat * 0.3);
      pathPoints.push({ lat, lon });
    }
    elements.push({
      type: 'way',
      id: 700000 + p * 10000 + Math.floor(Math.random() * 1000),
      geometry: pathPoints,
      tags: {
        highway: 'footway',
        name: `Trilha Ecológica ${p}`
      }
    });
  }

  return { elements };
}

const overpassEndpoints = [
  'https://overpass.openstreetmap.fr/api/interpreter',
  'https://z.overpass-api.de/api/interpreter',
  'https://lz4.overpass-api.de/api/interpreter',
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter'
];

// Server-side Overpass Proxy Route (eliminates all browser-side CORS and timeout restrictions)
app.post('/api/overpass-proxy', async (req, res) => {
  const { query } = req.body;

  if (!query) {
    res.status(400).json({ error: 'Query parameter is required' });
    return;
  }

  // Check server-side cache
  const cached = overpassCache.get(query);
  if (cached && Date.now() - cached.timestamp < CACHE_TTL) {
    console.log('[Proxy Cache] Serving Overpass query from server-side cache');
    res.json(cached.data);
    return;
  }

  console.log('[Proxy Server] Fetching real-world OpenStreetMap features via parallel mirror race...');

  const bodyData = `data=${encodeURIComponent(query)}`;
  const headers = {
    'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
    'Accept': 'application/json',
    'User-Agent': 'RPGGame3DMapProxy/1.0 (https://ai.studio; kiryuu.reno@gmail.com)'
  };

  const mirrorPromises = overpassEndpoints.map(async (endpoint) => {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 8000); // 8s timeout per mirror

    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers,
        body: bodyData,
        signal: controller.signal
      });

      clearTimeout(timeoutId);

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      const json = await response.json();
      if (!json || !Array.isArray(json.elements) || json.elements.length === 0) {
        throw new Error('No elements returned');
      }

      return { endpoint, json };
    } catch (err) {
      clearTimeout(timeoutId);
      throw err;
    }
  });

  try {
    const winner = await Promise.any(mirrorPromises);
    console.log(`[Proxy Server] Real OSM data retrieved successfully from ${winner.endpoint} (${winner.json.elements.length} elements)`);
    overpassCache.set(query, { data: winner.json, timestamp: Date.now() });
    res.json(winner.json);
    return;
  } catch (allFailedErr) {
    console.warn('[Proxy Server] All Overpass live mirrors were unreachable. Synthesizing organic cartography fallback...');
  }

  // Fallback to procedural OSM data only if all live mirrors failed
  const compiledData = generateProceduralOsmData(query);
  overpassCache.set(query, { data: compiledData, timestamp: Date.now() });
  res.json(compiledData);
});

// Health check endpoint
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', time: new Date().toISOString() });
});

async function startServer() {
  // Vite dev server middleware integration
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
    console.log('[Server] Mounted Vite middleware in Development mode');
  } else {
    // Serve static files in production
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
    console.log('[Server] Serving static production build from /dist');
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[Server] Running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('[Server] Initialization failed:', err);
});
