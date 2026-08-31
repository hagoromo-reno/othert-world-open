import fs from 'fs';
import path from 'path';
import { ResourceNode, BiomeType } from '../types/game';
import { LiveDinosaur } from '../types/dinosaur';
import { ALL_DINO_SPECIES_LIST, ARK_ISLAND_DINOSAURS } from '../data/arkDinosaurDatabase';

const EARTH_RADIUS_METERS = 6378137;
const MAX_MERCATOR_LATITUDE = 85.05112878;
export const SPATIAL_CELL_SIZE_METERS = 450; // Pokémon GO S2 Level 15 cell approximation (~450m)

export interface SpatialWorldCell {
  id: string;
  x: number;
  y: number;
  centerLat: number;
  centerLng: number;
  generatedEpoch: number;
  nodes: ResourceNode[];
  dinos: LiveDinosaur[];
}

export function geoToWorldMeters(lat: number, lng: number): { x: number; y: number } {
  const safeLat = Math.max(-MAX_MERCATOR_LATITUDE, Math.min(MAX_MERCATOR_LATITUDE, lat));
  const latitudeRadians = (safeLat * Math.PI) / 180;
  return {
    x: (EARTH_RADIUS_METERS * lng * Math.PI) / 180,
    y: EARTH_RADIUS_METERS * Math.log(Math.tan(Math.PI / 4 + latitudeRadians / 2)),
  };
}

export function worldMetersToGeo(x: number, y: number): { lat: number; lng: number } {
  return {
    lat: ((2 * Math.atan(Math.exp(y / EARTH_RADIUS_METERS)) - Math.PI / 2) * 180) / Math.PI,
    lng: (x / EARTH_RADIUS_METERS) * 180 / Math.PI,
  };
}

export function getSpatialCellKey(lat: number, lng: number, sizeMeters: number = SPATIAL_CELL_SIZE_METERS): string {
  const world = geoToWorldMeters(lat, lng);
  const cx = Math.floor(world.x / sizeMeters);
  const cy = Math.floor(world.y / sizeMeters);
  return `cell_${sizeMeters}_${cx}_${cy}`;
}

export function getDistanceMeters(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371000;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

function pseudoHash(str: string): number {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = (hash << 5) - hash + str.charCodeAt(i);
    hash |= 0;
  }
  return Math.abs(hash);
}

// In-memory active spatial cells with disk persistence in data/world-cells.json
const activeCells = new Map<string, SpatialWorldCell>();
const CELL_SPAWN_DURATION_MS = 25 * 60 * 1000; // 25 min spawn window (like Pokémon GO 15-30m spawns)

const DATA_DIR = path.resolve(process.cwd(), 'data');
const WORLD_CELLS_FILE = path.join(DATA_DIR, 'world-cells.json');

function ensureDataDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function loadWorldCellsFromDisk() {
  try {
    ensureDataDir();
    if (fs.existsSync(WORLD_CELLS_FILE)) {
      const raw = fs.readFileSync(WORLD_CELLS_FILE, 'utf8');
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        parsed.forEach((cell: SpatialWorldCell) => {
          activeCells.set(cell.id, cell);
        });
        console.log(`[SpatialWorldEngine] Restored ${activeCells.size} persisted world cells from disk.`);
      }
    }
  } catch (err) {
    console.error('[SpatialWorldEngine] Failed to load world cells from disk:', err);
  }
}

// Initial load on server boot
loadWorldCellsFromDisk();

let saveTimeout: NodeJS.Timeout | null = null;
function saveWorldCellsDebounced() {
  if (saveTimeout) clearTimeout(saveTimeout);
  saveTimeout = setTimeout(() => {
    try {
      ensureDataDir();
      const cellsArray = Array.from(activeCells.values());
      fs.writeFileSync(WORLD_CELLS_FILE, JSON.stringify(cellsArray, null, 2), 'utf8');
    } catch (err) {
      console.error('[SpatialWorldEngine] Failed to persist world cells:', err);
    }
  }, 1000);
}

