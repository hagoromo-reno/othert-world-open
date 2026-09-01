import fs from 'fs';
import path from 'path';
import { ResourceNode, BiomeType } from '../types/game';
import { LiveDinosaur } from '../types/dinosaur';
import { ALL_DINO_SPECIES_LIST, ARK_ISLAND_DINOSAURS } from '../data/arkDinosaurDatabase';
import { getBiomeAtLocation } from '../utils/gameMath';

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
          // Preserve player-tamed companions and unconscious taming creatures
          const preservedDinos = (cell.dinos || []).filter(
            (d) => d.isTamed || d.isUnconscious || (d.tameProgress && d.tameProgress > 0)
          );
          if (preservedDinos.length > 0) {
            cell.dinos = preservedDinos;
            activeCells.set(cell.id, cell);
          }
        });
        console.log(`[SpatialWorldEngine] Sanitized world cells. Preserved cells with tamed dinos: ${activeCells.size}.`);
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

interface EcosystemGroupChoice {
  speciesId: string;
  social: 'pair' | 'herd' | 'pack' | 'solo';
  weight: number;
}

const BIOME_ECOSYSTEMS: Record<BiomeType, { herbivores: EcosystemGroupChoice[]; carnivores: EcosystemGroupChoice[] }> = {
  primeval_forest: {
    herbivores: [
      { speciesId: 'parasaur', social: 'herd', weight: 4 },
      { speciesId: 'trike', social: 'herd', weight: 3 },
      { speciesId: 'stego', social: 'pair', weight: 3 },
      { speciesId: 'pachy', social: 'pair', weight: 3 },
      { speciesId: 'dodo', social: 'herd', weight: 2 },
    ],
    carnivores: [
      { speciesId: 'raptor', social: 'pack', weight: 4 },
      { speciesId: 'dilo', social: 'pair', weight: 3 },
      { speciesId: 'carno', social: 'pair', weight: 2 },
    ],
  },
  redwood_highlands: {
    herbivores: [
      { speciesId: 'megaloceros', social: 'pair', weight: 4 },
      { speciesId: 'bronto', social: 'herd', weight: 2 },
      { speciesId: 'therizino', social: 'solo', weight: 2 },
      { speciesId: 'anky', social: 'pair', weight: 2 },
    ],
    carnivores: [
      { speciesId: 't_rex', social: 'solo', weight: 3 },
      { speciesId: 'direwolf', social: 'pack', weight: 3 },
      { speciesId: 'sabertooth', social: 'pair', weight: 2 },
    ],
  },
  volcanic_crags: {
    herbivores: [
      { speciesId: 'anky', social: 'solo', weight: 4 },
      { speciesId: 'trike', social: 'pair', weight: 3 },
    ],
    carnivores: [
      { speciesId: 'giga', social: 'solo', weight: 2 },
      { speciesId: 'carno', social: 'pair', weight: 3 },
      { speciesId: 'raptor', social: 'pack', weight: 3 },
    ],
  },
  coastal_shallows: {
    herbivores: [
      { speciesId: 'carbonemys', social: 'pair', weight: 4 },
      { speciesId: 'parasaur', social: 'herd', weight: 3 },
      { speciesId: 'dodo', social: 'herd', weight: 3 },
    ],
    carnivores: [
      { speciesId: 'baryonyx', social: 'pair', weight: 3 },
      { speciesId: 'spino', social: 'solo', weight: 2 },
      { speciesId: 'pteranodon', social: 'pair', weight: 3 },
    ],
  },
  swamp_marsh: {
    herbivores: [
      { speciesId: 'carbonemys', social: 'pair', weight: 3 },
      { speciesId: 'iguanodon', social: 'herd', weight: 3 },
      { speciesId: 'parasaur', social: 'pair', weight: 2 },
    ],
    carnivores: [
      { speciesId: 'spino', social: 'solo', weight: 3 },
      { speciesId: 'sarco', social: 'pair', weight: 3 },
      { speciesId: 'baryonyx', social: 'pair', weight: 2 },
    ],
  },
  tundra_peaks: {
    herbivores: [
      { speciesId: 'mammoth', social: 'herd', weight: 3 },
      { speciesId: 'megaloceros', social: 'pair', weight: 4 },
      { speciesId: 'woolly_rhino', social: 'pair', weight: 2 },
    ],
    carnivores: [
      { speciesId: 'direwolf', social: 'pack', weight: 4 },
      { speciesId: 'sabertooth', social: 'pair', weight: 3 },
    ],
  },
  ancient_ruins: {
    herbivores: [
      { speciesId: 'trike', social: 'herd', weight: 3 },
      { speciesId: 'stego', social: 'pair', weight: 3 },
      { speciesId: 'bronto', social: 'solo', weight: 2 },
    ],
    carnivores: [
      { speciesId: 't_rex', social: 'solo', weight: 3 },
      { speciesId: 'raptor', social: 'pack', weight: 3 },
      { speciesId: 'therizino', social: 'solo', weight: 2 },
    ],
  },
};

