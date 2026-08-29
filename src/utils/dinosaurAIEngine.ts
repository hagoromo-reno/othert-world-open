import { ALL_DINO_SPECIES_LIST, ARK_ISLAND_DINOSAURS } from '../data/arkDinosaurDatabase';
import { BiomeType } from '../types/game';
import { DinoAIState, DinoHerd, DinoSpeciesConfig, LiveDinosaur } from '../types/dinosaur';
import { getBiomeAtLocation, getDistanceMeters } from './gameMath';

// Approximate meters per degree latitude/longitude
const METERS_PER_DEG_LAT = 111320;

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
    case 'sauropod': // Brontosaurus
      return {
        massKg: 35000,
        walkSpeed: 1.0,
        sprintSpeed: 2.4,
        turnRate: 0.65,
        groundOffset: 0.16,
        legScale: 3.2,
      };
    case 'theropod_large':
      if (species.id === 't_rex' || species.id === 'giga') {
        return {
          massKg: 8500,
          walkSpeed: 1.8,
          sprintSpeed: 5.2,
          turnRate: 1.1,
          groundOffset: 0.12,
          legScale: 1.5,
        };
      }
      if (species.id === 'spino') {
        return {
          massKg: 9500,
          walkSpeed: 1.7,
          sprintSpeed: 5.4,
          turnRate: 1.0,
          groundOffset: 0.12,
          legScale: 1.5,
        };
      }
      // Carnotaurus, Allosaurus
      return {
        massKg: 2400,
        walkSpeed: 2.2,
        sprintSpeed: 6.2,
        turnRate: 1.7,
        groundOffset: 0.10,
        legScale: 1.3,
      };
    case 'ceratopsian': // Triceratops
    case 'thyreophoran': // Stegosaurus, Ankylosaurus
      return {
        massKg: 5000,
        walkSpeed: 1.3,
        sprintSpeed: 3.6,
        turnRate: 1.2,
        groundOffset: 0.12,
        legScale: 1.1,
      };
    case 'hadrosaur': // Parasaurolophus, Iguanodon
      return {
        massKg: 2800,
        walkSpeed: 1.8,
        sprintSpeed: 5.0,
        turnRate: 1.9,
        groundOffset: 0.10,
        legScale: 1.1,
      };
    case 'theropod_small': // Raptor, Dilophosaurus
      return {
        massKg: 80,
        walkSpeed: 2.6,
        sprintSpeed: 7.5,
        turnRate: 3.6,
        groundOffset: 0.08,
        legScale: 0.8,
      };
    case 'avian_small': // Dodo
      return {
        massKg: 18,
        walkSpeed: 1.1,
        sprintSpeed: 2.8,
        turnRate: 4.2,
        groundOffset: 0.06,
        legScale: 0.45,
      };
    case 'croc_reptile': // Sarcosuchus, Carbonemys
      return {
        massKg: 3000,
        walkSpeed: 0.9,
        sprintSpeed: 3.0,
        turnRate: 0.9,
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
        walkSpeed: 1.5,
        sprintSpeed: 4.5,
        turnRate: 1.8,
        groundOffset: 0.10,
        legScale: 1.0,
      };
  }
}

