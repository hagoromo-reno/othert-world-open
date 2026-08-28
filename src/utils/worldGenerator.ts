import { DUNGEONS_DATABASE } from '../data/gameData';
import { BiomeType, Dungeon, ItemRarity, ResourceNode } from '../types/game';
import { getBiomeAtLocation, getDistanceMeters } from './gameMath';

// Seeded hash for reproducible yet dynamic distribution
function hashCoords(lat: number, lng: number, salt: number): number {
  const str = `${lat.toFixed(5)}_${lng.toFixed(5)}_${salt}`;
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    const char = str.charCodeAt(i);
    hash = (hash << 5) - hash + char;
    hash |= 0;
  }
  return Math.abs(hash);
}

// Generate uniform natural resource nodes around the player's GPS position with clean spacing
export function generateLocalWorldNodes(
  centerLat: number,
  centerLng: number,
  radiusMeters: number = 420,
  features?: any
): { nodes: ResourceNode[]; dungeons: Dungeon[]; currentBiome: BiomeType } {
  const currentBiome = getBiomeAtLocation(centerLat, centerLng);
  const nodes: ResourceNode[] = [];
  const dungeons: Dungeon[] = [];

  // Parse feature coordinates if available to perform coherent real-world snapping
  const forestPoints: { lat: number; lng: number }[] = [];
  const waterPoints: { lat: number; lng: number }[] = [];
  const roadPoints: { lat: number; lng: number }[] = [];

  if (features) {
    if (features.terrains) {
      features.terrains.forEach((t: any) => {
        if (t.points && t.points.length > 0) {
          const cat = t.category || '';
          if (['forest', 'park', 'grass', 'wood'].includes(cat)) {
            forestPoints.push(...t.points);
          } else if (['water', 'river', 'lake'].includes(cat)) {
            waterPoints.push(...t.points);
          }
        }
      });
    }
    if (features.roads) {
      features.roads.forEach((r: any) => {
        if (r.points && r.points.length > 0) {
          roadPoints.push(...r.points);
        }
      });
    }
  }

  // Snapping helper: find closest point in pool within distance threshold
  const findClosestSnappedPoint = (
    targetLat: number,
    targetLng: number,
    pool: { lat: number; lng: number }[],
    maxDistMeters: number = 100
  ) => {
    if (pool.length === 0) return null;
    let closest = pool[0];
    let minDist = Infinity;
    for (let i = 0; i < pool.length; i++) {
      const d = getDistanceMeters(targetLat, targetLng, pool[i].lat, pool[i].lng);
      if (d < minDist) {
        minDist = d;
        closest = pool[i];
      }
    }
    return minDist <= maxDistMeters ? closest : null;
  };

  // Coordinate offset approximations (1 deg lat ~ 111,000m, 1 deg lng ~ 111,000m * cos(lat))
  // Clean ~80-90m grid step to prevent overlapping clusters and visual clutter
  const latOffsetStep = 0.00075; // ~83 meters
  const lngOffsetStep = 0.00075 / Math.cos((centerLat * Math.PI) / 180 || 1);

  const gridSteps = Math.ceil(radiusMeters / 83);

  // Center coordinate rounded to grid to keep static stability while walking
  const baseLat = Math.round(centerLat / latOffsetStep) * latOffsetStep;
  const baseLng = Math.round(centerLng / lngOffsetStep) * lngOffsetStep;

  for (let dy = -gridSteps; dy <= gridSteps; dy++) {
    for (let dx = -gridSteps; dx <= gridSteps; dx++) {
      // Don't spawn beyond circular radius
      const distFromCenterMeters = Math.sqrt(
        Math.pow(dy * 83, 2) + Math.pow(dx * 83, 2)
      );
      if (distFromCenterMeters > radiusMeters) continue;

      const cellLat = baseLat + dy * latOffsetStep;
      const cellLng = baseLng + dx * lngOffsetStep;
      const cellBiome = getBiomeAtLocation(cellLat, cellLng);

      const cellSeed = hashCoords(cellLat, cellLng, 42);
      const spawnRoll = (cellSeed % 100) / 100;

      // ~50% chance to spawn a node in this grid cell (yields ~22-26 clean, well-spaced nodes)
      if (spawnRoll > 0.50) continue;

      // Gentle organic jitter (max ~15 meters) so nodes look natural without overlapping
      const jitterX = (((cellSeed * 9301 + 49297) % 233280) / 233280 - 0.5) * 0.00015;
      const jitterY = ((((cellSeed + 13) * 9301 + 49297) % 233280) / 233280 - 0.5) * 0.00015;

      let nodeLat = cellLat + jitterY;
      let nodeLng = cellLng + jitterX;

      const typeRoll = ((cellSeed >> 3) % 100);
      const nodeId = `node_${cellLat.toFixed(5)}_${cellLng.toFixed(5)}`;

      let nodeType: 'woodcutting' | 'mining' | 'fishing' | 'foraging' | 'hunting' = 'foraging';
      
      // Determine node type based on biome and typeRoll
      if (cellBiome === 'primeval_forest' || cellBiome === 'redwood_highlands') {
        if (typeRoll < 35) nodeType = 'woodcutting';
        else if (typeRoll < 60) nodeType = 'foraging';
        else if (typeRoll < 85) nodeType = 'hunting';
        else nodeType = 'mining';
      } else if (cellBiome === 'volcanic_crags') {
        if (typeRoll < 55) nodeType = 'mining';
        else nodeType = 'hunting';
      } else if (cellBiome === 'coastal_shallows') {
        if (typeRoll < 60) nodeType = 'fishing';
        else nodeType = 'foraging';
      } else if (cellBiome === 'swamp_marsh') {
        if (typeRoll < 50) nodeType = 'foraging';
        else nodeType = 'hunting';
      } else if (cellBiome === 'tundra_peaks') {
        if (typeRoll < 50) nodeType = 'mining';
        else nodeType = 'hunting';
      } else {
        nodeType = 'foraging';
      }

      // Snap coordinates intelligently based on node type and real map features!
      if (nodeType === 'woodcutting' && forestPoints.length > 0) {
        const snap = findClosestSnappedPoint(nodeLat, nodeLng, forestPoints, 120);
        if (snap) {
          nodeLat = snap.lat;
          nodeLng = snap.lng;
        }
      } else if (nodeType === 'fishing' && waterPoints.length > 0) {
        const snap = findClosestSnappedPoint(nodeLat, nodeLng, waterPoints, 150);
        if (snap) {
          nodeLat = snap.lat;
          nodeLng = snap.lng;
        }
      } else if (nodeType === 'foraging' && forestPoints.length > 0) {
        const snap = findClosestSnappedPoint(nodeLat, nodeLng, forestPoints, 90);
        if (snap) {
          nodeLat = snap.lat;
          nodeLng = snap.lng;
        }
      }

      let node: ResourceNode;

      if (cellBiome === 'primeval_forest' || cellBiome === 'redwood_highlands') {
        if (nodeType === 'woodcutting') {
          // Woodcutting Tree
          const isRare = typeRoll < 10;
          node = {
            id: nodeId,
            name: isRare ? 'Secóia Ancestral Titânica' : 'Carvalho Primitivo',
            type: 'woodcutting',
            biome: cellBiome,
            levelReq: isRare ? 15 : 1,
            lat: nodeLat,
            lng: nodeLng,
            rarity: isRare ? 'rare' : 'common',
            icon: 'TreePine',
            maxHealth: isRare ? 5 : 3,
            currentHealth: isRare ? 5 : 3,
            respawnTimeMs: isRare ? 45000 : 25000,
            isDepleted: false,
            xpReward: isRare ? 75 : 30,
            drops: isRare
              ? [{ itemId: 'wood_redwood', minQty: 1, maxQty: 3, chance: 1.0 }, { itemId: 'fiber_primitive', minQty: 2, maxQty: 4, chance: 0.8 }]
              : [{ itemId: 'wood_oak', minQty: 1, maxQty: 2, chance: 1.0 }, { itemId: 'fiber_primitive', minQty: 1, maxQty: 2, chance: 0.5 }],
          };
        } else if (nodeType === 'foraging') {
          // Foraging Plants
          node = {
            id: nodeId,
            name: 'Moita de Calêndula & Fibras',
            type: 'foraging',
            biome: cellBiome,
            levelReq: 1,
            lat: nodeLat,
            lng: nodeLng,
            rarity: 'common',
            icon: 'Flower2',
            maxHealth: 2,
            currentHealth: 2,
            respawnTimeMs: 20000,
            isDepleted: false,
            xpReward: 22,
            drops: [
              { itemId: 'herb_marigold', minQty: 1, maxQty: 2, chance: 0.9 },
              { itemId: 'fiber_primitive', minQty: 2, maxQty: 4, chance: 1.0 },
            ],
          };
        } else if (nodeType === 'hunting') {
          // Hunting Beast
          node = {
            id: nodeId,
            name: 'Rastro de Cervo Primitivo',
            type: 'hunting',
            biome: cellBiome,
            levelReq: 3,
            lat: nodeLat,
            lng: nodeLng,
            rarity: 'common',
            icon: 'Footprints',
            maxHealth: 3,
            currentHealth: 3,
            respawnTimeMs: 30000,
            isDepleted: false,
            xpReward: 35,
            drops: [
              { itemId: 'hide_leather', minQty: 1, maxQty: 2, chance: 1.0 },
              { itemId: 'raw_meat', minQty: 1, maxQty: 3, chance: 1.0 },
            ],
          };
        } else {
          // Copper / Surface vein
          node = {
            id: nodeId,
            name: 'Veio Rochoso de Cobre',
            type: 'mining',
            biome: cellBiome,
            levelReq: 1,
            lat: nodeLat,
            lng: nodeLng,
            rarity: 'common',
            icon: 'Gem',
            maxHealth: 3,
            currentHealth: 3,
            respawnTimeMs: 25000,
            isDepleted: false,
            xpReward: 25,
            drops: [{ itemId: 'ore_copper', minQty: 1, maxQty: 3, chance: 1.0 }],
          };
        }
      } else if (cellBiome === 'volcanic_crags') {
        if (nodeType === 'mining') {
          const isObsidian = typeRoll < 20;
          node = {
            id: nodeId,
            name: isObsidian ? 'Veio Vulcânico de Obsidiana' : 'Veio de Ferro Ígneo',
            type: 'mining',
            biome: cellBiome,
            levelReq: isObsidian ? 25 : 12,
            lat: nodeLat,
            lng: nodeLng,
            rarity: (isObsidian ? 'rare' : 'uncommon') as ItemRarity,
            icon: isObsidian ? 'Flame' : 'Gem',
            maxHealth: isObsidian ? 6 : 4,
            currentHealth: isObsidian ? 6 : 4,
            respawnTimeMs: isObsidian ? 60000 : 35000,
            isDepleted: false,
            xpReward: isObsidian ? 110 : 55,
            drops: isObsidian
              ? [{ itemId: 'ore_obsidian', minQty: 1, maxQty: 2, chance: 1.0 }]
              : [{ itemId: 'ore_iron', minQty: 1, maxQty: 3, chance: 1.0 }],
          };
        } else {
          node = {
            id: nodeId,
            name: 'Fera de Magma Voraz',
            type: 'hunting',
            biome: cellBiome,
            levelReq: 18,
            lat: nodeLat,
            lng: nodeLng,
            rarity: 'rare',
            icon: 'Footprints',
            maxHealth: 5,
            currentHealth: 5,
            respawnTimeMs: 50000,
            isDepleted: false,
            xpReward: 80,
            drops: [
              { itemId: 'chitin_shell', minQty: 2, maxQty: 4, chance: 1.0 },
              { itemId: 'raw_meat', minQty: 2, maxQty: 4, chance: 1.0 },
            ],
          };
        }
      } else if (cellBiome === 'coastal_shallows') {
        if (nodeType === 'fishing') {
          const isDeep = typeRoll < 15;
          node = {
            id: nodeId,
            name: isDeep ? 'Cardume de Peixe-Leão & Pérolas' : 'Cardume de Truta Costeira',
            type: 'fishing',
            biome: cellBiome,
            levelReq: isDeep ? 18 : 1,
            lat: nodeLat,
            lng: nodeLng,
            rarity: isDeep ? 'rare' : 'common',
            icon: 'Fish',
            maxHealth: 3,
            currentHealth: 3,
            respawnTimeMs: 25000,
            isDepleted: false,
            xpReward: isDeep ? 65 : 25,
            drops: isDeep
              ? [
                  { itemId: 'raw_lionfish', minQty: 1, maxQty: 2, chance: 1.0 },
                  { itemId: 'black_pearl', minQty: 1, maxQty: 1, chance: 0.3 },
                ]
              : [{ itemId: 'raw_trout', minQty: 1, maxQty: 3, chance: 1.0 }],
          };
        } else {
          node = {
            id: nodeId,
            name: 'Algas Medicinais & Fibras',
            type: 'foraging',
            biome: cellBiome,
            levelReq: 1,
            lat: nodeLat,
            lng: nodeLng,
            rarity: 'common',
            icon: 'Flower2',
            maxHealth: 2,
            currentHealth: 2,
            respawnTimeMs: 20000,
            isDepleted: false,
            xpReward: 20,
            drops: [
              { itemId: 'herb_marigold', minQty: 1, maxQty: 2, chance: 0.8 },
              { itemId: 'fiber_primitive', minQty: 2, maxQty: 4, chance: 1.0 },
            ],
          };
        }
      } else if (cellBiome === 'swamp_marsh') {
        if (nodeType === 'foraging') {
          node = {
            id: nodeId,
            name: 'Cluster de Cogumelos Esporos',
            type: 'foraging',
            biome: cellBiome,
            levelReq: 10,
            lat: nodeLat,
            lng: nodeLng,
            rarity: 'uncommon',
            icon: 'Disc',
            maxHealth: 3,
            currentHealth: 3,
            respawnTimeMs: 30000,
            isDepleted: false,
            xpReward: 40,
            drops: [
              { itemId: 'herb_spore_shroom', minQty: 1, maxQty: 3, chance: 1.0 },
              { itemId: 'fiber_primitive', minQty: 1, maxQty: 3, chance: 0.7 },
            ],
          };
        } else {
          node = {
            id: nodeId,
            name: 'Artrópode Gigante do Lodo',
            type: 'hunting',
            biome: cellBiome,
            levelReq: 14,
            lat: nodeLat,
            lng: nodeLng,
            rarity: 'uncommon',
            icon: 'Footprints',
            maxHealth: 4,
            currentHealth: 4,
            respawnTimeMs: 35000,
            isDepleted: false,
            xpReward: 55,
            drops: [
              { itemId: 'chitin_shell', minQty: 2, maxQty: 3, chance: 1.0 },
              { itemId: 'raw_meat', minQty: 1, maxQty: 2, chance: 0.9 },
            ],
          };
        }
      } else if (cellBiome === 'tundra_peaks') {
        if (nodeType === 'mining') {
          node = {
            id: nodeId,
            name: 'Veio Glacial de Mithril',
            type: 'mining',
            biome: cellBiome,
            levelReq: 30,
            lat: nodeLat,
            lng: nodeLng,
            rarity: 'epic',
            icon: 'Sparkle',
            maxHealth: 6,
            currentHealth: 6,
            respawnTimeMs: 70000,
            isDepleted: false,
            xpReward: 140,
            drops: [{ itemId: 'ore_mithril', minQty: 1, maxQty: 2, chance: 1.0 }],
          };
        } else {
          node = {
            id: nodeId,
            name: 'Mamute Primordial Solitário',
            type: 'hunting',
            biome: cellBiome,
            levelReq: 28,
            lat: nodeLat,
            lng: nodeLng,
            rarity: 'rare',
            icon: 'Footprints',
            maxHealth: 6,
            currentHealth: 6,
            respawnTimeMs: 60000,
            isDepleted: false,
            xpReward: 120,
            drops: [
              { itemId: 'hide_mammoth', minQty: 1, maxQty: 3, chance: 1.0 },
              { itemId: 'raw_meat', minQty: 3, maxQty: 6, chance: 1.0 },
            ],
          };
        }
      } else {
        // Ancient Ruins
        node = {
          id: nodeId,
          name: 'Monólito Arcano Ancestral',
          type: 'foraging',
          biome: 'ancient_ruins',
          levelReq: 20,
          lat: nodeLat,
          lng: nodeLng,
          rarity: 'legendary',
          icon: 'Sparkles',
          maxHealth: 4,
          currentHealth: 4,
          respawnTimeMs: 90000,
          isDepleted: false,
          xpReward: 200,
          drops: [
            { itemId: 'relic_arcane_shard', minQty: 1, maxQty: 1, chance: 0.8 },
            { itemId: 'wood_ancient', minQty: 1, maxQty: 2, chance: 0.6 },
          ],
        };
      }

      nodes.push(node);
    }
  }

  // Anchor the 3 major Dungeons nearby in different compass bearings around player
  // If we have real road points, place the dungeons AT actual road coordinates! This is incredibly coherent!
  let placedDungeons = 0;
  if (roadPoints.length > 10) {
    // Select 3 distinct road coordinates spaced out
    const spacing = Math.floor(roadPoints.length / 4);
    const indices = [spacing, spacing * 2, spacing * 3];
    indices.forEach((rIdx, dIdx) => {
      if (DUNGEONS_DATABASE[dIdx] && roadPoints[rIdx]) {
        const dung = {
          ...DUNGEONS_DATABASE[dIdx],
          lat: roadPoints[rIdx].lat,
          lng: roadPoints[rIdx].lng,
        };
        dungeons.push(dung);
        placedDungeons++;
      }
    });
  }

  // Fallback to offset bearing coordinates if roadPoints are not available or not enough
  if (placedDungeons < 3) {
    const dungeonPlacements = [
      { offsetLat: 0.0018, offsetLng: 0.0012, idx: 0 },
      { offsetLat: -0.0022, offsetLng: -0.0016, idx: 1 },
      { offsetLat: 0.0014, offsetLng: -0.0024, idx: 2 },
    ];

    dungeonPlacements.forEach((dp) => {
      // Don't double add
      if (dungeons.some(d => d.id === DUNGEONS_DATABASE[dp.idx].id)) return;
      
      if (DUNGEONS_DATABASE[dp.idx]) {
        const dung = {
          ...DUNGEONS_DATABASE[dp.idx],
          lat: centerLat + dp.offsetLat,
          lng: centerLng + dp.offsetLng,
        };
        dungeons.push(dung);
      }
    });
  }

  return { nodes, dungeons, currentBiome };
}