function generateCellContent(cx: number, cy: number, centerLat: number, centerLng: number): SpatialWorldCell {
  const cellId = `cell_${SPATIAL_CELL_SIZE_METERS}_${cx}_${cy}`;
  const now = Date.now();
  const seedBase = `${cx}:${cy}`;
  const cellHash = pseudoHash(seedBase);

  // 1. Generate Deterministic Resource Nodes for this Cell
  const nodeCount = 5 + (cellHash % 5); // 5 to 9 nodes per cell
  const nodes: ResourceNode[] = [];
  const skillTypes: Array<ResourceNode['type']> = ['woodcutting', 'mining', 'foraging', 'fishing', 'hunting'];

  const nodeTemplates = [
    { type: 'woodcutting' as const, name: 'Carvalho Primordial Ancestral', icon: 'TreePine', rarity: 'common' as const },
    { type: 'mining' as const, name: 'Veio de Cobre Antigo', icon: 'Pickaxe', rarity: 'common' as const },
    { type: 'mining' as const, name: 'Veio de Ferro Rochoso', icon: 'Pickaxe', rarity: 'uncommon' as const },
    { type: 'foraging' as const, name: 'Arbusto de Bagas Místicas', icon: 'Flower2', rarity: 'common' as const },
    { type: 'fishing' as const, name: 'Cardume de Trutas das Águas Claras', icon: 'Fish', rarity: 'common' as const },
    { type: 'hunting' as const, name: 'Toca de Caça Primitiva', icon: 'Footprints', rarity: 'common' as const },
  ];

  for (let i = 0; i < nodeCount; i++) {
    const nodeHash = pseudoHash(`${seedBase}:node:${i}`);
    const jitterX = (((nodeHash % 1000) / 1000) - 0.5) * (SPATIAL_CELL_SIZE_METERS * 0.85);
    const jitterY = ((((nodeHash >> 4) % 1000) / 1000) - 0.5) * (SPATIAL_CELL_SIZE_METERS * 0.85);
    const worldCenter = geoToWorldMeters(centerLat, centerLng);
    const nodeGeo = worldMetersToGeo(worldCenter.x + jitterX, worldCenter.y + jitterY);

    const template = nodeTemplates[nodeHash % nodeTemplates.length];
    const maxHp = 60 + ((nodeHash % 5) * 20);

    nodes.push({
      id: `srv_node_${cx}_${cy}_${i}`,
      name: template.name,
      type: template.type,
      biome: 'primeval_forest' as BiomeType,
      levelReq: 1 + (nodeHash % 10),
      lat: nodeGeo.lat,
      lng: nodeGeo.lng,
      rarity: template.rarity,
      icon: template.icon,
      maxHealth: maxHp,
      currentHealth: maxHp,
      respawnTimeMs: 45000,
      isDepleted: false,
      drops: [
        {
          itemId: template.type === 'woodcutting' ? 'wood_oak' : template.type === 'mining' ? 'ore_copper' : 'fiber_primitive',
          minQty: 1,
          maxQty: 3,
          chance: 1.0,
        },
      ],
      xpReward: 35,
    });
  }

  // 2. Generate Deterministic Wild Dinosaurs for this Cell (Pokémon GO style spawns)
  const dinoCount = 2 + (cellHash % 3); // 2 to 4 living dinosaurs per cell
  const dinos: LiveDinosaur[] = [];
  const speciesKeys = Object.keys(ARK_ISLAND_DINOSAURS) as Array<keyof typeof ARK_ISLAND_DINOSAURS>;

  for (let j = 0; j < dinoCount; j++) {
    const dinoHash = pseudoHash(`${seedBase}:dino:${j}`);
    const jitterX = (((dinoHash % 1000) / 1000) - 0.5) * (SPATIAL_CELL_SIZE_METERS * 0.8);
    const jitterY = ((((dinoHash >> 5) % 1000) / 1000) - 0.5) * (SPATIAL_CELL_SIZE_METERS * 0.8);
    const worldCenter = geoToWorldMeters(centerLat, centerLng);
    const dinoGeo = worldMetersToGeo(worldCenter.x + jitterX, worldCenter.y + jitterY);

    const speciesId = speciesKeys[dinoHash % speciesKeys.length];
    const speciesConfig = ARK_ISLAND_DINOSAURS[speciesId] || ARK_ISLAND_DINOSAURS.parasaur;
    const level = 1 + (dinoHash % 45);
    const baseHp = speciesConfig.baseHp * (1 + (level - 1) * 0.05);

    dinos.push({
      id: `srv_dino_${cx}_${cy}_${j}`,
      speciesId,
      name: `${speciesConfig.name} Nv.${level}`,
      level,
      gender: dinoHash % 2 === 0 ? 'male' : 'female',
      scale: speciesConfig.scale || 1.0,
      lat: dinoGeo.lat,
      lng: dinoGeo.lng,
      targetLat: dinoGeo.lat,
      targetLng: dinoGeo.lng,
      altitude: 0,
      heading: (dinoHash % 360) * (Math.PI / 180),
      currentSpeed: 0,
      hp: Math.round(baseHp),
      maxHp: Math.round(baseHp),
      stamina: 100,
      maxStamina: 100,
      torpor: 0,
      maxTorpor: speciesConfig.torporThreshold * (1 + (level - 1) * 0.05),
      isUnconscious: false,
      isDead: false,
      state: 'grazing',
      stateTimer: 0,
      lastRoarTime: 0,
      lastAttackTime: 0,
      spawnTime: now,
      serverBornAt: now,
      birthLevel: level,
      isTamed: false,
      tameProgress: 0,
      primaryColor: speciesConfig.primaryColor || '#4d7c0f',
      secondaryColor: speciesConfig.secondaryColor || '#15803d',
      accentColor: speciesConfig.accentColor || '#eab308',
      currentBiome: 'primeval_forest',
    });
  }

  return {
    id: cellId,
    x: cx,
    y: cy,
    centerLat,
    centerLng,
    generatedEpoch: now,
    nodes,
    dinos,
  };
}

