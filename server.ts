import express from 'express';
import path from 'path';
import { createServer as createViteServer } from 'vite';

const app = express();
const PORT = 3695;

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
  'https://overpass-api.de/api/interpreter',
  'https://lz4.overpass-api.de/api/interpreter',
  'https://z.overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
  'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
  'https://overpass.openstreetmap.fr/api/interpreter'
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

  console.log(`[Proxy Server] Fetching real-world OpenStreetMap features (Query length: ${query.length})...`);

  // PRIMARY SOURCE: Official OpenStreetMap Direct API (Sub-second response, 100% uptime, genuine geography)
  const bboxMatch = query.match(/\((-?\d+\.\d+),(-?\d+\.\d+),(-?\d+\.\d+),(-?\d+\.\d+)\)/);
  if (bboxMatch) {
    const minLat = parseFloat(bboxMatch[1]);
    const minLng = parseFloat(bboxMatch[2]);
    const maxLat = parseFloat(bboxMatch[3]);
    const maxLng = parseFloat(bboxMatch[4]);
    const osmBbox = `${minLng},${minLat},${maxLng},${maxLat}`; // OSM format: min_lon, min_lat, max_lon, max_lat

    try {
      const t0 = Date.now();
      const directUrl = `https://api.openstreetmap.org/api/0.6/map.json?bbox=${osmBbox}`;
      const directRes = await fetch(directUrl, {
        headers: {
          'Accept': 'application/json',
          'User-Agent': 'OthertWorldGame/3.0 (https://othertworld.game; contact@othertworld.game)'
        }
      });

      if (directRes.ok) {
        const rawJson: any = await directRes.json();
        if (rawJson && Array.isArray(rawJson.elements) && rawJson.elements.length > 0) {
          const nodeMap = new Map<number, { lat: number; lon: number }>();
          rawJson.elements.forEach((el: any) => {
            if (el.type === 'node' && el.lat && el.lon) {
              nodeMap.set(el.id, { lat: el.lat, lon: el.lon });
            }
          });

          const formattedElements: any[] = [];
          rawJson.elements.forEach((el: any) => {
            if (el.type === 'way' && Array.isArray(el.nodes)) {
              const geometry = el.nodes.map((id: number) => nodeMap.get(id)).filter(Boolean);
              if (geometry.length >= 2) {
                formattedElements.push({
                  type: 'way',
                  id: el.id,
                  tags: el.tags || {},
                  geometry
                });
              }
            } else if (el.type === 'node' && el.tags && Object.keys(el.tags).length > 0) {
              formattedElements.push(el);
            }
          });

          if (formattedElements.length > 0) {
            console.log(`[Proxy Server] ✅ Real OSM data retrieved from Official OpenStreetMap API (${formattedElements.length} elements in ${Date.now() - t0}ms)`);
            const compiled = { elements: formattedElements };
            overpassCache.set(query, { data: compiled, timestamp: Date.now() });
            res.json(compiled);
            return;
          }
        }
      }
    } catch (directErr: any) {
      console.warn(`[Proxy Server] Direct OSM API fetch skipped, falling back to Overpass mirrors:`, directErr?.message || directErr);
    }
  }

  // SECONDARY SOURCE: Parallel race among Overpass Mirrors
  const bodyData = `data=${encodeURIComponent(query)}`;
  const headers = {
    'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
    'Accept': 'application/json',
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) OthertWorldGame/3.0'
  };

  const mirrorPromises = overpassEndpoints.map(async (endpoint) => {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 9000); // 9s reliable cap per mirror

    try {
      // Try POST first, then GET fallback
      let response = await fetch(endpoint, {
        method: 'POST',
        headers,
        body: bodyData,
        signal: controller.signal
      });

      if (!response.ok) {
        // Fallback to GET for mirrors that prefer GET queries
        response = await fetch(`${endpoint}?data=${encodeURIComponent(query)}`, {
          method: 'GET',
          headers: { 'Accept': 'application/json', 'User-Agent': headers['User-Agent'] },
          signal: controller.signal
        });
      }

      clearTimeout(timeoutId);

      if (!response.ok) {
        console.warn(`[Proxy Mirror] ${endpoint} returned HTTP ${response.status}`);
        throw new Error(`HTTP ${response.status}`);
      }

      const json = await response.json();
      if (!json || !Array.isArray(json.elements) || json.elements.length === 0) {
        console.warn(`[Proxy Mirror] ${endpoint} returned 0 elements`);
        throw new Error('No elements returned');
      }

      return { endpoint, json };
    } catch (err: any) {
      clearTimeout(timeoutId);
      console.warn(`[Proxy Mirror Fail] ${endpoint}: ${err?.message || err}`);
      throw err;
    }
  });

  try {
    const winner = await Promise.any(mirrorPromises);
    console.log(`[Proxy Server] ✅ Real OSM data retrieved successfully from ${winner.endpoint} (${winner.json.elements.length} elements)`);
    overpassCache.set(query, { data: winner.json, timestamp: Date.now() });
    res.json(winner.json);
    return;
  } catch (allFailedErr) {
    console.warn('[Proxy Server] ⚠️ All Overpass live mirrors failed or timed out. Serving instant procedural cartography (uncached).');
  }

  // Fallback to procedural OSM data if all live mirrors fail (DO NOT CACHE fallback so real data can load next retry)
  const compiledData = generateProceduralOsmData(query);
  res.json(compiledData);
});

