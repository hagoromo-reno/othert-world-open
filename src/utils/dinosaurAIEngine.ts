import { ALL_DINO_SPECIES_LIST, ARK_ISLAND_DINOSAURS } from '../data/arkDinosaurDatabase';
import { BiomeType } from '../types/game';
import { DinoAIState, DinoHerd, DinoSpeciesConfig, LiveDinosaur } from '../types/dinosaur';
import { ConstructionBlock } from '../types/game';
import { MapFeatureSet } from '../types/map3d';
import {
  isInsideClosedConstruction,
  isPathBlockedByConstruction,
  isPositionBlockedByConstruction,
} from './constructionSystem';
import { getBiomeAtLocation, getDistanceMeters } from './gameMath';

// Approximate meters per degree latitude/longitude
const METERS_PER_DEG_LAT = 111320;
export const WILD_DINO_MIN_POPULATION = 7;
export const WILD_DINO_MAX_POPULATION = 9;
export const WILD_DINO_MAX_LEVEL = 120;
export const WILD_DINO_LEVEL_INTERVAL_MS = 2 * 60 * 1000;
export const WILD_DINO_MAX_LEVEL_DWELL_MS = 10 * 60 * 1000;

export function advanceDinosaurLifecycle(
  dinos: LiveDinosaur[],
  serverNow: number = Date.now()
): { dinos: LiveDinosaur[]; recycledCount: number; leveledCount: number } {
  let recycledCount = 0;
  let leveledCount = 0;
  const evolved = dinos.flatMap((dino): LiveDinosaur[] => {
    if (dino.isTamed || dino.isDead || dino.isUnconscious) return [dino];
    const serverBornAt = dino.serverBornAt || serverNow;
    const birthLevel = dino.birthLevel || dino.level;
    const earnedLevels = Math.max(0, Math.floor((serverNow - serverBornAt) / WILD_DINO_LEVEL_INTERVAL_MS));
    const level = Math.min(WILD_DINO_MAX_LEVEL, birthLevel + earnedLevels);
    const maxLevelReachedAt = level >= WILD_DINO_MAX_LEVEL
      ? dino.maxLevelReachedAt || serverBornAt + (WILD_DINO_MAX_LEVEL - birthLevel) * WILD_DINO_LEVEL_INTERVAL_MS
      : undefined;
    const recycleAt = maxLevelReachedAt
      ? dino.recycleAt || maxLevelReachedAt + WILD_DINO_MAX_LEVEL_DWELL_MS
      : undefined;
    if (recycleAt && serverNow >= recycleAt) {
      recycledCount += 1;
      return [];
    }

    if (level > dino.level) leveledCount += 1;
    const config = ARK_ISLAND_DINOSAURS[dino.speciesId] || ARK_ISLAND_DINOSAURS.parasaur;
    const levelMultiplier = 1 + (level - 1) * 0.04;
    const maxHp = Math.round(config.baseHp * levelMultiplier);
    const hpRatio = dino.maxHp > 0 ? dino.hp / dino.maxHp : 1;
    const lifeStage = level >= WILD_DINO_MAX_LEVEL
      ? 'elder'
      : level >= 90
      ? 'veteran'
      : level >= 60
      ? 'mature'
      : 'adult';
    return [{
      ...dino,
      level,
      hp: Math.max(1, Math.round(maxHp * hpRatio)),
      maxHp,
      maxTorpor: config.torporThreshold * levelMultiplier,
      birthLevel,
      serverBornAt,
      lastLevelUpAt: level > dino.level ? serverNow : dino.lastLevelUpAt,
      maxLevelReachedAt,
      recycleAt,
      lifeStage,
    }];
  });
  return { dinos: evolved, recycledCount, leveledCount };
}

function limitWildPopulation(dinos: LiveDinosaur[], maximum: number): LiveDinosaur[] {
  const protectedDinos = dinos.filter(
    (dino) =>
      dino.isTamed ||
      dino.isUnconscious ||
      (dino.tameProgress && dino.tameProgress > 0) ||
      (dino.tamingInventory && dino.tamingInventory.length > 0)
  );
  const wild = dinos
    .filter(
      (dino) =>
        !dino.isTamed &&
        !dino.isUnconscious &&
        !(dino.tameProgress && dino.tameProgress > 0) &&
        !(dino.tamingInventory && dino.tamingInventory.length > 0)
    )
    .sort((a, b) => Number(a.isDead) - Number(b.isDead) || b.level - a.level || a.spawnTime - b.spawnTime)
    .slice(0, maximum);
  return [...protectedDinos, ...wild];
}

function getMetersPerDegLng(lat: number): number {
  return 111320 * Math.cos((lat * Math.PI) / 180 || 1);
}