export function getOrCreateSpatialCell(lat: number, lng: number): SpatialWorldCell {
  const world = geoToWorldMeters(lat, lng);
  const cx = Math.floor(world.x / SPATIAL_CELL_SIZE_METERS);
  const cy = Math.floor(world.y / SPATIAL_CELL_SIZE_METERS);
  const cellId = `cell_${SPATIAL_CELL_SIZE_METERS}_${cx}_${cy}`;

  let cell = activeCells.get(cellId);
  const now = Date.now();

  // If cell doesn't exist or its spawn window expired, regenerate
  if (!cell || (now - cell.generatedEpoch > CELL_SPAWN_DURATION_MS)) {
    const center = worldMetersToGeo(
      (cx + 0.5) * SPATIAL_CELL_SIZE_METERS,
      (cy + 0.5) * SPATIAL_CELL_SIZE_METERS
    );
    // PRESERVE any dinos currently being tamed, knocked unconscious, or carrying taming inventory
    const preservedDinos = cell
      ? cell.dinos.filter(
          (d) =>
            d.isUnconscious ||
            (d.tameProgress && d.tameProgress > 0) ||
            (d.tamingInventory && d.tamingInventory.length > 0) ||
            (d.torpor && d.torpor > 10)
        )
      : [];

    const newCell = generateCellContent(cx, cy, center.lat, center.lng);
    
    // Re-insert preserved dinos
    preservedDinos.forEach((pd) => {
      const existingIdx = newCell.dinos.findIndex((d) => d.id === pd.id);
      if (existingIdx >= 0) {
        newCell.dinos[existingIdx] = pd;
      } else {
        newCell.dinos.unshift(pd);
      }
    });

    cell = newCell;
    activeCells.set(cellId, cell);
    saveWorldCellsDebounced();
  }

  // Respawn any nodes whose respawnTime has elapsed
  cell.nodes.forEach((node) => {
    if (node.isDepleted && node.lastDepletedAt && now - node.lastDepletedAt >= node.respawnTimeMs) {
      node.isDepleted = false;
      node.currentHealth = node.maxHealth;
      node.lastDepletedAt = undefined;
    }
  });

  return cell;
}

export function getCellsAroundLocation(lat: number, lng: number, radiusMeters: number = 650): {
  cells: SpatialWorldCell[];
  nodes: ResourceNode[];
  dinos: LiveDinosaur[];
} {
  const world = geoToWorldMeters(lat, lng);
  const steps = Math.ceil(radiusMeters / SPATIAL_CELL_SIZE_METERS);
  const centerCX = Math.floor(world.x / SPATIAL_CELL_SIZE_METERS);
  const centerCY = Math.floor(world.y / SPATIAL_CELL_SIZE_METERS);

  const cells: SpatialWorldCell[] = [];
  const allNodes: ResourceNode[] = [];
  const allDinos: LiveDinosaur[] = [];

  for (let dy = -steps; dy <= steps; dy++) {
    for (let dx = -steps; dx <= steps; dx++) {
      const cx = centerCX + dx;
      const cy = centerCY + dy;
      const cellCenter = worldMetersToGeo(
        (cx + 0.5) * SPATIAL_CELL_SIZE_METERS,
        (cy + 0.5) * SPATIAL_CELL_SIZE_METERS
      );
      if (getDistanceMeters(lat, lng, cellCenter.lat, cellCenter.lng) <= radiusMeters + SPATIAL_CELL_SIZE_METERS * 0.7) {
        const cell = getOrCreateSpatialCell(cellCenter.lat, cellCenter.lng);
        cells.push(cell);
        allNodes.push(...cell.nodes);
        allDinos.push(...cell.dinos);
      }
    }
  }

  return { cells, nodes: allNodes, dinos: allDinos };
}