// Community In-Memory State for Interactive Collaborative RPG Experience
interface Discovery {
  id: string;
  name: string;
  type: string;
  lat: number;
  lng: number;
  reporter: string;
  timestamp: number;
}

interface BoardMessage {
  id: string;
  name: string;
  message: string;
  lat: number;
  lng: number;
  timestamp: number;
}

interface ActiveRaid {
  id: string;
  dungeonId: string;
  dungeonName: string;
  lat: number;
  lng: number;
  creator: string;
  participantsCount: number;
  timestamp: number;
  isActive: boolean;
}

const communityDiscoveries: Discovery[] = [];
const boardMessages: BoardMessage[] = [];
const activeRaids: ActiveRaid[] = [];

// Helper to calculate distance in meters on the backend
function backendGetDistanceMeters(lat1: number, lon1: number, lat2: number, lon2: number) {
  const R = 6371e3; // Earth radius
  const phi1 = (lat1 * Math.PI) / 180;
  const phi2 = (lat2 * Math.PI) / 180;
  const deltaPhi = ((lat2 - lat1) * Math.PI) / 180;
  const deltaLambda = ((lon2 - lon1) * Math.PI) / 180;

  const a =
    Math.sin(deltaPhi / 2) * Math.sin(deltaPhi / 2) +
    Math.cos(phi1) * Math.cos(phi2) * Math.sin(deltaLambda / 2) * Math.sin(deltaLambda / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

  return R * c;
}

// 1. Community Coordinate Discoveries Endpoint
app.get('/api/community/discoveries', (req, res) => {
  const lat = parseFloat(req.query.lat as string) || -23.5505;
  const lng = parseFloat(req.query.lng as string) || -46.6333;

  // Filter discoveries within 3 km range
  let localDisc = communityDiscoveries.filter(
    (d) => backendGetDistanceMeters(lat, lng, d.lat, d.lng) < 3000
  );

  // Auto-seed active discoveries if the area is empty to show community gameplay
  if (localDisc.length < 3) {
    const seedNames = [
      'Reserva Abundante de Carvalho e Bagas',
      'Veio Gigante de Mithril e Enxofre',
      'Ninho de Cocatriz com Joias Antigas',
      'Sítio Sagrado de Relíquias de Éter',
    ];
    const seedTypes = ['woodcutting', 'mining', 'hunting', 'foraging'];
    const seedReporters = ['Eldar_Hunter', 'Ygritte_Frost', 'Bjorn_Iron', 'Dusk_Alchemist'];

    const newSeeds: Discovery[] = [];
    for (let i = 0; i < 4; i++) {
      const seedLat = lat + (Math.sin(i * 4.5) * 0.0016);
      const seedLng = lng + (Math.cos(i * 4.5) * 0.0018);
      const id = `seed_disc_${seedLat.toFixed(5)}_${seedLng.toFixed(5)}`;

      if (!communityDiscoveries.some((d) => d.id === id)) {
        const seedDisc: Discovery = {
          id,
          name: seedNames[i],
          type: seedTypes[i],
          lat: seedLat,
          lng: seedLng,
          reporter: seedReporters[i],
          timestamp: Date.now() - (i * 1200000),
        };
        communityDiscoveries.push(seedDisc);
        newSeeds.push(seedDisc);
      }
    }
    localDisc = [...localDisc, ...newSeeds];
  }

  res.json(localDisc);
});

app.post('/api/community/discoveries', (req, res) => {
  const { name, type, lat, lng, reporter } = req.body;
  if (!name || !type || !lat || !lng) {
    res.status(400).json({ error: 'Missing required discovery fields' });
    return;
  }

  const id = `disc_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
  const newDisc: Discovery = {
    id,
    name,
    type,
    lat: parseFloat(lat),
    lng: parseFloat(lng),
    reporter: reporter || 'Desconhecido',
    timestamp: Date.now(),
  };

  communityDiscoveries.push(newDisc);
  res.json({ success: true, discovery: newDisc });
});

// 2. Community Tip Board (Mural de Avisos da Comunidade)
app.get('/api/community/board', (req, res) => {
  const lat = parseFloat(req.query.lat as string) || -23.5505;
  const lng = parseFloat(req.query.lng as string) || -46.6333;

  let localMsgs = boardMessages.filter(
    (m) => backendGetDistanceMeters(lat, lng, m.lat, m.lng) < 3000
  );

  // Seed default notes from community players to make it feel alive instantly
  if (localMsgs.length < 3) {
    const seedMsgs = [
      'A taverna de comércio ao norte vende Poções de Resistência excelentes!',
      'Alguém quer se juntar para derrotar o Tirano de Magma? Preciso de tanker!',
      'Cuidado! A oeste tem um ninho de feras com muito dano de veneno.',
      'Achei um veio enorme de cobreSnapping perto da ponte de pedra!',
    ];
    const seedReporters = ['Ragnar_L', 'Lagertha_V', 'Floki_Ship', 'Gyrth_Steel'];

    const newSeeds: BoardMessage[] = [];
    for (let i = 0; i < 4; i++) {
      const seedLat = lat + (Math.cos(i * 3) * 0.0012);
      const seedLng = lng + (Math.sin(i * 3) * 0.0014);
      const id = `seed_msg_${seedLat.toFixed(5)}_${seedLng.toFixed(5)}`;

      if (!boardMessages.some((m) => m.id === id)) {
        const seedMsg: BoardMessage = {
          id,
          name: seedReporters[i],
          message: seedMsgs[i],
          lat: seedLat,
          lng: seedLng,
          timestamp: Date.now() - (i * 900000),
        };
        boardMessages.push(seedMsg);
        newSeeds.push(seedMsg);
      }
    }
    localMsgs = [...localMsgs, ...newSeeds];
  }

  res.json(localMsgs);
});

app.post('/api/community/board', (req, res) => {
  const { name, message, lat, lng } = req.body;
  if (!name || !message || !lat || !lng) {
    res.status(400).json({ error: 'Missing required message fields' });
    return;
  }

  const id = `msg_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
  const newMsg: BoardMessage = {
    id,
    name,
    message,
    lat: parseFloat(lat),
    lng: parseFloat(lng),
    timestamp: Date.now(),
  };

  boardMessages.push(newMsg);
  res.json({ success: true, message: newMsg });
});

// 3. Cooperative Dungeon Raid Support Endpoint
app.get('/api/community/raids', (req, res) => {
  const lat = parseFloat(req.query.lat as string) || -23.5505;
  const lng = parseFloat(req.query.lng as string) || -46.6333;

  // Active raids within 5 km
  const localRaids = activeRaids.filter(
    (r) => r.isActive && backendGetDistanceMeters(lat, lng, r.lat, r.lng) < 5000
  );

  res.json(localRaids);
});

app.post('/api/community/raids', (req, res) => {
  const { dungeonId, dungeonName, lat, lng, creator } = req.body;
  if (!dungeonId || !dungeonName || !lat || !lng || !creator) {
    res.status(400).json({ error: 'Missing raid fields' });
    return;
  }

  // Disable any other active raid for this dungeon/creator to avoid duplicates
  activeRaids.forEach((r) => {
    if (r.dungeonId === dungeonId && r.creator === creator) {
      r.isActive = false;
    }
  });

  const id = `raid_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
  const newRaid: ActiveRaid = {
    id,
    dungeonId,
    dungeonName,
    lat: parseFloat(lat),
    lng: parseFloat(lng),
    creator,
    participantsCount: 1, // Creator starts it
    timestamp: Date.now(),
    isActive: true,
  };

  activeRaids.push(newRaid);
  res.json({ success: true, raid: newRaid });
});

app.post('/api/community/raids/:id/join', (req, res) => {
  const { id } = req.params;
  const raid = activeRaids.find((r) => r.id === id);

  if (!raid || !raid.isActive) {
    res.status(404).json({ error: 'Raid not found or expired' });
    return;
  }

  raid.participantsCount += 1;
  res.json({ success: true, participantsCount: raid.participantsCount });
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
