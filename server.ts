import express from 'express';
import path from 'path';
import fs from 'fs';
import { createServer } from 'http';
import { createServer as createViteServer } from 'vite';
import { WebSocket, WebSocketServer } from 'ws';
import {
  registerUser,
  loginUser,
  getUserByToken,
  updateUserProfile,
  logoutToken,
} from './src/server/auth';
import { extractClientIp, resolveLocationFromIp } from './src/server/geoService';
import {
  getCellsAroundLocation,
  harvestCellNode,
  damageCellDino,
  updateCellDino,
  removeCellDino,
  tickActiveSpatialCells,
} from './src/server/spatialWorldEngine';

const app = express();
const PORT = Number(process.env.PORT) || 3695;
const ecosystemStartedAt = Date.now();
const ecosystemEpoch = `ecosystem_${ecosystemStartedAt}_${Math.random().toString(36).slice(2, 8)}`;

// Middleware to parse JSON and URL-encoded bodies
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Server-side in-memory cache for Overpass queries to guarantee instant sub-millisecond responses
const overpassCache = new Map<string, { data: any; timestamp: number }>();
const CACHE_TTL = 1000 * 60 * 30; // 30 minutes cache life
const elevationCache = new Map<string, { elevations: number[]; timestamp: number }>();
const ELEVATION_CACHE_TTL = 1000 * 60 * 60 * 24;

interface ServerPlayerPosition {
  playerId: string;
  username: string;
  avatarUrl: string;
  combatLevel: number;
  appearance?: any;
  lat: number;
  lng: number;
  heading: number;
  lastSequence: number;
  updatedAt: number;
  isStealthActive?: boolean;
  isDead?: boolean;
  respawnInvisibilityRemaining?: number;
}

interface ClientState {
  playerId: string;
  lastSequence: number;
  lastWorldCellLat: number;
  lastWorldCellLng: number;
}

const realtimePlayerPositions = new Map<string, ServerPlayerPosition>();
const realtimeClients = new Map<WebSocket, ClientState>();
const playerPositionStorePath = process.env.PLAYER_POSITION_STORE_PATH
  ? path.resolve(process.env.PLAYER_POSITION_STORE_PATH)
  : path.join(process.cwd(), 'data', 'player-positions.json');
const playerPositionStoreDirectory = path.dirname(playerPositionStorePath);
let playerPositionPersistTimer: NodeJS.Timeout | null = null;

function loadPersistedPlayerPositions() {
  try {
    if (!fs.existsSync(playerPositionStorePath)) return;
    const saved = JSON.parse(fs.readFileSync(playerPositionStorePath, 'utf8')) as ServerPlayerPosition[];
    saved.forEach((position) => {
      if (position.playerId && isValidCoordinate(position.lat, position.lng)) {
        realtimePlayerPositions.set(position.playerId, position);
      }
    });
    console.log(`[Realtime] Restored ${realtimePlayerPositions.size} authoritative player positions.`);
  } catch (error) {
    console.warn('[Realtime] Could not restore player position store:', error);
  }
}

function persistPlayerPositionsNow() {
  try {
    fs.mkdirSync(playerPositionStoreDirectory, { recursive: true });
    const temporaryPath = `${playerPositionStorePath}.tmp`;
    fs.writeFileSync(temporaryPath, JSON.stringify(Array.from(realtimePlayerPositions.values())), 'utf8');
    fs.renameSync(temporaryPath, playerPositionStorePath);
  } catch (error) {
    console.warn('[Realtime] Could not persist player positions:', error);
  }
}

function schedulePlayerPositionPersistence() {
  if (playerPositionPersistTimer) return;
  playerPositionPersistTimer = setTimeout(() => {
    playerPositionPersistTimer = null;
    persistPlayerPositionsNow();
  }, 250);
}

loadPersistedPlayerPositions();

function isValidCoordinate(lat: number, lng: number): boolean {
  return Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180;
}