// Generate a balanced, non-overcrowded wild dinosaur population (14-18 total creatures)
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
  const currentFiltered = resultDinos.filter((d) => {
    return getDistanceMeters(centerLat, centerLng, d.lat, d.lng) <= 700;
  });
  resultDinos.length = 0;
  resultDinos.push(...currentFiltered);

  // Ideal target population: between 14 and 18 dinos
  if (resultDinos.length >= 16) {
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

  const baseBiome = getBiomeAtLocation(centerLat, centerLng);

  // Defined species distribution with small family pairs and solitary creatures
  const spawnDistribution: Array<{
    species: DinoSpeciesConfig;
    count: number;
    social: 'herd' | 'pack' | 'solo';
    sectorQuadrant?: number; // 0, 1, 2, 3 to separate apex predators
  }> = [
    // Herbivore Herds / Pairs
    { species: ARK_ISLAND_DINOSAURS.parasaur, count: 2, social: 'herd' },
    { species: ARK_ISLAND_DINOSAURS.trike, count: 2, social: 'herd' },
    { species: ARK_ISLAND_DINOSAURS.dodo, count: 2, social: 'herd' },
    { species: ARK_ISLAND_DINOSAURS.stego, count: 1, social: 'solo' },
    { species: ARK_ISLAND_DINOSAURS.bronto, count: 1, social: 'solo' },
    { species: ARK_ISLAND_DINOSAURS.ankylosaurus, count: 1, social: 'solo' },

    // Pack Hunters & Mid Carnivores
    { species: ARK_ISLAND_DINOSAURS.raptor, count: 2, social: 'pack' },
    { species: ARK_ISLAND_DINOSAURS.dilophosaurus, count: 1, social: 'solo' },
    { species: ARK_ISLAND_DINOSAURS.carno, count: 1, social: 'solo', sectorQuadrant: 1 },

    // Apex Solitary (Spread in opposite quadrants)
    { species: ARK_ISLAND_DINOSAURS.t_rex, count: 1, social: 'solo', sectorQuadrant: 2 },
    { species: ARK_ISLAND_DINOSAURS.spino, count: 1, social: 'solo', sectorQuadrant: 3 },

    // Pterosaurs
    { species: ARK_ISLAND_DINOSAURS.pteranodon, count: 2, social: 'solo' },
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
    const level = Math.floor(Math.random() * 40) + 5;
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

    if (sectorQuadrant !== undefined) {
      // Place in specific quadrant ~90-180m away from player
      const baseAngle = sectorQuadrant * (Math.PI / 2) + Math.PI / 4;
      const dist = 90 + Math.random() * 80;
      const delta = metersToGeoDelta(Math.cos(baseAngle) * dist, Math.sin(baseAngle) * dist, centerLat);
      anchorLat = centerLat + delta.dLat;
      anchorLng = centerLng + delta.dLng;
    } else if (species.habitats.includes('waterway') && waterPockets.length > 0) {
      const p = waterPockets[Math.floor(Math.random() * waterPockets.length)];
      anchorLat = p.lat;
      anchorLng = p.lng;
    } else if (species.habitats.includes('forest') && forestPockets.length > 0) {
      const p = forestPockets[Math.floor(Math.random() * forestPockets.length)];
      anchorLat = p.lat;
      anchorLng = p.lng;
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
        const dist = 30 + Math.random() * (radiusMeters - 50);
        const delta = metersToGeoDelta(Math.cos(angle) * dist, Math.sin(angle) * dist, centerLat);
        const dino = createLiveDino(species, centerLat + delta.dLat, centerLng + delta.dLng);
        resultDinos.push(dino);
      }
    }
  });

  return { dinos: resultDinos, herds };
}