// Convert delta meters to delta lat/lng
export function metersToGeoDelta(dxMeters: number, dyMeters: number, lat: number) {
  const dLat = dyMeters / METERS_PER_DEG_LAT;
  const dLng = dxMeters / getMetersPerDegLng(lat);
  return { dLat, dLng };
}


// Physical locomotion & mass characteristics per archetype & species
export interface DinoKinematics {
  massKg: number;
  walkSpeed: number;     // m/s
  sprintSpeed: number;   // m/s
  turnRate: number;      // rad/s (angular velocity)
  groundOffset: number;  // meters above terrain surface
  legScale: number;
}

export function getDinoKinematics(species: DinoSpeciesConfig): DinoKinematics {
  switch (species.archetype) {
    case 'sauropod': // Brontosaurus, Diplodocus
      return {
        massKg: 35000,
        walkSpeed: 2.2,
        sprintSpeed: 5.2,
        turnRate: 2.0,
        groundOffset: 0.16,
        legScale: 3.2,
      };
    case 'theropod_large':
      if (species.id === 't_rex' || species.id === 'giga') {
        return {
          massKg: 8500,
          walkSpeed: 3.4,
          sprintSpeed: 9.6,
          turnRate: 2.8,
          groundOffset: 0.12,
          legScale: 1.5,
        };
      }
      if (species.id === 'spino') {
        return {
          massKg: 9500,
          walkSpeed: 3.2,
          sprintSpeed: 9.2,
          turnRate: 2.6,
          groundOffset: 0.12,
          legScale: 1.5,
        };
      }
      // Carnotaurus, Allosaurus, Baryonyx
      return {
        massKg: 2400,
        walkSpeed: 3.6,
        sprintSpeed: 10.4,
        turnRate: 3.4,
        groundOffset: 0.10,
        legScale: 1.3,
      };
    case 'ceratopsian': // Triceratops, Pachy
      return {
        massKg: 5000,
        walkSpeed: 2.4,
        sprintSpeed: 6.8,
        turnRate: 2.8,
        groundOffset: 0.12,
        legScale: 1.1,
      };
    case 'thyreophoran': // Stegosaurus, Ankylosaurus, Doedicurus
      return {
        massKg: 5000,
        walkSpeed: 2.2,
        sprintSpeed: 6.0,
        turnRate: 2.6,
        groundOffset: 0.12,
        legScale: 1.1,
      };
    case 'hadrosaur': // Parasaurolophus, Iguanodon
      return {
        massKg: 2800,
        walkSpeed: 2.8,
        sprintSpeed: 8.2,
        turnRate: 3.6,
        groundOffset: 0.10,
        legScale: 1.1,
      };
    case 'theropod_small': // Raptor, Dilophosaurus, Compy
      return {
        massKg: 80,
        walkSpeed: 3.8,
        sprintSpeed: 12.0,
        turnRate: 5.2,
        groundOffset: 0.08,
        legScale: 0.8,
      };
    case 'avian_small': // Dodo
      return {
        massKg: 18,
        walkSpeed: 1.5,
        sprintSpeed: 4.2,
        turnRate: 5.0,
        groundOffset: 0.06,
        legScale: 0.45,
      };
    case 'croc_reptile': // Sarcosuchus, Carbonemys
      return {
        massKg: 3000,
        walkSpeed: 1.8,
        sprintSpeed: 5.5,
        turnRate: 2.4,
        groundOffset: 0.08,
        legScale: 0.45,
      };
    case 'pterosaur': // Pteranodon, Quetzal
      return {
        massKg: 50,
        walkSpeed: 5.5,
        sprintSpeed: 8.5,
        turnRate: 1.4,
        groundOffset: 0.10,
        legScale: 1.0,
      };
    default:
      return {
        massKg: 1000,
        walkSpeed: 2.5,
        sprintSpeed: 6.5,
        turnRate: 2.8,
        groundOffset: 0.10,
        legScale: 1.0,
      };
  }
}