export function harvestCellNode(nodeId: string, damage: number = 25): {
  success: boolean;
  node?: ResourceNode;
  isDepleted?: boolean;
} {
  for (const cell of activeCells.values()) {
    const node = cell.nodes.find((n) => n.id === nodeId);
    if (node) {
      if (node.isDepleted) {
        return { success: false, node, isDepleted: true };
      }
      node.currentHealth = Math.max(0, node.currentHealth - damage);
      if (node.currentHealth <= 0) {
        node.isDepleted = true;
        node.lastDepletedAt = Date.now();
      }
      saveWorldCellsDebounced();
      return { success: true, node, isDepleted: node.isDepleted };
    }
  }
  return { success: false };
}

export function damageCellDino(dinoId: string, damage: number, torporDmg: number = 0): {
  success: boolean;
  dino?: LiveDinosaur;
  isDead?: boolean;
} {
  for (const cell of activeCells.values()) {
    const dino = cell.dinos.find((d) => d.id === dinoId);
    if (dino) {
      if (dino.isDead) return { success: false, dino, isDead: true };
      dino.hp = Math.max(0, dino.hp - damage);
      if (torporDmg > 0) {
        dino.torpor = Math.min(dino.maxTorpor || 100, dino.torpor + torporDmg);
        if (dino.torpor >= (dino.maxTorpor || 100) * 0.75) {
          dino.isUnconscious = true;
          dino.state = 'sleeping';
        }
      }
      if (dino.hp <= 0) {
        dino.isDead = true;
        dino.state = 'dead';
      }
      saveWorldCellsDebounced();
      return { success: true, dino, isDead: dino.isDead };
    }
  }
  return { success: false };
}

export function updateCellDino(
  dinoId: string,
  updates: Partial<LiveDinosaur>
): { success: boolean; dino?: LiveDinosaur } {
  for (const cell of activeCells.values()) {
    const idx = cell.dinos.findIndex((d) => d.id === dinoId);
    if (idx >= 0) {
      cell.dinos[idx] = {
        ...cell.dinos[idx],
        ...updates,
      };
      saveWorldCellsDebounced();
      return { success: true, dino: cell.dinos[idx] };
    }
  }
  return { success: false };
}

export function removeCellDino(dinoId: string): boolean {
  for (const cell of activeCells.values()) {
    const idx = cell.dinos.findIndex((d) => d.id === dinoId);
    if (idx >= 0) {
      cell.dinos.splice(idx, 1);
      saveWorldCellsDebounced();
      return true;
    }
  }
  return false;
}