export function getDinoPhysicalRadius(speciesId: string, scale: number = 1.0): number {
  const config = ARK_ISLAND_DINOSAURS[speciesId];
  if (!config) return 2.8 * scale;
  if (config.archetype === 'sauropod' || config.id === 'bronto') {
    return 9.2; // 9.2m radius (~18.4m body length clearance for colossal sauropods)
  }
  if (config.id === 'giga' || config.id === 'spino' || config.id === 't_rex') {
    return 5.2; // 5.2m radius for apex predators
  }
  if (
    config.archetype === 'theropod_large' ||
    config.id === 'mammoth' ||
    config.id === 'quetzal'
  ) {
    return 4.2;
  }
  if (config.id === 'stego' || config.id === 'trike' || config.id === 'ankylosaurus' || config.id === 'carno') {
    return 3.5;
  }
  if (config.archetype === 'avian_small' || config.id === 'dodo' || config.id === 'dilophosaurus') {
    return 1.4;
  }
  return 2.6;
}

function pickEcosystemChoice(choices: EcosystemGroupChoice[], hash: number, isCarnivore: boolean = false): EcosystemGroupChoice {
  // ~18% chance to spawn an out-of-biome migrant wanderer from the global species catalog!
  const isMigrant = ((hash >> 5) % 100) < 18;
  if (isMigrant) {
    const pool = ALL_DINO_SPECIES_LIST.filter((d) =>
      isCarnivore ? d.diet === 'carnivore' || d.diet === 'piscivore' : d.diet === 'herbivore'
    );
    if (pool.length > 0) {
      const picked = pool[Math.abs(hash) % pool.length];
      return {
        speciesId: picked.id,
        social: picked.socialStructure === 'pack' ? 'pack' : picked.socialStructure === 'herd' ? 'herd' : picked.socialStructure === 'pair' ? 'pair' : 'solo',
        weight: 1,
      };
    }
  }

  const totalWeight = choices.reduce((acc, c) => acc + c.weight, 0);
  let roll = ((hash % 1000) / 1000) * totalWeight;
  for (const choice of choices) {
    if (roll < choice.weight) return choice;
    roll -= choice.weight;
  }
  return choices[0];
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

  // Resolve true geographical biome of cell
  const cellBiome = getBiomeAtLocation(centerLat, centerLng);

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
      biome: cellBiome,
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

  // 2. Generate Biome-Accurate Wild Dinosaurs with Couples, Herds, Packs & Solitary Apexes
  const dinos: LiveDinosaur[] = [];
  const eco = BIOME_ECOSYSTEMS[cellBiome] || BIOME_ECOSYSTEMS.primeval_forest;

  let dinoSequence = 0;
  const buildDino = (
    speciesId: string,
    lat: number,
    lng: number,
    gender: 'male' | 'female',
    socialRole: LiveDinosaur['socialRole'],
    partnerId?: string,
    herdId?: string,
    isLeader?: boolean
  ): LiveDinosaur => {
    dinoSequence++;
    const config = ARK_ISLAND_DINOSAURS[speciesId] || ARK_ISLAND_DINOSAURS.parasaur;
    const dinoHash = pseudoHash(`${seedBase}:dino:${dinoSequence}`);
    const level = 1 + (dinoHash % 45);
    const baseHp = config.baseHp * (1 + (level - 1) * 0.05);

    // Apex predators or berserk defenders fight strictly to the death
    const fightsToTheDeath =
      config.fleeHealthThreshold === 0 ||
      speciesId === 'giga' ||
      speciesId === 'therizino' ||
      (speciesId === 't_rex' && level >= 35);

    return {
      id: `srv_dino_${cx}_${cy}_${dinoSequence}`,
      speciesId,
      name: `${config.name} Nv.${level}`,
      level,
      gender,
      scale: config.scale || 1.0,
      lat,
      lng,
      targetLat: lat,
      targetLng: lng,
      altitude: config.archetype === 'pterosaur' ? 14 : 0,
      heading: (dinoHash % 360) * (Math.PI / 180),
      currentSpeed: 0,
      hp: Math.round(baseHp),
      maxHp: Math.round(baseHp),
      stamina: 100,
      maxStamina: 100,
      torpor: 0,
      maxTorpor: config.torporThreshold * (1 + (level - 1) * 0.05),
      isUnconscious: false,
      isDead: false,
      state: config.diet === 'herbivore' ? 'grazing' : 'patrolling',
      stateTimer: 0,
      socialRole,
      partnerId,
      herdId,
      isHerdLeader: isLeader,
      fightsToTheDeath,
      lastRoarTime: 0,
      lastAttackTime: 0,
      spawnTime: now,
      serverBornAt: now,
      birthLevel: level,
      isTamed: false,
      tameProgress: 0,
      primaryColor: config.primaryColor || '#4d7c0f',
      secondaryColor: config.secondaryColor || '#15803d',
      accentColor: config.accentColor || '#eab308',
      currentBiome: cellBiome,
    };
  };

  // Group 1: Herbivores (~70% of wild population)
  const herbHash = pseudoHash(`${seedBase}:herb`);
  const herbChoice = pickEcosystemChoice(eco.herbivores, herbHash, false);
  const herbJitterX = (((herbHash % 1000) / 1000) - 0.5) * (SPATIAL_CELL_SIZE_METERS * 0.7);
  const herbJitterY = ((((herbHash >> 3) % 1000) / 1000) - 0.5) * (SPATIAL_CELL_SIZE_METERS * 0.7);
  const herbWorld = geoToWorldMeters(centerLat, centerLng);
  const herbCenter = worldMetersToGeo(herbWorld.x + herbJitterX, herbWorld.y + herbJitterY);

  const herbPhysRad = getDinoPhysicalRadius(herbChoice.speciesId);
  const herbSocialRoll = Math.abs(herbHash >> 2) % 100;
  // Natural social breakdown: ~38% Solo wanderers, ~34% Couples, ~28% Herds
  const isHerbPair = (herbChoice.social === 'pair' && herbSocialRoll < 55) || (herbSocialRoll >= 38 && herbSocialRoll < 72);
  const isHerbHerd = (herbChoice.social === 'herd' && herbSocialRoll >= 45) || (herbSocialRoll >= 72);

  if (isHerbPair) {
    // Spawn Couple: 1 Male + 1 Female spaced by physical radius + safety buffer
    const maleId = `srv_dino_${cx}_${cy}_1`;
    const femaleId = `srv_dino_${cx}_${cy}_2`;
    const male = buildDino(herbChoice.speciesId, herbCenter.lat, herbCenter.lng, 'male', 'couple_male', femaleId);
    const mateDist = herbPhysRad * 2.2 + 4.0;
    const femGeo = worldMetersToGeo(herbWorld.x + herbJitterX + mateDist * 0.8, herbWorld.y + herbJitterY + mateDist * 0.6);
    const female = buildDino(herbChoice.speciesId, femGeo.lat, femGeo.lng, 'female', 'couple_female', maleId);
    dinos.push(male, female);
  } else if (isHerbHerd) {
    // Spawn Herd: 1 Leader + 1 or 2 Followers
    const herdId = `srv_herd_${cx}_${cy}_1`;
    const leader = buildDino(herbChoice.speciesId, herbCenter.lat, herbCenter.lng, 'male', 'herd_leader', undefined, herdId, true);
    dinos.push(leader);
    const followerCount = 1 + (Math.abs(herbHash) % 2); // 1 or 2 followers
    for (let h = 1; h <= followerCount; h++) {
      const angle = (h * Math.PI * 2) / (followerCount + 1);
      const dist = herbPhysRad * 2.4 + 5.0 + h * 3.5;
      const offX = Math.cos(angle) * dist;
      const offY = Math.sin(angle) * dist;
      const fGeo = worldMetersToGeo(herbWorld.x + herbJitterX + offX, herbWorld.y + herbJitterY + offY);
      const follower = buildDino(herbChoice.speciesId, fGeo.lat, fGeo.lng, h % 2 === 0 ? 'female' : 'male', 'herd_member', undefined, herdId, false);
      dinos.push(follower);
    }
  } else {
    // Solitary Herbivore (Lone male or lone female grazing freely)
    const gender = herbHash % 2 === 0 ? 'male' : 'female';
    const solo = buildDino(herbChoice.speciesId, herbCenter.lat, herbCenter.lng, gender, 'solo');
    dinos.push(solo);
  }

  // Group 2: Carnivores (~30% of wild population)
  const carnHash = pseudoHash(`${seedBase}:carn`);
  const carnChoice = pickEcosystemChoice(eco.carnivores, carnHash, true);
  // Separate carnivore by ~50-90m from herbivore group to allow hunting approach
  const carnAngle = ((carnHash % 360) * Math.PI) / 180;
  const carnDist = 50 + (carnHash % 45);
  const carnWorld = geoToWorldMeters(centerLat, centerLng);
  const maxSafeR = SPATIAL_CELL_SIZE_METERS * 0.35; // Keep well inside cell perimeter
  const rawCarnX = herbJitterX + Math.cos(carnAngle) * carnDist;
  const rawCarnY = herbJitterY + Math.sin(carnAngle) * carnDist;
  const carnOffX = Math.max(-maxSafeR, Math.min(maxSafeR, rawCarnX));
  const carnOffY = Math.max(-maxSafeR, Math.min(maxSafeR, rawCarnY));
  const carnCenter = worldMetersToGeo(carnWorld.x + carnOffX, carnWorld.y + carnOffY);

  const carnPhysRad = getDinoPhysicalRadius(carnChoice.speciesId);
  const carnSocialRoll = Math.abs(carnHash >> 3) % 100;
  // Natural social breakdown: ~45% Solitary, ~30% Couples, ~25% Packs
  const isCarnPack = (carnChoice.social === 'pack' && carnSocialRoll < 75) || (carnChoice.speciesId === 'raptor' && carnSocialRoll < 70);
  const isCarnPair = !isCarnPack && ((carnChoice.social === 'pair' && carnSocialRoll < 60) || carnSocialRoll < 35);

  if (isCarnPack) {
    // Alpha + 1 pack member spaced safely
    const packId = `srv_pack_${cx}_${cy}_1`;
    const alpha = buildDino(carnChoice.speciesId, carnCenter.lat, carnCenter.lng, 'male', 'pack_leader', undefined, packId, true);
    dinos.push(alpha);
    const pDist = carnPhysRad * 2.2 + 4.0;
    const mGeo = worldMetersToGeo(
      carnWorld.x + herbJitterX + Math.cos(carnAngle) * carnDist + pDist * 0.7,
      carnWorld.y + herbJitterY + Math.sin(carnAngle) * carnDist + pDist * 0.7
    );
    const member = buildDino(carnChoice.speciesId, mGeo.lat, mGeo.lng, 'female', 'pack_member', undefined, packId, false);
    dinos.push(member);
  } else if (isCarnPair) {
    // Carnivore Couple
    const maleId = `srv_dino_${cx}_${cy}_${dinoSequence + 1}`;
    const femaleId = `srv_dino_${cx}_${cy}_${dinoSequence + 2}`;
    const male = buildDino(carnChoice.speciesId, carnCenter.lat, carnCenter.lng, 'male', 'couple_male', femaleId);
    const pDist = carnPhysRad * 2.2 + 4.0;
    const fGeo = worldMetersToGeo(
      carnWorld.x + herbJitterX + Math.cos(carnAngle) * carnDist + pDist * 0.8,
      carnWorld.y + herbJitterY + Math.sin(carnAngle) * carnDist + pDist * 0.6
    );
    const female = buildDino(carnChoice.speciesId, fGeo.lat, fGeo.lng, 'female', 'couple_female', maleId);
    dinos.push(male, female);
  } else {
    // Solitary Apex Carnivore / Lone wandering hunter
    const gender = carnHash % 2 === 0 ? 'male' : 'female';
    const apex = buildDino(carnChoice.speciesId, carnCenter.lat, carnCenter.lng, gender, 'solo');
    dinos.push(apex);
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

export function tickActiveSpatialCells(
  nearbyPlayerCoords: Array<{ id?: string; lat: number; lng: number; isSneaking?: boolean; isDead?: boolean }>,
  deltaSec: number = 0.3
): {
  respawnedNodes: ResourceNode[];
  movedDinos: Array<{ id: string; lat: number; lng: number; heading: number; state: string; currentSpeed: number }>;
  updatedDinos: LiveDinosaur[];
  removedDinos: string[];
} {
  const now = Date.now();
  const respawnedNodes: ResourceNode[] = [];
  const movedDinos: Array<{ id: string; lat: number; lng: number; heading: number; state: string; currentSpeed: number }> = [];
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

      // If dead or tamed, do not simulate AI
      if (dino.isDead || dino.isTamed) {
        continue;
      }

      const config = ARK_ISLAND_DINOSAURS[dino.speciesId] || ARK_ISLAND_DINOSAURS.parasaur;
      let posChanged = false;
      let stateChanged = false;
      const isCarnivore = config.diet === 'carnivore' || config.diet === 'piscivore';

      // -------------------------------------------------------------
      // A. FIGHT OR FLEE CHECK (Health threshold & Berserk / Deathfight)
      // -------------------------------------------------------------
      const hpRatio = dino.maxHp > 0 ? dino.hp / dino.maxHp : 1;
      const shouldFlee =
        !dino.fightsToTheDeath &&
        config.fleeHealthThreshold > 0 &&
        hpRatio <= config.fleeHealthThreshold;

      if (shouldFlee && dino.state !== 'fleeing') {
        dino.state = 'fleeing';
        dino.stateTimer = now + 12000; // Flee for at least 12 seconds
        stateChanged = true;
      } else if (dino.state === 'fleeing' && dino.stateTimer && now >= dino.stateTimer) {
        dino.state = isCarnivore ? 'patrolling' : 'grazing';
        dino.fleeingFromId = undefined;
        stateChanged = true;
      }

      // -------------------------------------------------------------
      // B. FLEEING BEHAVIOR (Sprint away from threat & Disengage on Distance)
      // -------------------------------------------------------------
      if (dino.state === 'fleeing') {
        const sprintSpeed = (config.sprintSpeed || 6.5) * (0.9 + (dino.level % 6) * 0.04);
        const sprintDist = sprintSpeed * deltaSec;
        let fleeAngle = dino.heading || 0;

        if (dino.fleeingFromId) {
          const threat = cell.dinos.find((d) => d.id === dino.fleeingFromId);
          if (threat && !threat.isDead) {
            const threatDist = getDistanceMeters(dino.lat, dino.lng, threat.lat, threat.lng);
            // DISTANCE-BASED DISENGAGEMENT: If prey opened > 38m of distance, threat is lost! Calm down!
            if (threatDist > 38.0) {
              dino.state = 'grazing';
              dino.fleeingFromId = undefined;
              dino.currentSpeed = 0;
              dino.stateTimer = now + 6000;
              stateChanged = true;
            } else {
              fleeAngle = Math.atan2(dino.lat - threat.lat, dino.lng - threat.lng);
            }
          } else {
            // Threat is dead or despawned
            dino.state = 'grazing';
            dino.fleeingFromId = undefined;
            dino.currentSpeed = 0;
            dino.stateTimer = now + 6000;
            stateChanged = true;
          }
        }

        if (dino.state === 'fleeing') {
          const distFromCenter = getDistanceMeters(dino.lat, dino.lng, cell.centerLat, cell.centerLng);
          if (distFromCenter > SPATIAL_CELL_SIZE_METERS * 0.42) {
            // Steer inward so fleeing creature does not freeze on cell perimeter
            fleeAngle = Math.atan2(cell.centerLat - dino.lat, cell.centerLng - dino.lng);
          }
          const earthR = 6378137;
          const dLat = (sprintDist * Math.cos(fleeAngle)) / earthR * (180 / Math.PI);
          const dLng = (sprintDist * Math.sin(fleeAngle)) / (earthR * Math.cos((cell.centerLat * Math.PI) / 180)) * (180 / Math.PI);
          dino.lat += dLat;
          dino.lng += dLng;
          dino.heading = fleeAngle;
          dino.currentSpeed = sprintSpeed;
          posChanged = true;
        }
      }

      // -------------------------------------------------------------
      // C. UNIFIED COUPLE ESCORT (Parallel Walking Side-by-Side)
      // Both Carnivore & Herbivore couples stay in formation!
      // -------------------------------------------------------------
      if (dino.partnerId && dino.socialRole === 'couple_female') {
        const mate = cell.dinos.find((d) => d.id === dino.partnerId);
        if (mate && !mate.isDead && !mate.isUnconscious) {
          if (mate.state === 'fleeing') {
            dino.state = 'fleeing';
            dino.heading = mate.heading;
            dino.currentSpeed = mate.currentSpeed;
            dino.stateTimer = mate.stateTimer;
            const step = dino.currentSpeed * deltaSec;
            const earthR = 6378137;
            dino.lat += (step * Math.cos(dino.heading)) / earthR * (180 / Math.PI);
            dino.lng += (step * Math.sin(dino.heading)) / (earthR * Math.cos((cell.centerLat * Math.PI) / 180)) * (180 / Math.PI);
            posChanged = true;
            stateChanged = true;
          } else if (mate.state === 'defending_herd' || mate.state === 'attacking') {
            dino.state = mate.state;
            dino.heading = mate.heading;
            dino.currentSpeed = 0;
            stateChanged = true;
          } else {
            // Stable lateral escort formation (placed 5.5 to 7.0 meters alongside mate, slightly trailing)
            const carnPhysRad = getDinoPhysicalRadius(dino.speciesId, dino.scale);
            const sideDistMeters = Math.max(5.5, carnPhysRad * 2.0);
            const mateHeading = mate.heading || 0;
            const perpAngle = mateHeading + Math.PI / 2;
            const rearAngle = mateHeading + Math.PI;
            const earthR = 6378137;

            // Compute formation slot coordinates
            const slotOffsetLat = (sideDistMeters * Math.cos(perpAngle) + 1.5 * Math.cos(rearAngle)) / earthR * (180 / Math.PI);
            const slotOffsetLng = (sideDistMeters * Math.sin(perpAngle) + 1.5 * Math.sin(rearAngle)) / (earthR * Math.cos((cell.centerLat * Math.PI) / 180)) * (180 / Math.PI);
            const idealLat = mate.lat + slotOffsetLat;
            const idealLng = mate.lng + slotOffsetLng;
            const distToSlot = getDistanceMeters(dino.lat, dino.lng, idealLat, idealLng);

            // Synchronize state and orientation with mate
            dino.heading = mate.heading;
            dino.currentSpeed = mate.currentSpeed;
            dino.state = mate.state;

            if (distToSlot > 0.05) {
              const catchupFactor = distToSlot > 8.0 ? 1.4 : 1.0;
              const moveSpeed = Math.max(dino.currentSpeed || 2.4, 2.0) * catchupFactor;
              const step = Math.min(distToSlot, moveSpeed * deltaSec);
              const toSlotAngle = Math.atan2(idealLat - dino.lat, idealLng - dino.lng);
              dino.lat += (step * Math.cos(toSlotAngle)) / earthR * (180 / Math.PI);
              dino.lng += (step * Math.sin(toSlotAngle)) / (earthR * Math.cos((cell.centerLat * Math.PI) / 180)) * (180 / Math.PI);
            }
            posChanged = true;
          }
          continue;
        }
      }

      // -------------------------------------------------------------
      // D. CARNIVORE & AGGRESSIVE APEX HUNTING (Players & Herbivores)
      // -------------------------------------------------------------
      else if (isCarnivore || config.temperament === 'aggressive' || config.temperament === 'territorial') {
        const baseAggro = config.aggroRadius || (isCarnivore ? 32 : 22);

        // 1. Evaluate nearby players as high-priority targets
        let targetPlayer: { id: string; lat: number; lng: number; dist: number } | null = null;
        let minPlayerDist = 999;

        for (const p of nearbyPlayerCoords) {
          if (p.isDead) continue;
          const pDist = getDistanceMeters(dino.lat, dino.lng, p.lat, p.lng);
          const effectiveAggro = p.isSneaking ? baseAggro * 0.4 : baseAggro;
          const isCurrentTarget = (dino as any).targetPlayerId === p.id;
          const maxLeashDist = baseAggro * 1.55;

          // Target if entering aggro radius, or maintain pursuit up to maxLeashDist
          if ((isCurrentTarget && pDist <= maxLeashDist) || (!isCurrentTarget && pDist <= effectiveAggro)) {
            if (pDist < minPlayerDist) {
              minPlayerDist = pDist;
              targetPlayer = { id: p.id || 'player', lat: p.lat, lng: p.lng, dist: pDist };
            }
          }
        }

        // Did previously targeted player escape beyond leash distance?
        if (!targetPlayer && (dino as any).targetPlayerId) {
          (dino as any).targetPlayerId = undefined;
          dino.state = 'resting';
          dino.currentSpeed = 0;
          dino.stateTimer = now + 4000;
          stateChanged = true;
        }

        // If player is targeted: pursue and attack player!
        if (targetPlayer) {
          (dino as any).targetPlayerId = targetPlayer.id;
          dino.huntingTargetId = undefined;
          const huntAngle = Math.atan2(targetPlayer.lat - dino.lat, targetPlayer.lng - dino.lng);
          dino.heading = huntAngle;

          const carnRad = getDinoPhysicalRadius(dino.speciesId, dino.scale);
          const combatRange = Math.max(2.6, carnRad + 0.8);

          if (minPlayerDist <= combatRange + 1.0) {
            // Reached player: strike in melee combat!
            dino.state = 'attacking';
            dino.currentSpeed = 0;
            stateChanged = true;
            (dino as any).isAttacking = true;
            (dino as any).attackTargetPlayerId = targetPlayer.id;
            dino.lastAttackTime = now;
            updatedDinos.push({ ...dino });
          } else {
            // Full sprint chase towards player!
            dino.state = 'hunting';
            (dino as any).isAttacking = false;
            stateChanged = true;

            const sprintSpeed = (config.sprintSpeed || 8.0) * (0.95 + (dino.level % 6) * 0.03);
            const stepDist = Math.min(minPlayerDist - combatRange + 0.2, sprintSpeed * deltaSec);
            const earthR = 6378137;
            const dLat = (stepDist * Math.cos(huntAngle)) / earthR * (180 / Math.PI);
            const dLng = (stepDist * Math.sin(huntAngle)) / (earthR * Math.cos((cell.centerLat * Math.PI) / 180)) * (180 / Math.PI);
            dino.lat += dLat;
            dino.lng += dLng;
            dino.currentSpeed = sprintSpeed;
            posChanged = true;
          }
        }

        // 2. If no player in range: Hunt wild herbivore prey
        else {
          let targetPrey: LiveDinosaur | null = null;
          let minPreyDist = 45;

          // Check existing prey target
          if (dino.huntingTargetId) {
            const existingPrey = cell.dinos.find((d) => d.id === dino.huntingTargetId && !d.isDead && !d.isUnconscious);
            if (existingPrey) {
              const curDist = getDistanceMeters(dino.lat, dino.lng, existingPrey.lat, existingPrey.lng);
              // DISTANCE-BASED DISENGAGEMENT:
              // If prey escaped beyond 38m or hunt has lasted > 14 seconds without catch:
              if (curDist > 38.0 || (dino.huntStartTime && now - dino.huntStartTime > 14000)) {
                // Battle terminates! Predator rests, prey calms down!
                dino.huntingTargetId = undefined;
                dino.huntStartTime = undefined;
                dino.state = 'resting';
                dino.currentSpeed = 0;
                dino.stateTimer = now + 4500;
                stateChanged = true;

                existingPrey.state = 'grazing';
                existingPrey.fleeingFromId = undefined;
                existingPrey.currentSpeed = 0;
                existingPrey.stateTimer = now + 6000;
                updatedDinos.push({ ...existingPrey });
              } else {
                targetPrey = existingPrey;
                minPreyDist = curDist;
              }
            } else {
              dino.huntingTargetId = undefined;
              dino.huntStartTime = undefined;
            }
          }

          // If no active prey, scan for nearest live herbivore
          if (!targetPrey && (!dino.stateTimer || now >= dino.stateTimer)) {
            for (const other of cell.dinos) {
              if (other.id === dino.id || other.isDead || other.isUnconscious || other.isTamed) continue;
              const otherConfig = ARK_ISLAND_DINOSAURS[other.speciesId];
              if (otherConfig && otherConfig.diet === 'herbivore') {
                const dist = getDistanceMeters(dino.lat, dino.lng, other.lat, other.lng);
                if (dist < minPreyDist) {
                  minPreyDist = dist;
                  targetPrey = other;
                }
              }
            }
            if (targetPrey) {
              dino.huntStartTime = now;
            }
          }

          if (targetPrey) {
            const huntAngle = Math.atan2(targetPrey.lat - dino.lat, targetPrey.lng - dino.lng);
            dino.heading = huntAngle;

            // Herbivore detects predator within 32m and actively flees!
            if (minPreyDist <= 32) {
              const preyConfig = ARK_ISLAND_DINOSAURS[targetPrey.speciesId] || ARK_ISLAND_DINOSAURS.parasaur;
              if (preyConfig.temperament === 'skittish' || preyConfig.temperament === 'passive') {
                targetPrey.state = 'fleeing';
                targetPrey.fleeingFromId = dino.id;
                targetPrey.stateTimer = now + 12000;
                if (targetPrey.partnerId) {
                  const partner = cell.dinos.find((d) => d.id === targetPrey!.partnerId);
                  if (partner && !partner.isDead && partner.state !== 'fleeing') {
                    partner.state = 'fleeing';
                    partner.fleeingFromId = dino.id;
                    partner.stateTimer = now + 12000;
                  }
                }
              } else if (preyConfig.temperament === 'defensive') {
                targetPrey.state = 'defending_herd';
                targetPrey.heading = Math.atan2(dino.lat - targetPrey.lat, dino.lng - targetPrey.lng);
                targetPrey.currentSpeed = 0;
              }
            }

            const carnRad = getDinoPhysicalRadius(dino.speciesId, dino.scale);
            const preyRad = getDinoPhysicalRadius(targetPrey.speciesId, targetPrey.scale);
            const combatRange = Math.max(3.2, (carnRad + preyRad) * 0.95);

            if (minPreyDist <= combatRange + 1.2) {
              dino.state = 'attacking';
              dino.currentSpeed = 0;
              dino.heading = huntAngle;
              stateChanged = true;

              const carnDmg = Math.round(config.baseAttack * (0.85 + Math.random() * 0.3) * (1 + dino.level * 0.02));
              targetPrey.hp = Math.max(0, targetPrey.hp - carnDmg);
              targetPrey.lastDamageTaken = carnDmg;
              dino.lastAttackTime = now;

              const preyConfig = ARK_ISLAND_DINOSAURS[targetPrey.speciesId] || ARK_ISLAND_DINOSAURS.parasaur;
              if (preyConfig.temperament === 'defensive' || targetPrey.fightsToTheDeath) {
                const preyDmg = Math.round(preyConfig.baseAttack * (0.8 + Math.random() * 0.3) * (1 + targetPrey.level * 0.02));
                dino.hp = Math.max(0, dino.hp - preyDmg);
                dino.lastDamageTaken = preyDmg;
                targetPrey.state = 'defending_herd';
                targetPrey.currentSpeed = 0;
              }

              if (targetPrey.hp <= 0) {
                targetPrey.isDead = true;
                targetPrey.deadAt = now;
                targetPrey.state = 'dead';
                targetPrey.currentSpeed = 0;
                dino.state = 'resting';
                dino.hunger = 0;
                dino.currentSpeed = 0;
                dino.hp = Math.min(dino.maxHp, dino.hp + 65);
                dino.huntingTargetId = undefined;
                dino.huntStartTime = undefined;
                dino.stateTimer = now + 8000;
              } else {
                const preyHpRatio = targetPrey.maxHp > 0 ? targetPrey.hp / targetPrey.maxHp : 1;
                if (preyHpRatio <= preyConfig.fleeHealthThreshold && !targetPrey.fightsToTheDeath) {
                  targetPrey.state = 'fleeing';
                  targetPrey.fleeingFromId = dino.id;
                  targetPrey.stateTimer = now + 12000;
                }
              }

              updatedDinos.push({ ...targetPrey });
              updatedDinos.push({ ...dino });
            } else {
              // Full sprint chase towards prey!
              dino.state = 'hunting';
              dino.huntingTargetId = targetPrey.id;
              stateChanged = true;

              const sprintSpeed = (config.sprintSpeed || 7.5) * (0.95 + (dino.level % 6) * 0.03);
              const maxAdvance = Math.max(0.2, minPreyDist - combatRange);
              const stepDist = Math.min(maxAdvance, sprintSpeed * deltaSec);
              const earthR = 6378137;
              const dLat = (stepDist * Math.cos(huntAngle)) / earthR * (180 / Math.PI);
              const dLng = (stepDist * Math.sin(huntAngle)) / (earthR * Math.cos((cell.centerLat * Math.PI) / 180)) * (180 / Math.PI);
              dino.lat += dLat;
              dino.lng += dLng;
              dino.heading = huntAngle;
              dino.currentSpeed = sprintSpeed;
              posChanged = true;
            }
          } else {
            // No target nearby: natural peaceful patrol/resting cycle
            if (!dino.stateTimer || now >= dino.stateTimer) {
              if (dino.state === 'patrolling') {
                dino.state = 'resting';
                dino.currentSpeed = 0;
                dino.stateTimer = now + (3500 + Math.random() * 4500);
              } else {
                dino.state = 'patrolling';
                dino.heading = ((dino.heading || 0) + (Math.random() - 0.5) * 1.5 + Math.PI * 2) % (Math.PI * 2);
                dino.currentSpeed = (config.baseSpeed || 2.4) * (0.85 + (dino.level % 7) * 0.04);
                dino.stateTimer = now + (4000 + Math.random() * 5000);
              }
              stateChanged = true;
            }

            if (dino.state === 'patrolling' && dino.currentSpeed > 0) {
              const distFromCenter = getDistanceMeters(dino.lat, dino.lng, cell.centerLat, cell.centerLng);
              if (distFromCenter > SPATIAL_CELL_SIZE_METERS * 0.40) {
                dino.heading = Math.atan2(cell.centerLat - dino.lat, cell.centerLng - dino.lng);
              }

              const stepDistMeters = dino.currentSpeed * deltaSec;
              const earthR = 6378137;
              const dLat = (stepDistMeters * Math.cos(dino.heading)) / earthR * (180 / Math.PI);
              const dLng = (stepDistMeters * Math.sin(dino.heading)) / (earthR * Math.cos((cell.centerLat * Math.PI) / 180)) * (180 / Math.PI);
              dino.lat += dLat;
              dino.lng += dLng;
              posChanged = true;
            }
          }
        }
      }

      // -------------------------------------------------------------
      // D. HERBIVORE SOCIAL BEHAVIOR (Couples & Herds)
      // -------------------------------------------------------------
      else {
        let hasSocialAction = false;

        // Herd Member Coordination: Follow herd leader
        if (!hasSocialAction && dino.herdId && !dino.isHerdLeader) {
          const leader = cell.dinos.find((d) => d.herdId === dino.herdId && d.isHerdLeader && !d.isDead);
          if (leader) {
            const distToLeader = getDistanceMeters(dino.lat, dino.lng, leader.lat, leader.lng);
            if (distToLeader > 12.0) {
              const followAngle = Math.atan2(leader.lat - dino.lat, leader.lng - dino.lng);
              const followSpeed = (config.baseSpeed || 2.2) * 1.1;
              const step = Math.min(distToLeader - 6.5, followSpeed * deltaSec);
              const earthR = 6378137;
              const dLat = (step * Math.cos(followAngle)) / earthR * (180 / Math.PI);
              const dLng = (step * Math.sin(followAngle)) / (earthR * Math.cos((cell.centerLat * Math.PI) / 180)) * (180 / Math.PI);
              dino.lat += dLat;
              dino.lng += dLng;
              dino.heading = followAngle;
              dino.currentSpeed = followSpeed;
              dino.state = 'patrolling';
              posChanged = true;
              hasSocialAction = true;
            } else {
              dino.currentSpeed = 0;
              dino.state = 'grazing';
              hasSocialAction = true;
            }
          }
        }

        // 3. Peaceful continuous roaming / grazing for solitary / leader herbivores
        if (!hasSocialAction) {
          if (!dino.stateTimer || now >= dino.stateTimer) {
            if (dino.state === 'patrolling') {
              // Pause to graze peacefully
              dino.state = 'grazing';
              dino.currentSpeed = 0;
              dino.stateTimer = now + (3500 + Math.random() * 5000);
            } else {
              // Start walking smoothly to new pasture
              dino.state = 'patrolling';
              dino.heading = ((dino.heading || 0) + (Math.random() - 0.5) * 1.4 + Math.PI * 2) % (Math.PI * 2);
              dino.currentSpeed = (config.baseSpeed || 2.2) * (0.85 + (dino.level % 7) * 0.04);
              dino.stateTimer = now + (4000 + Math.random() * 5000);
            }
            stateChanged = true;
          }

          if (dino.state === 'patrolling' && dino.currentSpeed > 0) {
            const distFromCenter = getDistanceMeters(dino.lat, dino.lng, cell.centerLat, cell.centerLng);
            if (distFromCenter > SPATIAL_CELL_SIZE_METERS * 0.40) {
              // Smoothly steer back towards cell center when nearing perimeter
              dino.heading = Math.atan2(cell.centerLat - dino.lat, cell.centerLng - dino.lng);
            }

            const stepDistMeters = dino.currentSpeed * deltaSec;
            const earthR = 6378137;
            const dLat = (stepDistMeters * Math.cos(dino.heading)) / earthR * (180 / Math.PI);
            const dLng = (stepDistMeters * Math.sin(dino.heading)) / (earthR * Math.cos((cell.centerLat * Math.PI) / 180)) * (180 / Math.PI);
            dino.lat += dLat;
            dino.lng += dLng;
            posChanged = true;
          }
        }
      }

      if (posChanged || stateChanged) {
        movedDinos.push({
          id: dino.id,
          lat: dino.lat,
          lng: dino.lng,
          heading: dino.heading,
          state: dino.state,
          currentSpeed: dino.currentSpeed || 0,
        });
      }
    }

    // 3. PHYSICAL ANTI-CLIPPING & SEPARATION PASS (Boids Repulsion)
    // Ensures no two living dinosaurs overlap or walk inside each other
    for (let j = 0; j < cell.dinos.length; j++) {
      const dinoA = cell.dinos[j];
      if (dinoA.isDead) continue;
      const radA = getDinoPhysicalRadius(dinoA.speciesId, dinoA.scale);

      for (let k = j + 1; k < cell.dinos.length; k++) {
        const dinoB = cell.dinos[k];
        if (dinoB.isDead) continue;
        const altDiff = Math.abs((dinoA.altitude || 0) - (dinoB.altitude || 0));
        if (altDiff > 6) continue; // One is flying high in the sky, the other is on the ground
        const radB = getDinoPhysicalRadius(dinoB.speciesId, dinoB.scale);
        const minDist = (radA + radB) * 0.95;

        const d = getDistanceMeters(dinoA.lat, dinoA.lng, dinoB.lat, dinoB.lng);
        if (d < minDist && d > 0.0001) {
          const overlap = minDist - d;
          const pushDist = Math.min(overlap * 0.55, 1.8);
          const angleAtoB = Math.atan2(dinoB.lat - dinoA.lat, dinoB.lng - dinoA.lng);

          const earthR = 6378137;
          const dLat = (pushDist * Math.cos(angleAtoB)) / earthR * (180 / Math.PI);
          const dLng = (pushDist * Math.sin(angleAtoB)) / (earthR * Math.cos((cell.centerLat * Math.PI) / 180)) * (180 / Math.PI);

          // Push apart in opposite directions
          dinoA.lat -= dLat;
          dinoA.lng -= dLng;
          dinoB.lat += dLat;
          dinoB.lng += dLng;

          // Sync into movedDinos
          const syncMoved = (targetDino: LiveDinosaur) => {
            const idx = movedDinos.findIndex((m) => m.id === targetDino.id);
            if (idx >= 0) {
              movedDinos[idx].lat = targetDino.lat;
              movedDinos[idx].lng = targetDino.lng;
              movedDinos[idx].currentSpeed = targetDino.currentSpeed || 0;
            } else {
              movedDinos.push({
                id: targetDino.id,
                lat: targetDino.lat,
                lng: targetDino.lng,
                heading: targetDino.heading,
                state: targetDino.state,
                currentSpeed: targetDino.currentSpeed || 0,
              });
            }
          };
          syncMoved(dinoA);
          syncMoved(dinoB);
        }
      }
    }
  });

  if (respawnedNodes.length > 0 || removedDinos.length > 0) {
    saveWorldCellsDebounced();
  }

  return { respawnedNodes, movedDinos, updatedDinos, removedDinos };
}