// =========================================================================
// REAL-TIME SIMULATION STEP (Predator-Prey, Herbivore Panic, Combat, Flocking)
// =========================================================================
export function stepDinosaurSimulation(
  deltaSec: number,
  dinos: LiveDinosaur[],
  herds: DinoHerd[],
  playerLat: number,
  playerLng: number,
  playerHp: number,
  features?: any
): { updatedDinos: LiveDinosaur[]; playerAttackedDamage: number; combatMessages: string[] } {
  let playerAttackedDamage = 0;
  const combatMessages: string[] = [];

  const updatedDinos: LiveDinosaur[] = dinos
    .map((dino) => {
      // 0. Handle Carcass / Dead State
      if (dino.isDead || dino.state === 'dead' || dino.hp <= 0) {
        const deadAt = dino.deadAt || Date.now();
        // Decompose and remove after 60 seconds (60,000 ms)
        if (Date.now() - deadAt > 60000) {
          return null;
        }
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
        // Torpor slowly decays over time (1 torpor per 4 seconds) if not fed
        const torporDecay = deltaSec * 0.25;
        const newTorpor = Math.max(0, dino.torpor - torporDecay);
        const wakingUp = newTorpor <= (dino.maxTorpor || 100) * 0.2;

        return {
          ...dino,
          torpor: newTorpor,
          isUnconscious: !wakingUp,
          state: wakingUp ? ('grazing' as DinoAIState) : ('sleeping' as DinoAIState),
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

    // -------------------------------------------------------------
    // 1. HERBIVORE AI: Grazing, Social Flocking, Predator Detection
    // -------------------------------------------------------------
    if (config.diet === 'herbivore') {
      // Scan for hunting predators within 35 meters
      const threateningPredator = dinos.find((other) => {
        if (other.id === dino.id || other.isUnconscious) return false;
        const otherCfg = ARK_ISLAND_DINOSAURS[other.speciesId];
        if (!otherCfg || otherCfg.diet === 'herbivore') return false;
        const dist = getDistanceMeters(dino.lat, dino.lng, other.lat, other.lng);
        return dist < 32;
      });

      if (threateningPredator || (config.temperament === 'skittish' && distToPlayer < 16)) {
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
      } else if (config.temperament === 'defensive' && distToPlayer < 6.5 && playerHp > 0) {
        // Defensive territorial charge
        nextState = 'attacking';
        speed = kinematics.sprintSpeed * 0.85;
        targetLat = playerLat;
        targetLng = playerLng;
        heading = Math.atan2(playerLat - dino.lat, playerLng - dino.lng);

        if (distToPlayer < 4.0 && Date.now() - dino.lastAttackTime > 2500) {
          const dmg = Math.round(config.baseAttack * (0.8 + Math.random() * 0.4));
          playerAttackedDamage += dmg;
          combatMessages.push(`⚠️ ${config.name} defendeu seu território e desferiu ${dmg} de dano!`);
          dino.lastAttackTime = Date.now();
        }
      } else {
        // Peaceful Grazing / Following Herd Leader
        if (dino.herdId && !dino.isHerdLeader) {
          const leader = dinos.find((d) => d.herdId === dino.herdId && d.isHerdLeader);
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
    // 2. CARNIVORE AI: Stalking Herds, Chasing Prey, Aggro on Player
    // -------------------------------------------------------------
    else {
      let targetPrey: { lat: number; lng: number; isPlayer: boolean; name: string; id: string } | null = null;

      // Aggro on player if in sensory radius
      if (distToPlayer <= config.aggroRadius && playerHp > 0) {
        targetPrey = { lat: playerLat, lng: playerLng, isPlayer: true, name: 'Jogador', id: 'player' };
      } else {
        // Hunt closest live herbivore within 45m
        let minPreyDist = Infinity;
        dinos.forEach((other) => {
          if (other.id === dino.id || other.isUnconscious) return;
          const otherCfg = ARK_ISLAND_DINOSAURS[other.speciesId];
          if (otherCfg && otherCfg.diet === 'herbivore') {
            const d = getDistanceMeters(dino.lat, dino.lng, other.lat, other.lng);
            if (d < 45 && d < minPreyDist) {
              minPreyDist = d;
              targetPrey = { lat: other.lat, lng: other.lng, isPlayer: false, name: otherCfg.name, id: other.id };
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

        if (targetPrey.isPlayer && distToPlayer < 4.5 && Date.now() - dino.lastAttackTime > 2200) {
          const dmg = Math.round(config.baseAttack * (0.85 + Math.random() * 0.3));
          playerAttackedDamage += dmg;
          combatMessages.push(`⚔️ ${config.name} atacou você ferozmente causando ${dmg} de dano!`);
          dino.lastAttackTime = Date.now();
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
    dinos.forEach((other) => {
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

    return {
      ...dino,
      lat: dino.lat + moveDelta.dLat,
      lng: dino.lng + moveDelta.dLng,
      targetLat,
      targetLng,
      targetEntityId,
      heading,
      currentSpeed: speed,
      state: nextState,
      stateTimer: dino.stateTimer + deltaSec,
    };
  })
    .filter((d): d is LiveDinosaur => d !== null);

  return { updatedDinos, playerAttackedDamage, combatMessages };
}