function distanceMeters(aLat: number, aLng: number, bLat: number, bLng: number): number {
  const earthRadius = 6371000;
  const toRadians = Math.PI / 180;
  const dLat = (bLat - aLat) * toRadians;
  const dLng = (bLng - aLng) * toRadians;
  const lat1 = aLat * toRadians;
  const lat2 = bLat * toRadians;
  const haversine = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return earthRadius * 2 * Math.atan2(Math.sqrt(haversine), Math.sqrt(1 - haversine));
}

function sendSocketMessage(socket: WebSocket, payload: unknown) {
  if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify(payload));
}

function attachRealtimeWorldServer(httpServer: ReturnType<typeof createServer>) {
  const webSocketServer = new WebSocketServer({ server: httpServer, path: '/ws/game' });

  webSocketServer.on('connection', (socket) => {
    sendSocketMessage(socket, { type: 'connected', serverTime: Date.now(), tickRateHz: 20 });

    socket.on('message', (rawMessage) => {
      let message: any;
      try {
        message = JSON.parse(rawMessage.toString());
      } catch {
        sendSocketMessage(socket, { type: 'error', code: 'invalid_json' });
        return;
      }

      if (message.type === 'authenticate') {
        const playerId = String(message.playerId || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 80);
        const lat = Number(message.lat);
        const lng = Number(message.lng);
        if (!playerId || !isValidCoordinate(lat, lng)) {
          sendSocketMessage(socket, { type: 'error', code: 'invalid_auth' });
          return;
        }

        const username = String(message.username || playerId).slice(0, 50);
        const avatarUrl = String(message.avatarUrl || '');
        const combatLevel = Number(message.combatLevel) || 1;
        const appearance = message.appearance;
        const heading = Number(message.heading) || 0;

        const existing = realtimePlayerPositions.get(playerId);
        const position: ServerPlayerPosition = {
          playerId,
          username: existing?.username || username,
          avatarUrl: existing?.avatarUrl || avatarUrl,
          combatLevel: existing?.combatLevel || combatLevel,
          appearance: existing?.appearance || appearance,
          lat,
          lng,
          heading,
          lastSequence: existing?.lastSequence || 0,
          updatedAt: Date.now(),
        };

        realtimePlayerPositions.set(playerId, position);
        if (!existing) schedulePlayerPositionPersistence();
        realtimeClients.set(socket, {
          playerId,
          lastSequence: position.lastSequence,
          lastWorldCellLat: lat,
          lastWorldCellLng: lng,
        });

        sendSocketMessage(socket, {
          type: 'authenticated',
          ...position,
          restored: Boolean(existing),
          serverTime: Date.now(),
        });

        // Send all other online players in proximity (~2500m) — EXCLUDE SELF
        const PROXIMITY_RADIUS_METERS = 2500;
        const nearbyPlayers: ServerPlayerPosition[] = [];
        realtimePlayerPositions.forEach((otherPos) => {
          if (otherPos.playerId !== playerId) {
            const dist = distanceMeters(lat, lng, otherPos.lat, otherPos.lng);
            if (dist <= PROXIMITY_RADIUS_METERS) {
              nearbyPlayers.push(otherPos);
            }
          }
        });
        sendSocketMessage(socket, {
          type: 'nearby_players',
          players: nearbyPlayers,
          serverTime: Date.now(),
        });

        // SERVER-AUTHORITATIVE WORLD STATE: send all nodes + dinos from spatial cells
        const worldCells = getCellsAroundLocation(lat, lng, 650);
        sendSocketMessage(socket, {
          type: 'world_state',
          nodes: worldCells.nodes,
          dinos: worldCells.dinos,
          serverTime: Date.now(),
        });

        // Broadcast join to other connected players in proximity
        const joinMsg = JSON.stringify({ type: 'player_joined', player: position, serverTime: Date.now() });
        realtimeClients.forEach((otherClient, otherSocket) => {
          if (otherSocket !== socket && otherSocket.readyState === WebSocket.OPEN) {
            const otherPos = realtimePlayerPositions.get(otherClient.playerId);
            if (otherPos && distanceMeters(lat, lng, otherPos.lat, otherPos.lng) <= PROXIMITY_RADIUS_METERS) {
              otherSocket.send(joinMsg);
            }
          }
        });
        return;
      }

      const client = realtimeClients.get(socket);
      if (!client) {
        sendSocketMessage(socket, { type: 'error', code: 'not_authenticated' });
        return;
      }

      // Query Spatial Grid cells — returns full authoritative world_state
      if (message.type === 'query_cells') {
        const queryLat = Number(message.lat);
        const queryLng = Number(message.lng);
        const radius = Number(message.radius) || 650;
        if (isValidCoordinate(queryLat, queryLng)) {
          const cellsData = getCellsAroundLocation(queryLat, queryLng, radius);
          sendSocketMessage(socket, {
            type: 'world_state',
            nodes: cellsData.nodes,
            dinos: cellsData.dinos,
            serverTime: Date.now(),
          });
          // Update client's last known cell center
          client.lastWorldCellLat = queryLat;
          client.lastWorldCellLng = queryLng;
        }
        return;
      }

      // Shared World Harvest Node
      if (message.type === 'harvest_node') {
        const nodeId = String(message.nodeId || '');
        const damage = Number(message.damage) || 25;
        const res = harvestCellNode(nodeId, damage);
        if (res.success && res.node) {
          const updateMsg = JSON.stringify({
            type: 'node_state_updated',
            node: res.node,
            nodeId: res.node.id,
            currentHealth: res.node.currentHealth,
            isDepleted: res.isDepleted,
            harvesterId: client.playerId,
          });
          realtimeClients.forEach((_c, s) => {
            if (s.readyState === WebSocket.OPEN) s.send(updateMsg);
          });
        }
        return;
      }

      // Shared World Dino Combat
      if (message.type === 'damage_dino') {
        const dinoId = String(message.dinoId || '');
        const damage = Number(message.damage) || 15;
        const torporDmg = Number(message.torporDamage) || 0;
        const res = damageCellDino(dinoId, damage, torporDmg);
        if (res.success && res.dino) {
          const updateMsg = JSON.stringify({
            type: 'dino_state_updated',
            dino: res.dino,
            dinoId: res.dino.id,
            damageTaken: damage,
            currentHp: res.dino.hp,
            currentTorpor: res.dino.torpor,
            isUnconscious: res.dino.isUnconscious,
            isDead: res.dino.isDead,
            attackerId: client.playerId,
          });
          realtimeClients.forEach((_c, s) => {
            if (s.readyState === WebSocket.OPEN) s.send(updateMsg);
          });
        }
        return;
      }

      // Shared World Dino Tranquilizing
      if (message.type === 'tranquilize_dino') {
        const dinoId = String(message.dinoId || '');
        const torporDmg = Number(message.torporDamage) || 35;
        const res = damageCellDino(dinoId, 0, torporDmg);
        if (res.success && res.dino) {
          const updateMsg = JSON.stringify({
            type: 'dino_state_updated',
            dino: res.dino,
            dinoId: res.dino.id,
            torporTaken: torporDmg,
            currentHp: res.dino.hp,
            currentTorpor: res.dino.torpor,
            isUnconscious: res.dino.isUnconscious,
            isDead: res.dino.isDead,
            attackerId: client.playerId,
          });
          realtimeClients.forEach((_c, s) => {
            if (s.readyState === WebSocket.OPEN) s.send(updateMsg);
          });
        }
        return;
      }

      // Shared World Dino Taming / State Update
      if (message.type === 'update_dino') {
        const dinoId = String(message.dinoId || '');
        const updates = message.updates || {};
        const res = updateCellDino(dinoId, updates);
        if (res.success && res.dino) {
          const updateMsg = JSON.stringify({
            type: 'dino_state_updated',
            dino: res.dino,
            dinoId: res.dino.id,
            currentHp: res.dino.hp,
            currentTorpor: res.dino.torpor,
            isUnconscious: res.dino.isUnconscious,
            isDead: res.dino.isDead,
            tameProgress: res.dino.tameProgress,
            tamingInventory: res.dino.tamingInventory,
            hunger: res.dino.hunger,
          });
          realtimeClients.forEach((_c, s) => {
            if (s.readyState === WebSocket.OPEN) s.send(updateMsg);
          });
        }
        return;
      }

      // Shared World Dino Removal (tamed into cryopod or carcass harvested)
      if (message.type === 'remove_dino') {
        const dinoId = String(message.dinoId || '');
        const removed = removeCellDino(dinoId);
        if (removed) {
          const remMsg = JSON.stringify({ type: 'dino_removed', dinoId, serverTime: Date.now() });
          realtimeClients.forEach((_c, s) => {
            if (s.readyState === WebSocket.OPEN) s.send(remMsg);
          });
        }
        return;
      }

      // Realtime Global & Proximity Chat
      if (message.type === 'chat_message') {
        const sender = realtimePlayerPositions.get(client.playerId);
        const chatPayload = JSON.stringify({
          type: 'chat_message',
          id: `msg_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          sender: sender?.username || 'Aventureiro',
          senderId: client.playerId,
          text: String(message.text || '').slice(0, 250),
          category: message.category || 'player',
          targetPlayerId: message.targetPlayerId,
          timestamp: Date.now(),
        });

        if (message.targetPlayerId) {
          realtimeClients.forEach((c, s) => {
            if ((c.playerId === message.targetPlayerId || c.playerId === client.playerId) && s.readyState === WebSocket.OPEN) {
              s.send(chatPayload);
            }
          });
        } else {
          realtimeClients.forEach((_c, s) => {
            if (s.readyState === WebSocket.OPEN) s.send(chatPayload);
          });
        }
        return;
      }

      // Player Emotes (wave, cheer, dance, taunt, bow)
      if (message.type === 'player_emote') {
        const sender = realtimePlayerPositions.get(client.playerId);
        const emotePayload = JSON.stringify({
          type: 'player_emote',
          playerId: client.playerId,
          username: sender?.username || 'Aventureiro',
          emote: String(message.emote || 'wave'),
          timestamp: Date.now(),
        });
        realtimeClients.forEach((_c, s) => {
          if (s.readyState === WebSocket.OPEN) s.send(emotePayload);
        });
        return;
      }

      // PvP Duel Negotiation & Combat
      if (message.type === 'duel_request' || message.type === 'duel_response' || message.type === 'duel_action' || message.type === 'duel_end') {
        const targetId = message.targetPlayerId;
        const duelPayload = JSON.stringify({
          ...message,
          fromPlayerId: client.playerId,
          fromUsername: realtimePlayerPositions.get(client.playerId)?.username || 'Desafiante',
          timestamp: Date.now(),
        });
        realtimeClients.forEach((c, s) => {
          if ((c.playerId === targetId || c.playerId === client.playerId) && s.readyState === WebSocket.OPEN) {
            s.send(duelPayload);
          }
        });
        return;
      }

      // Party / Tribe Invitations
      if (message.type === 'party_invite' || message.type === 'party_response' || message.type === 'party_leave') {
        const targetId = message.targetPlayerId;
        const partyPayload = JSON.stringify({
          ...message,
          fromPlayerId: client.playerId,
          fromUsername: realtimePlayerPositions.get(client.playerId)?.username || 'Líder',
          timestamp: Date.now(),
        });
        realtimeClients.forEach((c, s) => {
          if ((c.playerId === targetId || c.playerId === client.playerId) && s.readyState === WebSocket.OPEN) {
            s.send(partyPayload);
          }
        });
        return;
      }

      // Player-to-Player Item Trading
      if (message.type === 'trade_request' || message.type === 'trade_response' || message.type === 'trade_update' || message.type === 'trade_confirm' || message.type === 'trade_cancel') {
        const targetId = message.targetPlayerId;
        const tradePayload = JSON.stringify({
          ...message,
          fromPlayerId: client.playerId,
          fromUsername: realtimePlayerPositions.get(client.playerId)?.username || 'Comerciante',
          timestamp: Date.now(),
        });
        realtimeClients.forEach((c, s) => {
          if ((c.playerId === targetId || c.playerId === client.playerId) && s.readyState === WebSocket.OPEN) {
            s.send(tradePayload);
          }
        });
        return;
      }

      // Movement & Position Synchronization
      if (message.type === 'move' || message.type === 'teleport' || message.type === 'player_position') {
        const sequence = Math.floor(Number(message.sequence)) || (client.lastSequence + 1);
        const lat = Number(message.lat);
        const lng = Number(message.lng);
        const heading = Number(message.heading) || 0;
        const isMoving = Boolean(message.isMoving);
        const previous = realtimePlayerPositions.get(client.playerId);

        if (!previous || !isValidCoordinate(lat, lng)) {
          return;
        }

        const now = Date.now();
        const position: ServerPlayerPosition = {
          ...previous,
          lat,
          lng,
          heading,
          isStealthActive: Boolean(message.isStealthActive || message.isSneaking),
          isDead: Boolean(message.isDead),
          respawnInvisibilityRemaining: Number(message.respawnInvisibilityRemaining) || 0,
          lastSequence: sequence,
          updatedAt: now,
        };

        client.lastSequence = sequence;
        realtimePlayerPositions.set(client.playerId, position);
        schedulePlayerPositionPersistence();

        const presence = JSON.stringify({
          type: 'player_position',
          playerId: client.playerId,
          lat,
          lng,
          heading,
          isMoving,
          updatedAt: now,
          serverTime: now,
        });

        realtimeClients.forEach((_otherClient, otherSocket) => {
          if (otherSocket !== socket && otherSocket.readyState === WebSocket.OPEN) {
            otherSocket.send(presence);
          }
        });

        // SERVER-AUTHORITATIVE: auto-push new world cells when player moves >150m
        const cellDist = distanceMeters(client.lastWorldCellLat, client.lastWorldCellLng, lat, lng);
        if (cellDist > 150) {
          client.lastWorldCellLat = lat;
          client.lastWorldCellLng = lng;
          const newCells = getCellsAroundLocation(lat, lng, 650);
          sendSocketMessage(socket, {
            type: 'world_state_update',
            nodes: newCells.nodes,
            dinos: newCells.dinos,
            serverTime: Date.now(),
          });
        }
      }
    });

    socket.on('close', () => {
      const client = realtimeClients.get(socket);
      if (client) {
        realtimeClients.delete(socket);
        const leaveMsg = JSON.stringify({
          type: 'player_left',
          playerId: client.playerId,
          serverTime: Date.now(),
        });
        realtimeClients.forEach((_c, otherSocket) => {
          if (otherSocket.readyState === WebSocket.OPEN) otherSocket.send(leaveMsg);
        });
      }
    });
  });

  // Authoritative World Active Cell Tick (every 300ms for continuous locomotion, eliminating ticks & stutters)
  let cellTickCounter = 0;
  setInterval(() => {
    if (realtimeClients.size === 0) return;
    cellTickCounter++;
    const playerCoords = Array.from(realtimePlayerPositions.values()).map((p) => ({
      id: p.playerId,
      lat: p.lat,
      lng: p.lng,
      isSneaking: Boolean(p.isStealthActive),
      isDead: Boolean(p.isDead || (p.respawnInvisibilityRemaining && p.respawnInvisibilityRemaining > 0)),
    }));
    const tickResult = tickActiveSpatialCells(playerCoords, 0.3);

    if (tickResult.movedDinos.length > 0) {
      const moveMsg = JSON.stringify({ type: 'dino_positions', dinos: tickResult.movedDinos, serverTime: Date.now() });
      realtimeClients.forEach((_c, s) => {
        if (s.readyState === WebSocket.OPEN) s.send(moveMsg);
      });
    }

    // Run resource respawns & corpse cleanup every ~2.1 seconds (7 ticks)
    if (cellTickCounter % 7 === 0) {
      tickResult.respawnedNodes.forEach((node) => {
        const respawnMsg = JSON.stringify({
          type: 'node_state_updated',
          node,
          nodeId: node.id,
          currentHealth: node.maxHealth,
          isDepleted: false,
          serverTime: Date.now(),
        });
        realtimeClients.forEach((_c, s) => {
          if (s.readyState === WebSocket.OPEN) s.send(respawnMsg);
        });
      });

      tickResult.removedDinos.forEach((dinoId) => {
        const remMsg = JSON.stringify({ type: 'dino_removed', dinoId, serverTime: Date.now() });
        realtimeClients.forEach((_c, s) => {
          if (s.readyState === WebSocket.OPEN) s.send(remMsg);
        });
      });
    }

    // Broadcast unconscious dino taming & torpor changes from server tick
    if (tickResult.updatedDinos.length > 0) {
      tickResult.updatedDinos.forEach((dino) => {
        const updateMsg = JSON.stringify({
          type: 'dino_state_updated',
          dino,
          dinoId: dino.id,
          damageTaken: dino.lastDamageTaken,
          currentHp: dino.hp,
          currentTorpor: dino.torpor,
          isUnconscious: dino.isUnconscious,
          isDead: dino.isDead,
          tameProgress: dino.tameProgress,
          tamingInventory: dino.tamingInventory,
          hunger: dino.hunger,
          serverTime: Date.now(),
        });
        realtimeClients.forEach((_c, s) => {
          if (s.readyState === WebSocket.OPEN) s.send(updateMsg);
        });
      });
    }
  }, 300);

  return webSocketServer;
}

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

// SERVER-AUTHORITATIVE REST endpoint for spatial world cells (nodes + dinos)
app.get('/api/world/cells', (req, res) => {
  const lat = parseFloat(req.query.lat as string);
  const lng = parseFloat(req.query.lng as string);
  const radius = parseInt(req.query.radius as string) || 650;

  if (!isValidCoordinate(lat, lng)) {
    res.status(400).json({ error: 'Invalid lat/lng coordinates' });
    return;
  }

  const cellsData = getCellsAroundLocation(lat, lng, radius);
  res.json({
    nodes: cellsData.nodes,
    dinos: cellsData.dinos,
    cellCount: cellsData.cells.length,
    serverTime: Date.now(),
  });
});

app.post('/api/world/dino/update', (req, res) => {
  const { dinoId, updates } = req.body;
  if (!dinoId) {
    res.status(400).json({ error: 'Missing dinoId' });
    return;
  }
  const result = updateCellDino(dinoId, updates || {});
  if (result.success && result.dino) {
    res.json({ success: true, dino: result.dino });
  } else {
    res.status(404).json({ error: 'Dino not found' });
  }
});

app.post('/api/world/dino/remove', (req, res) => {
  const { dinoId } = req.body;
  if (!dinoId) {
    res.status(400).json({ error: 'Missing dinoId' });
    return;
  }
  const removed = removeCellDino(dinoId);
  if (removed) {
    res.json({ success: true });
  } else {
    res.status(404).json({ error: 'Dino not found' });
  }
});

app.get('/api/ecosystem/clock', (_req, res) => {
  res.json({
    epoch: ecosystemEpoch,
    startedAt: ecosystemStartedAt,
    serverNow: Date.now(),
  });
});

// Cached proxy for the Open-Meteo / Copernicus GLO-90 elevation service.
app.post('/api/elevation-proxy', async (req, res) => {
  const latitudes = Array.isArray(req.body?.latitudes) ? req.body.latitudes.map(Number) : [];
  const longitudes = Array.isArray(req.body?.longitudes) ? req.body.longitudes.map(Number) : [];
  if (
    latitudes.length === 0 ||
    latitudes.length !== longitudes.length ||
    latitudes.length > 100 ||
    latitudes.some((value: number) => !Number.isFinite(value) || value < -90 || value > 90) ||
    longitudes.some((value: number) => !Number.isFinite(value) || value < -180 || value > 180)
  ) {
    res.status(400).json({ error: 'Invalid elevation coordinate arrays (maximum 100 pairs).' });
    return;
  }

  const cacheKey = latitudes.map((lat: number, index: number) =>
    `${lat.toFixed(5)},${longitudes[index].toFixed(5)}`
  ).join('|');
  const cached = elevationCache.get(cacheKey);
  if (cached && Date.now() - cached.timestamp < ELEVATION_CACHE_TTL) {
    res.json({ elevations: cached.elevations, source: 'copernicus_glo90', cached: true });
    return;
  }

  try {
    const params = new URLSearchParams({
      latitude: latitudes.join(','),
      longitude: longitudes.join(','),
    });
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);
    const response = await fetch(`https://api.open-meteo.com/v1/elevation?${params}`, {
      signal: controller.signal,
      headers: { 'User-Agent': 'OthertWorld/1.0 elevation-terrain' },
    });
    clearTimeout(timeout);
    if (!response.ok) throw new Error(`Elevation provider returned ${response.status}`);
    const payload = await response.json() as { elevation?: number[] };
    if (!Array.isArray(payload.elevation) || payload.elevation.length !== latitudes.length) {
      throw new Error('Elevation provider returned an invalid sample count');
    }
    const elevations = payload.elevation.map(Number);
    elevationCache.set(cacheKey, { elevations, timestamp: Date.now() });
    res.json({ elevations, source: 'copernicus_glo90', cached: false });
  } catch (error: any) {
    res.status(502).json({ error: 'Elevation service unavailable', detail: error?.message || String(error) });
  }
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

// --- AUTHENTICATION ENDPOINTS ---
app.post('/api/auth/register', (req, res) => {
  const result = registerUser(req.body);
  if (!result.success) {
    res.status(400).json({ error: result.error });
    return;
  }
  res.json(result);
});

app.post('/api/auth/login', (req, res) => {
  const { identifier, password } = req.body;
  if (!identifier || !password) {
    res.status(400).json({ error: 'Usuário e senha são obrigatórios.' });
    return;
  }
  const result = loginUser(identifier, password);
  if (!result.success) {
    res.status(401).json({ error: result.error });
    return;
  }
  res.json(result);
});

app.get('/api/auth/me', (req, res) => {
  const authHeader = req.headers.authorization;
  const token = authHeader ? authHeader.replace('Bearer ', '').trim() : (req.query.token as string);
  if (!token) {
    res.status(401).json({ error: 'Token não fornecido.' });
    return;
  }
  const user = getUserByToken(token);
  if (!user) {
    res.status(401).json({ error: 'Sessão inválida ou expirada.' });
    return;
  }
  res.json({ success: true, user });
});

app.post('/api/auth/logout', (req, res) => {
  const authHeader = req.headers.authorization;
  const token = authHeader ? authHeader.replace('Bearer ', '').trim() : (req.body.token as string);
  if (token) logoutToken(token);
  res.json({ success: true });
});

app.post('/api/player/sync', (req, res) => {
  const authHeader = req.headers.authorization;
  const token = authHeader ? authHeader.replace('Bearer ', '').trim() : (req.body.token as string);
  if (!token) {
    res.status(401).json({ error: 'Não autorizado' });
    return;
  }
  const user = getUserByToken(token);
  if (!user) {
    res.status(401).json({ error: 'Sessão inválida' });
    return;
  }
  const { profile } = req.body;
  if (profile) {
    updateUserProfile(user.uid, profile);
  }
  res.json({ success: true });
});

// --- GEOLOCATION IP FALLBACK ---
app.get('/api/geo/ip', async (req, res) => {
  const ip = extractClientIp(req);
  const geo = await resolveLocationFromIp(ip);
  res.json(geo);
});

// --- SPATIAL WORLD CELLS (POKÉMON GO STYLE) ---
app.get('/api/world/cells', (req, res) => {
  const lat = parseFloat(req.query.lat as string);
  const lng = parseFloat(req.query.lng as string);
  const radius = parseFloat(req.query.radius as string) || 650;
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    res.status(400).json({ error: 'Invalid coordinates' });
    return;
  }
  const data = getCellsAroundLocation(lat, lng, radius);
  res.json(data);
});

app.post('/api/world/node/harvest', (req, res) => {
  const { nodeId, damage } = req.body;
  if (!nodeId) {
    res.status(400).json({ error: 'Missing nodeId' });
    return;
  }
  const result = harvestCellNode(nodeId, Number(damage) || 25);
  res.json(result);
});

app.post('/api/world/dino/damage', (req, res) => {
  const { dinoId, damage } = req.body;
  if (!dinoId) {
    res.status(400).json({ error: 'Missing dinoId' });
    return;
  }
  const result = damageCellDino(dinoId, Number(damage) || 15);
  res.json(result);
});

app.post('/api/world/dino/update', (req, res) => {
  const { dinoId, updates } = req.body;
  if (!dinoId) {
    res.status(400).json({ error: 'Missing dinoId' });
    return;
  }
  const result = updateCellDino(dinoId, updates || {});
  if (result.success && result.dino) {
    const payload = JSON.stringify({
      type: 'dino_state_updated',
      dinoId: result.dino.id,
      currentHp: result.dino.hp,
      currentTorpor: result.dino.torpor,
      isUnconscious: result.dino.isUnconscious,
      isDead: result.dino.isDead,
      tameProgress: result.dino.tameProgress,
      tamingInventory: result.dino.tamingInventory,
      hunger: result.dino.hunger,
      dino: result.dino,
    });
    realtimeClients.forEach((_, clientWs) => {
      if (clientWs.readyState === WebSocket.OPEN) {
        clientWs.send(payload);
      }
    });
  }
  res.json(result);
});

app.post('/api/world/dino/remove', (req, res) => {
  const { dinoId } = req.body;
  if (!dinoId) {
    res.status(400).json({ error: 'Missing dinoId' });
    return;
  }
  const success = removeCellDino(dinoId);
  if (success) {
    const payload = JSON.stringify({ type: 'dino_removed', dinoId });
    realtimeClients.forEach((_, clientWs) => {
      if (clientWs.readyState === WebSocket.OPEN) {
        clientWs.send(payload);
      }
    });
  }
  res.json({ success });
});

// Health check endpoint
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', time: new Date().toISOString(), realtimePlayers: realtimeClients.size });
});

app.get('/api/player-position/:playerId', (req, res) => {
  const playerId = String(req.params.playerId || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 80);
  const position = realtimePlayerPositions.get(playerId);
  if (!position) {
    res.status(404).json({ error: 'player_position_not_found' });
    return;
  }
  res.json(position);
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

  const httpServer = createServer(app);
  attachRealtimeWorldServer(httpServer);
  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`[Server] Running on http://0.0.0.0:${PORT}`);
    console.log(`[Realtime] WebSocket world state available at ws://0.0.0.0:${PORT}/ws/game`);
  });
}

startServer().catch((err) => {
  console.error('[Server] Initialization failed:', err);
});