export function tickActiveSpatialCells(nearbyPlayerCoords: Array<{ lat: number; lng: number }>): {
  respawnedNodes: ResourceNode[];
  movedDinos: Array<{ id: string; lat: number; lng: number; heading: number; state: string }>;
  updatedDinos: LiveDinosaur[];
  removedDinos: string[];
} {
  const now = Date.now();
  const respawnedNodes: ResourceNode[] = [];
  const movedDinos: Array<{ id: string; lat: number; lng: number; heading: number; state: string }> = [];
  const updatedDinos: LiveDinosaur[] = [];
  const removedDinos: string[] = [];

  if (nearbyPlayerCoords.length === 0) {
    return { respawnedNodes, movedDinos, updatedDinos, removedDinos };
  }

  // Find all cells that are within 1200m of any online player
  const activeCellIds = new Set<string>();
  nearbyPlayerCoords.forEach((p) => {
    const world = geoToWorldMeters(p.lat, p.lng);
    const radius = 800;
    const steps = Math.ceil(radius / SPATIAL_CELL_SIZE_METERS);
    const centerCX = Math.floor(world.x / SPATIAL_CELL_SIZE_METERS);
    const centerCY = Math.floor(world.y / SPATIAL_CELL_SIZE_METERS);
    for (let dy = -steps; dy <= steps; dy++) {
      for (let dx = -steps; dx <= steps; dx++) {
        activeCellIds.add(`cell_${SPATIAL_CELL_SIZE_METERS}_${centerCX + dx}_${centerCY + dy}`);
      }
    }
  });

  activeCellIds.forEach((cellId) => {
    const cell = activeCells.get(cellId);
    if (!cell) return;

    // 1. Check Node Respawns
    cell.nodes.forEach((node) => {
      if (node.isDepleted && node.lastDepletedAt) {
        const respawnDuration = node.respawnTimeMs || 30000;
        if (now - node.lastDepletedAt >= respawnDuration) {
          node.isDepleted = false;
          node.currentHealth = node.maxHealth;
          node.lastDepletedAt = undefined;
          respawnedNodes.push({ ...node });
        }
      }
    });

    // 2. Simulate Dino Behavior & Gentle Roaming & Unconscious Taming
    for (let i = cell.dinos.length - 1; i >= 0; i--) {
      const dino = cell.dinos[i];

      // If dead for > 45s, remove corpse
      if (dino.isDead && dino.deadAt && now - dino.deadAt > 45000) {
        removedDinos.push(dino.id);
        cell.dinos.splice(i, 1);
        continue;
      }

      // If unconscious: simulate Torpor decay & Food consumption (ARK style)
      if (dino.isUnconscious) {
        // Torpor drain (~1.5 per 2s tick)
        const torporDrain = (dino.torporDrainRate || 1.5) * 2.0;
        dino.torpor = Math.max(0, (dino.torpor || 0) - torporDrain);

        // If torpor reaches <= 10, dino wakes up!
        if (dino.torpor <= 10) {
          dino.isUnconscious = false;
          dino.state = 'patrolling';
          dino.torpor = 0;
        } else {
          // Increase hunger over time (+7 per 2s tick)
          const maxHunger = dino.maxHunger || 1000;
          dino.hunger = Math.min(maxHunger, (dino.hunger || 0) + 7);

          // If hungry and has food in taming inventory, consume food!
          if (dino.hunger >= 75 && Array.isArray(dino.tamingInventory) && dino.tamingInventory.length > 0) {
            const foodIdx = dino.tamingInventory.findIndex((f) => f.quantity > 0);
            if (foodIdx >= 0) {
              const food = dino.tamingInventory[foodIdx];
              dino.hunger = Math.max(0, dino.hunger - 75);

              let progressGain = 14;
              if (food.itemId === 'raw_prime_meat') progressGain = 30;
              else if (food.itemId === 'mejoberry') progressGain = 18;
              else if (food.itemId === 'raw_meat' || food.itemId === 'raw_trout') progressGain = 14;
              else if (food.itemId === 'narcoberry') progressGain = 3;

              dino.tameProgress = Math.min(100, (dino.tameProgress || 0) + progressGain);
              if (dino.tameProgress >= 100) {
                dino.isTamed = true;
              }

              if (food.quantity <= 1) {
                dino.tamingInventory.splice(foodIdx, 1);
              } else {
                dino.tamingInventory[foodIdx] = { ...food, quantity: food.quantity - 1 };
              }
            }
          }
        }

        updatedDinos.push({ ...dino });
        saveWorldCellsDebounced();
        continue;
      }

      // If dead or tamed, do not walk
      if (dino.isDead || dino.isTamed) {
        continue;
      }

      // Gentle wandering (25% chance per tick)
      if (Math.random() < 0.25) {
        const wanderHeading = ((dino.heading || 0) + (Math.random() - 0.5) * 1.2 + Math.PI * 2) % (Math.PI * 2);
        // Move ~1.5 to 3.5 meters
        const stepDistMeters = 1.5 + Math.random() * 2.0;
        const earthR = 6378137;
        const dLat = (stepDistMeters * Math.cos(wanderHeading)) / earthR * (180 / Math.PI);
        const dLng = (stepDistMeters * Math.sin(wanderHeading)) / (earthR * Math.cos((cell.centerLat * Math.PI) / 180)) * (180 / Math.PI);

        // Keep dino within cell radius
        const newLat = dino.lat + dLat;
        const newLng = dino.lng + dLng;
        const distFromCenter = getDistanceMeters(newLat, newLng, cell.centerLat, cell.centerLng);

        if (distFromCenter <= SPATIAL_CELL_SIZE_METERS * 0.45) {
          dino.lat = newLat;
          dino.lng = newLng;
          dino.heading = wanderHeading;
          dino.state = Math.random() < 0.4 ? 'grazing' : 'patrolling';
          movedDinos.push({
            id: dino.id,
            lat: dino.lat,
            lng: dino.lng,
            heading: dino.heading,
            state: dino.state,
          });
        }
      }
    }
  });

  if (respawnedNodes.length > 0 || removedDinos.length > 0) {
    saveWorldCellsDebounced();
  }

  return { respawnedNodes, movedDinos, updatedDinos, removedDinos };
}