// Generate a sparse, higher-quality wild population (7-9 living creatures).
export function generateWildDinosaurs(
  centerLat: number,
  centerLng: number,
  radiusMeters: number = 480,
  existingDinos: LiveDinosaur[] = [],
  features?: any
): { dinos: LiveDinosaur[]; herds: DinoHerd[] } {
  const resultDinos: LiveDinosaur[] = [...existingDinos];
  const herds: DinoHerd[] = [];

  // Filter out dinos that wandered beyond sector radius (> 700m)
  const currentFiltered = limitWildPopulation(resultDinos.filter((d) => {
    return getDistanceMeters(centerLat, centerLng, d.lat, d.lng) <= 700;
  }), WILD_DINO_MAX_POPULATION);
  resultDinos.length = 0;
  resultDinos.push(...currentFiltered);

  if (resultDinos.filter((dino) => !dino.isTamed && !dino.isDead).length >= WILD_DINO_MAX_POPULATION) {
    // Preserve any existing herd structures
    const existingHerdsMap = new Map<string, DinoHerd>();
    resultDinos.forEach((d) => {
      if (d.herdId) {
        if (!existingHerdsMap.has(d.herdId)) {
          existingHerdsMap.set(d.herdId, {
            id: d.herdId,
            speciesId: d.speciesId,
            leaderId: d.isHerdLeader ? d.id : '',
            memberIds: [d.id],
            targetLat: d.targetLat,
            targetLng: d.targetLng,
            state: 'grazing',
            formationType: 'cluster',
            lastTargetChange: Date.now(),
          });
        } else {
          const h = existingHerdsMap.get(d.herdId)!;
          h.memberIds.push(d.id);
          if (d.isHerdLeader) h.leaderId = d.id;
        }
      }
    });
    return { dinos: resultDinos, herds: Array.from(existingHerdsMap.values()) };
  }

  // Extract OSM feature polygons for natural habitat placement
  const forestPockets: { lat: number; lng: number }[] = [];
  const waterPockets: { lat: number; lng: number }[] = [];
  const valleyPockets: { lat: number; lng: number }[] = [];
  const highlandPockets: { lat: number; lng: number }[] = [];
  const desertPockets: { lat: number; lng: number }[] = [];

  if (features && features.terrains) {
    features.terrains.forEach((t: any) => {
      if (t.points && t.points.length > 0) {
        const cat = t.category || '';
        if (['forest', 'park', 'grass', 'wood'].includes(cat)) {
          forestPockets.push(t.points[0]);
        } else if (['water', 'river', 'lake'].includes(cat)) {
          waterPockets.push(t.points[0]);
        }
      }
    });
  }
  features?.geographicZones?.forEach((zone: any) => {
    const point = { lat: zone.lat, lng: zone.lng };
    if (zone.type === 'dense_forest') forestPockets.push(point);
    else if (zone.type === 'valley') valleyPockets.push(point);
    else if (zone.type === 'highland') highlandPockets.push(point);
    else if (zone.type === 'desert') desertPockets.push(point);
  });

  const baseBiome = getBiomeAtLocation(centerLat, centerLng);
  const apexSpecies = baseBiome === 'coastal_shallows' || baseBiome === 'swamp_marsh'
    ? ARK_ISLAND_DINOSAURS.spino
    : ARK_ISLAND_DINOSAURS.t_rex;

  // Defined species distribution with small family pairs and solitary creatures
  const spawnDistribution: Array<{
    species: DinoSpeciesConfig;
    count: number;
    social: 'herd' | 'pack' | 'solo';
    sectorQuadrant?: number; // 0, 1, 2, 3 to separate apex predators
  }> = [
    // A few meaningful herbivores instead of many low-level fillers
    { species: ARK_ISLAND_DINOSAURS.trike, count: 2, social: 'herd' },
    { species: ARK_ISLAND_DINOSAURS.stego, count: 1, social: 'solo' },
    { species: ARK_ISLAND_DINOSAURS.bronto, count: 1, social: 'solo' },

    // One compact hunting pack and one mid-sized territorial carnivore
    { species: ARK_ISLAND_DINOSAURS.raptor, count: 2, social: 'pack' },
    { species: ARK_ISLAND_DINOSAURS.carno, count: 1, social: 'solo', sectorQuadrant: 1 },

    // A single apex adapted to the dominant regional biome
    { species: apexSpecies, count: 1, social: 'solo', sectorQuadrant: 2 },

    { species: ARK_ISLAND_DINOSAURS.pteranodon, count: 1, social: 'solo' },
  ];

  let spawnIdx = resultDinos.length + 1;
  const createLiveDino = (
    species: DinoSpeciesConfig,
    lat: number,
    lng: number,
    herdId?: string,
    isLeader?: boolean
  ): LiveDinosaur => {
    const kinematics = getDinoKinematics(species);
    const eliteRoll = Math.random();
    const level = eliteRoll > 0.88
      ? Math.floor(Math.random() * 21) + 75
      : Math.floor(Math.random() * 46) + 25;
    const levelMult = 1 + (level - 1) * 0.04;
    const hp = Math.round(species.baseHp * levelMult);
    const id = `wild_${species.id}_${Date.now()}_${spawnIdx++}`;

    const isFlyer = species.archetype === 'pterosaur';
    const altitude = isFlyer ? (species.id === 'quetzal' ? 22 : 14) : 0;

    return {
      id,
      speciesId: species.id,
      name: species.name,
      level,
      gender: Math.random() > 0.5 ? 'female' : 'male',
      scale: 1 + (Math.random() * 2 - 1) * species.scaleVariation,
      lat,
      lng,
      targetLat: lat + (Math.random() * 2 - 1) * 0.0006,
      targetLng: lng + (Math.random() * 2 - 1) * 0.0006,
      altitude,
      heading: Math.random() * Math.PI * 2,
      currentSpeed: kinematics.walkSpeed,
      hp,
      maxHp: hp,
      stamina: 200,
      maxStamina: 200,
      torpor: 0,
      maxTorpor: species.torporThreshold * levelMult,
      isUnconscious: false,
      state: isFlyer ? 'flying' : species.diet === 'herbivore' ? 'grazing' : 'patrolling',
      stateTimer: 0,
      herdId,
      isHerdLeader: isLeader,
      lastRoarTime: 0,
      lastAttackTime: 0,
      spawnTime: Date.now(),
      birthLevel: level,
      serverBornAt: Date.now(),
      lastLevelUpAt: Date.now(),
      lifeStage: level >= 90 ? 'veteran' : level >= 60 ? 'mature' : 'adult',
      isTamed: false,
      tameProgress: 0,
      primaryColor: species.primaryColor,
      secondaryColor: species.secondaryColor,
      accentColor: species.accentColor,
      currentBiome: baseBiome,
    };
  };

  // Populate categorized groups
  spawnDistribution.forEach(({ species, count, social, sectorQuadrant }) => {
    const existingCount = resultDinos.filter((d) => d.speciesId === species.id).length;
    if (existingCount >= count) return;

    const toSpawn = count - existingCount;

    // Anchor point calculation with sector separation
    let anchorLat = centerLat;
    let anchorLng = centerLng;

    if (species.habitats.includes('mountain') && highlandPockets.length > 0) {
      const p = highlandPockets[Math.floor(Math.random() * highlandPockets.length)];
      anchorLat = p.lat;
      anchorLng = p.lng;
    } else if (species.habitats.includes('waterway') && waterPockets.length > 0) {
      const p = waterPockets[Math.floor(Math.random() * waterPockets.length)];
      anchorLat = p.lat;
      anchorLng = p.lng;
    } else if (species.habitats.includes('forest') && forestPockets.length > 0) {
      const p = forestPockets[Math.floor(Math.random() * forestPockets.length)];
      anchorLat = p.lat;
      anchorLng = p.lng;
    } else if (species.habitats.includes('grassland') && valleyPockets.length > 0) {
      const p = valleyPockets[Math.floor(Math.random() * valleyPockets.length)];
      anchorLat = p.lat;
      anchorLng = p.lng;
    } else if (
      desertPockets.length > 0 &&
      (species.habitats.includes('desert') || species.habitats.includes('beach'))
    ) {
      const p = desertPockets[Math.floor(Math.random() * desertPockets.length)];
      anchorLat = p.lat;
      anchorLng = p.lng;
    } else if (sectorQuadrant !== undefined) {
      // Place in specific quadrant ~90-180m away from player
      const baseAngle = sectorQuadrant * (Math.PI / 2) + Math.PI / 4;
      const dist = 90 + Math.random() * 80;
      const delta = metersToGeoDelta(Math.cos(baseAngle) * dist, Math.sin(baseAngle) * dist, centerLat);
      anchorLat = centerLat + delta.dLat;
      anchorLng = centerLng + delta.dLng;
    } else {
      const angle = Math.random() * Math.PI * 2;
      const dist = 25 + Math.random() * (radiusMeters - 60);
      const delta = metersToGeoDelta(Math.cos(angle) * dist, Math.sin(angle) * dist, centerLat);
      anchorLat = centerLat + delta.dLat;
      anchorLng = centerLng + delta.dLng;
    }

    if (social === 'herd' || social === 'pack') {
      const herdId = `herd_${species.id}_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
      const leader = createLiveDino(species, anchorLat, anchorLng, herdId, true);
      resultDinos.push(leader);

      const memberIds = [leader.id];

      // Spawn 1 follower nearby (5-12m from leader)
      for (let i = 1; i < toSpawn; i++) {
        const offsetAngle = Math.random() * Math.PI * 2;
        const offsetDist = 5 + Math.random() * 8;
        const delta = metersToGeoDelta(
          Math.cos(offsetAngle) * offsetDist,
          Math.sin(offsetAngle) * offsetDist,
          anchorLat
        );
        const follower = createLiveDino(species, anchorLat + delta.dLat, anchorLng + delta.dLng, herdId, false);
        resultDinos.push(follower);
        memberIds.push(follower.id);
      }

      herds.push({
        id: herdId,
        speciesId: species.id,
        leaderId: leader.id,
        memberIds,
        targetLat: anchorLat + (Math.random() * 2 - 1) * 0.0008,
        targetLng: anchorLng + (Math.random() * 2 - 1) * 0.0008,
        state: species.diet === 'herbivore' ? 'grazing' : 'hunting',
        formationType: 'cluster',
        lastTargetChange: Date.now(),
      });
    } else {
      // Solitary creature
      for (let i = 0; i < toSpawn; i++) {
        const angle = Math.random() * Math.PI * 2;
        const hasGeographicAnchor = anchorLat !== centerLat || anchorLng !== centerLng;
        const dist = hasGeographicAnchor
          ? 8 + Math.random() * 24
          : 30 + Math.random() * (radiusMeters - 50);
        const delta = metersToGeoDelta(Math.cos(angle) * dist, Math.sin(angle) * dist, anchorLat);
        const dino = createLiveDino(species, anchorLat + delta.dLat, anchorLng + delta.dLng);
        resultDinos.push(dino);
      }
    }
  });

  return { dinos: limitWildPopulation(resultDinos, WILD_DINO_MAX_POPULATION), herds };
}

// =========================================================================
// REAL-TIME SIMULATION STEP (Predator-Prey, Dino-on-Dino Combat, Stealth & Flocking)
// =========================================================================
export function stepDinosaurSimulation(
  deltaSec: number,
  dinos: LiveDinosaur[] = [],
  herds: DinoHerd[] = [],
  playerLat: number,
  playerLng: number,
  playerHp: number,
  isPlayerInvisible: boolean = false,
  stealthMultiplier: number = 1.0,
  features?: MapFeatureSet | null,
  constructionBlocks: ConstructionBlock[] = []
): { updatedDinos: LiveDinosaur[]; playerAttackedDamage: number; combatMessages: string[] } {
  let playerAttackedDamage = 0;
  const combatMessages: string[] = [];

  const safeInputDinos = Array.isArray(dinos) ? dinos : [];
  const playerIsSheltered = isInsideClosedConstruction(playerLat, playerLng, constructionBlocks);

  // Create mutable working copy for inter-dinosaur combat calculations
  const workingDinos: LiveDinosaur[] = safeInputDinos.map((d) => ({ ...d }));
  const dinosMap = new Map<string, LiveDinosaur>();
  workingDinos.forEach((d) => dinosMap.set(d.id, d));

  const updatedDinos: LiveDinosaur[] = workingDinos.map((dino): LiveDinosaur => {
      // If dead, despawn after 45 seconds
      if (dino.isDead) {
        const deadAt = dino.deadAt || Date.now();
        return {
          ...dino,
          hp: 0,
          isDead: true,
          deadAt,
          state: 'dead' as DinoAIState,
          currentSpeed: 0,
        };
      }

      // 0.1 Handle Unconscious / Sleeping State (Torpor >= 75%)
      const isKnockedOut =
        dino.isUnconscious ||
        dino.state === 'sleeping' ||
        dino.torpor >= (dino.maxTorpor || 100) * 0.75;

      if (isKnockedOut) {
        // Torpor decays over time (e.g. 1.2 torpor/s base)
        const torporDrain = (dino.torporDrainRate || 1.2) * deltaSec;
        const newTorpor = Math.max(0, dino.torpor - torporDrain);
        const wakingUp = newTorpor <= 15;

        // Hunger increases over time (dino gets hungry)
        const maxHunger = dino.maxHunger || 1000;
        let currentHunger = Math.min(maxHunger, (dino.hunger || 0) + deltaSec * 3.5);
        let tameProgress = dino.tameProgress || 0;
        let tamingInv = dino.tamingInventory ? [...dino.tamingInventory] : [];
        let isTamed = dino.isTamed || false;

        // When dino has sufficient hunger (e.g. >= 80), it consumes 1 food item from taming inventory if available!
        if (currentHunger >= 80 && tamingInv.length > 0) {
          const foodIdx = tamingInv.findIndex((f) => f.quantity > 0);
          if (foodIdx >= 0) {
            const food = tamingInv[foodIdx];
            currentHunger = Math.max(0, currentHunger - 80);
            
            // Taming progress per food item
            let progressGain = 12;
            if (food.itemId === 'raw_prime_meat') progressGain = 28;
            else if (food.itemId === 'mejoberry') progressGain = 16;
            else if (food.itemId === 'raw_meat' || food.itemId === 'raw_trout') progressGain = 12;
            else if (food.itemId === 'narcoberry') {
              progressGain = 2;
            }

            tameProgress = Math.min(100, tameProgress + progressGain);
            if (tameProgress >= 100) {
              isTamed = true;
            }

            // Deduct food item
            if (food.quantity <= 1) {
              tamingInv.splice(foodIdx, 1);
            } else {
              tamingInv[foodIdx] = { ...food, quantity: food.quantity - 1 };
            }
          }
        }

        return {
          ...dino,
          torpor: newTorpor,
          hunger: currentHunger,
          maxHunger,
          tameProgress,
          tamingInventory: tamingInv,
          isTamed,
          isUnconscious: !wakingUp && !isTamed,
          state: isTamed
            ? ('tamed_following' as DinoAIState)
            : wakingUp
            ? ('grazing' as DinoAIState)
            : ('sleeping' as DinoAIState),
          currentSpeed: 0,
        };
      }

      const config = ARK_ISLAND_DINOSAURS[dino.speciesId] || ARK_ISLAND_DINOSAURS.parasaur;
      const kinematics = getDinoKinematics(config);
      const distToPlayer = getDistanceMeters(dino.lat, dino.lng, playerLat, playerLng);

      let nextState = dino.state;
      let targetLat = dino.targetLat;
      let targetLng = dino.targetLng;
      let speed = kinematics.walkSpeed;
      let heading = dino.heading;
      let targetEntityId = dino.targetEntityId;

      // Effective aggro on player adjusted by invisibility and stealth skill
      const canDetectPlayer = !isPlayerInvisible && !playerIsSheltered && playerHp > 0;
      const canPhysicallyReachPlayer = canDetectPlayer && !isPathBlockedByConstruction(
        dino.lat,
        dino.lng,
        playerLat,
        playerLng,
        constructionBlocks
      );
      const effectiveAggroRadius = config.aggroRadius * (isPlayerInvisible ? 0 : Math.max(0.05, stealthMultiplier));

      // -------------------------------------------------------------
      // 1. HERBIVORE AI: Grazing, Social Flocking, Predator Detection
      // -------------------------------------------------------------
      if (config.diet === 'herbivore') {
        // Scan for active hunting predators within 35 meters
        const threateningPredator = workingDinos.find((other) => {
          if (other.id === dino.id || other.isUnconscious || other.isDead) return false;
          const otherCfg = ARK_ISLAND_DINOSAURS[other.speciesId];
          if (!otherCfg || otherCfg.diet === 'herbivore') return false;
          const dist = getDistanceMeters(dino.lat, dino.lng, other.lat, other.lng);
          return dist < 32;
        });

        if (threateningPredator || (config.temperament === 'skittish' && canDetectPlayer && distToPlayer < 16)) {
          // PANIC SPRINT AWAY!
          nextState = 'fleeing';
          speed = kinematics.sprintSpeed;
          const threatLat = threateningPredator ? threateningPredator.lat : playerLat;
          const threatLng = threateningPredator ? threateningPredator.lng : playerLng;
          const awayHeading = Math.atan2(dino.lat - threatLat, dino.lng - threatLng);
          heading = awayHeading;

          const delta = metersToGeoDelta(Math.cos(heading) * 45, Math.sin(heading) * 45, dino.lat);
          targetLat = dino.lat + delta.dLat;
          targetLng = dino.lng + delta.dLng;
        } else if (config.temperament === 'defensive' && canDetectPlayer && distToPlayer < effectiveAggroRadius) {
          // Defensive territorial charge against player
          nextState = 'attacking';
          speed = kinematics.sprintSpeed * 0.85;
          targetLat = playerLat;
          targetLng = playerLng;
          heading = Math.atan2(playerLat - dino.lat, playerLng - dino.lng);

          if (canPhysicallyReachPlayer && distToPlayer < 4.0 && Date.now() - dino.lastAttackTime > 2500) {
            const dmg = Math.round(config.baseAttack * (0.8 + Math.random() * 0.4));
            playerAttackedDamage += dmg;
            combatMessages.push(`⚠️ ${config.name} defendeu seu território e desferiu ${dmg} de dano!`);
            dino.lastAttackTime = Date.now();
          }
        } else {
          // Peaceful Grazing / Following Herd Leader
          if (dino.herdId && !dino.isHerdLeader) {
            const leader = workingDinos.find((d) => d.herdId === dino.herdId && d.isHerdLeader && !d.isDead);
            if (leader) {
              const distToLeader = getDistanceMeters(dino.lat, dino.lng, leader.lat, leader.lng);
              if (distToLeader > 14) {
                speed = kinematics.sprintSpeed * 0.7;
                targetLat = leader.lat;
                targetLng = leader.lng;
                heading = Math.atan2(leader.lat - dino.lat, leader.lng - dino.lng);
                nextState = 'migrating';
              } else if (distToLeader < 4.0) {
                // Flocking separation: maintain personal space
                speed = kinematics.walkSpeed * 0.4;
                heading = Math.atan2(dino.lat - leader.lat, dino.lng - leader.lng);
                nextState = 'grazing';
              } else {
                speed = kinematics.walkSpeed * 0.6;
                heading = leader.heading;
                nextState = 'grazing';
              }
            }
          } else {
            // Solitary or Herd Leader wandering
            const distToTarget = getDistanceMeters(dino.lat, dino.lng, targetLat, targetLng);
            if (distToTarget < 5 || Math.random() < 0.015) {
              const wanderDist = 20 + Math.random() * 35;
              const wanderAngle = Math.random() * Math.PI * 2;
              const delta = metersToGeoDelta(Math.cos(wanderAngle) * wanderDist, Math.sin(wanderAngle) * wanderDist, dino.lat);
              targetLat = dino.lat + delta.dLat;
              targetLng = dino.lng + delta.dLng;
              heading = wanderAngle;
              nextState = Math.random() > 0.35 ? 'grazing' : 'migrating';
              speed = kinematics.walkSpeed * (0.7 + Math.random() * 0.3);
            }
          }
        }
      }

      // -------------------------------------------------------------
      // 2. CARNIVORE AI: Stalking Herds, Chasing Prey, Aggro on Player & Dino Combat
      // -------------------------------------------------------------
      else {
        let targetPrey: { lat: number; lng: number; isPlayer: boolean; name: string; id: string; targetRef?: LiveDinosaur } | null = null;

        // Aggro on player if in sensory radius and player is detectable
        if (canDetectPlayer && distToPlayer <= effectiveAggroRadius) {
          targetPrey = { lat: playerLat, lng: playerLng, isPlayer: true, name: 'Jogador', id: 'player' };
        } else {
          // Hunt closest live herbivore (or rival dinosaur) within 50m
          let minPreyDist = Infinity;
          workingDinos.forEach((other) => {
            if (other.id === dino.id || other.isUnconscious || other.isDead || other.hp <= 0) return;
            const otherCfg = ARK_ISLAND_DINOSAURS[other.speciesId];
            if (!otherCfg) return;

            // Target herbivores or smaller/rival carnivores
            const isTargetable =
              otherCfg.diet === 'herbivore' ||
              (otherCfg.diet === 'carnivore' && config.baseAttack > otherCfg.baseAttack * 1.2);

            if (isTargetable) {
              const d = getDistanceMeters(dino.lat, dino.lng, other.lat, other.lng);
              if (d < 50 && d < minPreyDist) {
                minPreyDist = d;
                targetPrey = {
                  lat: other.lat,
                  lng: other.lng,
                  isPlayer: false,
                  name: otherCfg.name,
                  id: other.id,
                  targetRef: other,
                };
              }
            }
          });
        }

        if (targetPrey) {
          // HUNTING & PURSUIT
          nextState = 'hunting';
          speed = kinematics.sprintSpeed;
          targetLat = targetPrey.lat;
          targetLng = targetPrey.lng;
          heading = Math.atan2(targetPrey.lat - dino.lat, targetPrey.lng - dino.lng);
          targetEntityId = targetPrey.id;

          // Attack Player
          if (targetPrey.isPlayer && canPhysicallyReachPlayer && distToPlayer < 4.5 && Date.now() - dino.lastAttackTime > 2200) {
            const dmg = Math.round(config.baseAttack * (0.85 + Math.random() * 0.3));
            playerAttackedDamage += dmg;
            combatMessages.push(`⚔️ ${config.name} atacou você ferozmente causando ${dmg} de dano!`);
            dino.lastAttackTime = Date.now();
          }

          // Attack Target Dinosaur (Dino vs Dino Combat)
          if (!targetPrey.isPlayer && targetPrey.targetRef) {
            const preyDino = targetPrey.targetRef;
            const distToPrey = getDistanceMeters(dino.lat, dino.lng, preyDino.lat, preyDino.lng);

            if (distToPrey < 4.2 && Date.now() - dino.lastAttackTime > 2000) {
              const preyCfg = ARK_ISLAND_DINOSAURS[preyDino.speciesId] || ARK_ISLAND_DINOSAURS.parasaur;
              const dmg = Math.round(config.baseAttack * (0.85 + Math.random() * 0.35) * (1 + dino.level * 0.02));
              preyDino.hp = Math.max(0, preyDino.hp - dmg);
              dino.lastAttackTime = Date.now();

              // Defensive Herbivore or Rival Counter-Attack!
              if (preyCfg.temperament === 'defensive' || preyCfg.diet === 'carnivore') {
                const counterDmg = Math.round(preyCfg.baseAttack * (0.75 + Math.random() * 0.3) * (1 + preyDino.level * 0.02));
                dino.hp = Math.max(0, dino.hp - counterDmg);
                combatMessages.push(`🛡️ ${preyCfg.name} contra-atacou o ${config.name} desferindo ${counterDmg} de dano!`);
              }

              if (preyDino.hp <= 0) {
                // Prey has died!
                preyDino.hp = 0;
                preyDino.isDead = true;
                preyDino.deadAt = Date.now();
                preyDino.state = 'dead';
                preyDino.currentSpeed = 0;
                nextState = 'grazing'; // Satiated / feeding
                targetEntityId = undefined;
                combatMessages.push(`💀 O predador ${config.name} (Nv.${dino.level}) abateu um ${preyCfg.name} (Nv.${preyDino.level}) no ecossistema!`);
              }
            }
          }
        } else {
          // Territorial Patrol
          targetEntityId = undefined;
          const distToTarget = getDistanceMeters(dino.lat, dino.lng, targetLat, targetLng);
          if (distToTarget < 6 || Math.random() < 0.01) {
            const roamDist = 25 + Math.random() * 45;
            const roamAngle = Math.random() * Math.PI * 2;
            const delta = metersToGeoDelta(Math.cos(roamAngle) * roamDist, Math.sin(roamAngle) * roamDist, dino.lat);
            targetLat = dino.lat + delta.dLat;
            targetLng = dino.lng + delta.dLng;
            heading = roamAngle;
            nextState = 'patrolling';
            speed = kinematics.walkSpeed;
          }
        }
      }

      // -------------------------------------------------------------
      // 3. Flocking & Anti-Collision Repulsion with Other Dinosaurs
      // -------------------------------------------------------------
      workingDinos.forEach((other) => {
        if (other.id === dino.id) return;
        const d = getDistanceMeters(dino.lat, dino.lng, other.lat, other.lng);
        if (d < 3.5 && d > 0.01) {
          // Soft repulsive vector
          const pushHeading = Math.atan2(dino.lat - other.lat, dino.lng - other.lng);
          const pushDelta = metersToGeoDelta(Math.cos(pushHeading) * 1.5, Math.sin(pushHeading) * 1.5, dino.lat);
          targetLat += pushDelta.dLat;
          targetLng += pushDelta.dLng;
        }
      });

      // Step Lat/Lng along heading
      const moveDist = speed * deltaSec;
      const moveDelta = metersToGeoDelta(Math.cos(heading) * moveDist, Math.sin(heading) * moveDist, dino.lat);
      const proposedLat = dino.lat + moveDelta.dLat;
      const proposedLng = dino.lng + moveDelta.dLng;
      const constructionCollision = isPositionBlockedByConstruction(
        proposedLat,
        proposedLng,
        constructionBlocks,
        Math.max(0.65, (dino.scale || 1) * 0.8)
      );

      return {
        ...dino,
        lat: constructionCollision ? dino.lat : proposedLat,
        lng: constructionCollision ? dino.lng : proposedLng,
        targetLat: constructionCollision ? dino.lat : targetLat,
        targetLng: constructionCollision ? dino.lng : targetLng,
        targetEntityId,
        heading: constructionCollision ? heading + Math.PI * (0.6 + Math.random() * 0.8) : heading,
        currentSpeed: constructionCollision ? 0 : speed,
        state: constructionCollision ? ('patrolling' as DinoAIState) : nextState,
        stateTimer: dino.stateTimer + deltaSec,
      };
    });

  return { updatedDinos, playerAttackedDamage, combatMessages };
}

// Controlled Respawn: Replenish live dinosaurs if population drops below min threshold
export function replenishWildDinosaurs(
  currentDinos: LiveDinosaur[] = [],
  currentHerds: DinoHerd[] = [],
  centerLat: number,
  centerLng: number,
  minLivingCount: number = WILD_DINO_MIN_POPULATION,
  maxLivingCount: number = WILD_DINO_MAX_POPULATION,
  serverNow: number = Date.now(),
  features?: MapFeatureSet | null
): { dinos: LiveDinosaur[]; herds: DinoHerd[] } {
  const safeDinos = advanceDinosaurLifecycle(
    Array.isArray(currentDinos) ? currentDinos : [],
    serverNow
  ).dinos;
  const safeHerds = Array.isArray(currentHerds) ? currentHerds : [];

  const livingDinos = safeDinos.filter((d) => !d.isDead && d.hp > 0 && !d.isTamed);
  if (livingDinos.length > maxLivingCount) {
    return { dinos: limitWildPopulation(safeDinos, maxLivingCount), herds: safeHerds };
  }
  if (livingDinos.length >= minLivingCount) {
    return { dinos: safeDinos, herds: safeHerds };
  }

  // Generate new wild dinos to reach target population
  const fresh = generateWildDinosaurs(centerLat, centerLng, 450, safeDinos, features || undefined);
  return fresh;
}

