import { DUNGEONS_DATABASE } from '../data/gameData';
import { BiomeType, Dungeon, ItemRarity, ResourceNode } from '../types/game';
import { getBiomeAtLocation, getDistanceMeters } from './gameMath';
import { geoToWorldMeters, worldMetersToGeo } from './worldGrid';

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

// Generate dynamic, organic natural resource nodes around the player's GPS position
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

  // Global metric cells keep resources at the same coordinates regardless of
  // which direction the player approached them from.
  const resourceCellMeters = 83;
  const centerWorld = geoToWorldMeters(centerLat, centerLng);
  const centerCellX = Math.floor(centerWorld.x / resourceCellMeters);
  const centerCellY = Math.floor(centerWorld.y / resourceCellMeters);
  const gridSteps = Math.ceil(radiusMeters / resourceCellMeters) + 1;

  for (let dy = -gridSteps; dy <= gridSteps; dy++) {
    for (let dx = -gridSteps; dx <= gridSteps; dx++) {
      const cellX = centerCellX + dx;
      const cellY = centerCellY + dy;
      const cellCenter = worldMetersToGeo(
        (cellX + 0.5) * resourceCellMeters,
        (cellY + 0.5) * resourceCellMeters
      );
      const cellLat = cellCenter.lat;
      const cellLng = cellCenter.lng;
      if (getDistanceMeters(centerLat, centerLng, cellLat, cellLng) > radiusMeters) continue;
      const cellBiome = getBiomeAtLocation(cellLat, cellLng);

      const cellSeed = hashCoords(cellLat, cellLng, 77);
      const spawnRoll = (cellSeed % 100) / 100;

      // ~55% chance to spawn a resource node in this cell
      if (spawnRoll > 0.55) continue;

      // Gentle organic coordinate jitter
      const jitterX = (((cellSeed * 9301 + 49297) % 233280) / 233280 - 0.5) * 0.00015;
      const jitterY = ((((cellSeed + 13) * 9301 + 49297) % 233280) / 233280 - 0.5) * 0.00015;

      let nodeLat = cellLat + jitterY;
      let nodeLng = cellLng + jitterX;

      const typeRoll = (cellSeed >> 2) % 100;
      const nodeId = `node_${cellX}_${cellY}`;

      // ALGORITMO INTELIGENTE DE DETERMINAÇÃO DE ZONAS
      // 1. Verificar se é uma "Floresta Densa" (woodlands)
      const isSnappedForest = forestPoints.length > 0 && !!findClosestSnappedPoint(nodeLat, nodeLng, forestPoints, 90);
      const isHashedForest = (cellSeed % 10) < 3; // 30% pockets
      const isForestZone = isSnappedForest || isHashedForest || cellBiome === 'primeval_forest' || cellBiome === 'redwood_highlands';

      // 2. Verificar se é um "Sítio de Mineração / Pedreira" (mining sites / quarries)
      const isSnappedMiningSite = cellBiome === 'volcanic_crags';
      const isHashedMiningSite = (cellSeed % 10) >= 8; // 20% pockets
      const isMiningZone = isSnappedMiningSite || isHashedMiningSite;

      let nodeType: 'woodcutting' | 'mining' | 'fishing' | 'foraging' | 'hunting' = 'foraging';

      if (isForestZone) {
        // High Woodcutting & Foraging bias
        if (typeRoll < 45) nodeType = 'woodcutting';
        else if (typeRoll < 75) nodeType = 'foraging';
        else if (typeRoll < 90) nodeType = 'hunting';
        else nodeType = 'mining';
      } else if (isMiningZone) {
        // Strong Mining bias
        if (typeRoll < 65) nodeType = 'mining';
        else if (typeRoll < 85) nodeType = 'hunting';
        else nodeType = 'foraging';
      } else if (cellBiome === 'coastal_shallows') {
        if (typeRoll < 60) nodeType = 'fishing';
        else nodeType = 'foraging';
      } else if (cellBiome === 'swamp_marsh') {
        if (typeRoll < 55) nodeType = 'foraging';
        else nodeType = 'hunting';
      } else if (cellBiome === 'tundra_peaks') {
        if (typeRoll < 55) nodeType = 'mining';
        else nodeType = 'hunting';
      } else {
        nodeType = 'foraging';
      }

      // Snapping coordination with OSM features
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
      }

      // NOVO SISTEMA DE PROVIMENTO: Objetos Comuns vs Objetos Difíceis / Raros em Pockets
      let node: ResourceNode;

      if (nodeType === 'woodcutting') {
        // Woodcutting Node
        const isTitán = isForestZone && typeRoll < 12; // Rare titanium redwood tree
        node = {
          id: nodeId,
          name: isTitán ? 'Secóia Ancestral Titânica (DIFÍCIL)' : 'Carvalho Primitivo (COMUM)',
          type: 'woodcutting',
          biome: cellBiome,
          levelReq: isTitán ? 15 : 1,
          lat: nodeLat,
          lng: nodeLng,
          rarity: isTitán ? 'rare' : 'common',
          icon: 'TreePine',
          maxHealth: isTitán ? 6 : 3,
          currentHealth: isTitán ? 6 : 3,
          respawnTimeMs: isTitán ? 50000 : 20000,
          isDepleted: false,
          xpReward: isTitán ? 80 : 25,
          drops: isTitán
            ? [
                { itemId: 'wood_redwood', minQty: 1, maxQty: 3, chance: 1.0 },
                { itemId: 'fiber_primitive', minQty: 2, maxQty: 4, chance: 0.9 },
              ]
            : [
                { itemId: 'wood_oak', minQty: 1, maxQty: 2, chance: 1.0 },
                { itemId: 'fiber_primitive', minQty: 1, maxQty: 1, chance: 0.4 },
              ],
        };
      } else if (nodeType === 'mining') {
        // Mining Node
        const isRichVein = isMiningZone && typeRoll < 15;
        const isMithril = cellBiome === 'tundra_peaks' && typeRoll < 12;

        if (isMithril) {
          node = {
            id: nodeId,
            name: 'Veio Glacial de Mithril (RARO)',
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
        } else if (isRichVein) {
          node = {
            id: nodeId,
            name: cellBiome === 'volcanic_crags' ? 'Veio Vulcânico de Obsidiana (DIFÍCIL)' : 'Grande Veio de Ferro Negro (DIFÍCIL)',
            type: 'mining',
            biome: cellBiome,
            levelReq: cellBiome === 'volcanic_crags' ? 22 : 12,
            lat: nodeLat,
            lng: nodeLng,
            rarity: 'rare',
            icon: 'Flame',
            maxHealth: 5,
            currentHealth: 5,
            respawnTimeMs: 45000,
            isDepleted: false,
            xpReward: cellBiome === 'volcanic_crags' ? 95 : 55,
            drops: cellBiome === 'volcanic_crags'
              ? [{ itemId: 'ore_obsidian', minQty: 1, maxQty: 2, chance: 1.0 }]
              : [{ itemId: 'ore_iron', minQty: 2, maxQty: 4, chance: 1.0 }],
          };
        } else {
          node = {
            id: nodeId,
            name: 'Veio Rochoso de Cobre (COMUM)',
            type: 'mining',
            biome: cellBiome,
            levelReq: 1,
            lat: nodeLat,
            lng: nodeLng,
            rarity: 'common',
            icon: 'Gem',
            maxHealth: 3,
            currentHealth: 3,
            respawnTimeMs: 20000,
            isDepleted: false,
            xpReward: 25,
            drops: [{ itemId: 'ore_copper', minQty: 1, maxQty: 3, chance: 1.0 }],
          };
        }
      } else if (nodeType === 'fishing') {
        // Fishing Node
        const isSpecialSchool = typeRoll < 15;
        node = {
          id: nodeId,
          name: isSpecialSchool ? 'Cardume de Peixe-Leão & Pérolas (DIFÍCIL)' : 'Cardume de Truta Costeira (COMUM)',
          type: 'fishing',
          biome: cellBiome,
          levelReq: isSpecialSchool ? 18 : 1,
          lat: nodeLat,
          lng: nodeLng,
          rarity: isSpecialSchool ? 'rare' : 'common',
          icon: 'Fish',
          maxHealth: 3,
          currentHealth: 3,
          respawnTimeMs: 25000,
          isDepleted: false,
          xpReward: isSpecialSchool ? 65 : 25,
          drops: isSpecialSchool
            ? [
                { itemId: 'raw_lionfish', minQty: 1, maxQty: 2, chance: 1.0 },
                { itemId: 'black_pearl', minQty: 1, maxQty: 1, chance: 0.35 },
              ]
            : [{ itemId: 'raw_trout', minQty: 1, maxQty: 3, chance: 1.0 }],
        };
      } else if (nodeType === 'foraging') {
        // Foraging Node
        const isRareHerb = isForestZone && typeRoll < 15;
        if (isRareHerb) {
          node = {
            id: nodeId,
            name: 'Cluster de Cogumelos Esporos (DIFÍCIL)',
            type: 'foraging',
            biome: cellBiome,
            levelReq: 8,
            lat: nodeLat,
            lng: nodeLng,
            rarity: 'uncommon',
            icon: 'Disc',
            maxHealth: 3,
            currentHealth: 3,
            respawnTimeMs: 30000,
            isDepleted: false,
            xpReward: 45,
            drops: [
              { itemId: 'herb_spore_shroom', minQty: 1, maxQty: 3, chance: 1.0 },
              { itemId: 'narcoberry', minQty: 2, maxQty: 5, chance: 0.9 },
              { itemId: 'fiber_primitive', minQty: 1, maxQty: 2, chance: 0.6 },
            ],
          };
        } else {
          node = {
            id: nodeId,
            name: 'Moita de Frutas & Fibras (COMUM)',
            type: 'foraging',
            biome: cellBiome,
            levelReq: 1,
            lat: nodeLat,
            lng: nodeLng,
            rarity: 'common',
            icon: 'Flower2',
            maxHealth: 2,
            currentHealth: 2,
            respawnTimeMs: 15000,
            isDepleted: false,
            xpReward: 20,
            drops: [
              { itemId: 'mejoberry', minQty: 2, maxQty: 4, chance: 0.9 },
              { itemId: 'narcoberry', minQty: 1, maxQty: 3, chance: 0.75 },
              { itemId: 'herb_marigold', minQty: 1, maxQty: 2, chance: 0.8 },
              { itemId: 'fiber_primitive', minQty: 2, maxQty: 3, chance: 1.0 },
            ],
          };
        }
      } else {
        // Hunting Node
        const isBeast = typeRoll < 20;
        node = {
          id: nodeId,
          name: isBeast ? 'Fera de Magma Voraz (DIFÍCIL)' : 'Rastro de Cervo Primitivo (COMUM)',
          type: 'hunting',
          biome: cellBiome,
          levelReq: isBeast ? 15 : 1,
          lat: nodeLat,
          lng: nodeLng,
          rarity: isBeast ? 'rare' : 'common',
          icon: 'Footprints',
          maxHealth: isBeast ? 5 : 3,
          currentHealth: isBeast ? 5 : 3,
          respawnTimeMs: isBeast ? 45000 : 25000,
          isDepleted: false,
          xpReward: isBeast ? 80 : 30,
          drops: isBeast
            ? [
                { itemId: 'chitin_shell', minQty: 2, maxQty: 4, chance: 1.0 },
                { itemId: 'raw_meat', minQty: 1, maxQty: 3, chance: 1.0 },
              ]
            : [
                { itemId: 'hide_leather', minQty: 1, maxQty: 2, chance: 1.0 },
                { itemId: 'raw_meat', minQty: 1, maxQty: 2, chance: 0.8 },
              ],
        };
      }

      nodes.push(node);
    }
  }

  // NOVO ALGORITMO DE DUNGEONS COMPOSTAS COMO "PONTOS DE COMÉRCIO REGISTRADOS"
  if (features && features.commercialPOIs && features.commercialPOIs.length > 0) {
    features.commercialPOIs.forEach((poi: any, idx: number) => {
      const rating = poi.rating || 4.2;
      
      let minLevel = 1;
      let levelTitle = "Iniciante";
      let recommendedGear = "Equipamentos de Ferro";
      let difficultyMultiplier = 1;

      if (rating >= 4.7) {
        minLevel = 35;
        levelTitle = "Lendária Guilda";
        recommendedGear = "Armaduras de Mithril e Armas Elementais";
        difficultyMultiplier = 4;
      } else if (rating >= 4.4) {
        minLevel = 22;
        levelTitle = "Forte Comercial";
        recommendedGear = "Armas de Obsidiana e Elixires de Vigor";
        difficultyMultiplier = 2.5;
      } else if (rating >= 4.0) {
        minLevel = 10;
        levelTitle = "Feitoria Avançada";
        recommendedGear = "Armas de Ferro e Culinária de Status";
        difficultyMultiplier = 1.5;
      } else {
        minLevel = 3;
        levelTitle = "Posto Comercial";
        recommendedGear = "Armadura de Couro e Poções Básicas";
        difficultyMultiplier = 1.0;
      }

      const typeLower = poi.type.toLowerCase();
      let bossName = "Supervisor do Mercado";
      let bossTitle = "Gatuno Imperial Corrompido";
      let bossIcon = "Swords";
      
      if (typeLower.includes('cafe') || typeLower.includes('restaurant') || typeLower.includes('bakery') || typeLower.includes('pub')) {
        bossName = `Mestre Cuca ${poi.name.split(' ')[0]}`;
        bossTitle = "Cozinheiro Ancestral Enlouquecido";
        bossIcon = "UtensilsCrossed";
      } else if (typeLower.includes('bank') || typeLower.includes('marketplace')) {
        bossName = `Financista ${poi.name.split(' ')[0]}`;
        bossTitle = "Guardião Corrompido do Tesouro";
        bossIcon = "Coins";
      } else if (typeLower.includes('pharmacy')) {
        bossName = `Alquimista ${poi.name.split(' ')[0]}`;
        bossTitle = "Destilador Cego de Venenos";
        bossIcon = "FlaskConical";
      } else if (typeLower.includes('museum') || typeLower.includes('historic') || typeLower.includes('attraction')) {
        bossName = `Espírito de ${poi.name.split(' ')[0]}`;
        bossTitle = "Líder Antigo Guardião de Relíquias";
        bossIcon = "Sparkles";
      }

      const bossLevel = Math.round(minLevel * 1.3) + 2;
      const maxHp = Math.round(150 * difficultyMultiplier);

      // Inventory setup based on rating & POI Category
      const tradeItems: Array<{ itemId: string; name: string; price: number; stock: number; category: string }> = [];
      if (typeLower.includes('cafe') || typeLower.includes('restaurant') || typeLower.includes('bakery') || typeLower.includes('pub')) {
        tradeItems.push(
          { itemId: 'cooked_meat', name: 'Carne de Fera Assada (Prato Feito)', price: 15, stock: 8, category: 'food' },
          { itemId: 'raw_trout', name: 'Truta Costeira Crua', price: 8, stock: 15, category: 'raw_material' }
        );
        if (rating >= 4.4) {
          tradeItems.push(
            { itemId: 'raw_lionfish', name: 'Carne Crua de Peixe-Leão', price: 40, stock: 4, category: 'food' }
          );
        }
      } else if (typeLower.includes('bank') || typeLower.includes('marketplace') || typeLower.includes('shop')) {
        tradeItems.push(
          { itemId: 'ore_copper', name: 'Cobre Bruto Comercial', price: 12, stock: 20, category: 'metal' },
          { itemId: 'fiber_primitive', name: 'Fibras Tecidas Finas', price: 4, stock: 40, category: 'materials' }
        );
        if (rating >= 4.4) {
          tradeItems.push(
            { itemId: 'ore_iron', name: 'Minério de Ferro Negro', price: 30, stock: 10, category: 'metal' }
          );
        }
        if (rating >= 4.7) {
          tradeItems.push(
            { itemId: 'ore_obsidian', name: 'Pedra Rara de Obsidiana Ígnea', price: 120, stock: 3, category: 'metal' }
          );
        }
      } else if (typeLower.includes('pharmacy')) {
        tradeItems.push(
          { itemId: 'herb_marigold', name: 'Bagas de Calêndula', price: 6, stock: 25, category: 'potions' }
        );
        if (rating >= 4.0) {
          tradeItems.push(
            { itemId: 'herb_spore_shroom', name: 'Esporo Pântano Concentrado', price: 25, stock: 8, category: 'potions' }
          );
        }
      } else {
        tradeItems.push(
          { itemId: 'wood_oak', name: 'Madeira de Carvalho Resistente', price: 6, stock: 20, category: 'wood' },
          { itemId: 'fiber_primitive', name: 'Fibras Primitivas', price: 3, stock: 35, category: 'fiber' }
        );
      }

      const dungeon: Dungeon = {
        id: `dung_trade_${poi.id}`,
        name: `${levelTitle}: ${poi.name}`,
        description: `Estabelecimento comercial registrado de ${poi.type.toUpperCase()} convertido em Masmorra da Guilda Comercial. Derrote o Chefe da Guilda para liberar as melhores taxas e itens raros de comércio! Avaliação real: ⭐${rating}`,
        biome: currentBiome,
        minLevel,
        lat: poi.lat,
        lng: poi.lng,
        roomsCount: rating >= 4.7 ? 4 : rating >= 4.0 ? 3 : 2,
        reputationAward: Math.round(120 * difficultyMultiplier),
        recommendedGear,
        isTradePost: true,
        rating,
        tradeItems,
        isCleared: false,
        boss: {
          id: `boss_poi_${poi.id}`,
          name: bossName,
          title: bossTitle,
          level: bossLevel,
          biome: currentBiome,
          maxHp,
          hp: maxHp,
          attack: Math.round(10 * difficultyMultiplier) + 3,
          defense: Math.round(3 * difficultyMultiplier) + 1,
          xpReward: Math.round(200 * difficultyMultiplier),
          icon: bossIcon,
          abilities: [
            {
              name: 'Ataque Corporativo Esmagador',
              damage: Math.round(15 * difficultyMultiplier),
              description: 'Provoca dano físico e rouba 10 moedas de ouro.',
              cooldownTurns: 3,
            }
          ],
          lootTable: [
            { itemId: 'relic_arcane_shard', chance: rating >= 4.4 ? 0.7 : 0.15, minQty: 1, maxQty: 1 },
            { itemId: 'bar_iron', chance: 0.8, minQty: 1, maxQty: 4 },
          ],
        },
      };

      dungeons.push(dungeon);
    });
  }

  // Dynamic Fallback Dungeons in case OSM didn't provide POIs
  if (dungeons.length === 0) {
    const dungeonCellMeters = 520;
    const dungeonCenterWorld = geoToWorldMeters(centerLat, centerLng);
    const dungeonCenterX = Math.floor(dungeonCenterWorld.x / dungeonCellMeters);
    const dungeonCenterY = Math.floor(dungeonCenterWorld.y / dungeonCellMeters);
    const templates = [
      { name: 'Mercado Central da Guilda Solar', type: 'marketplace' },
      { name: 'Taverna Secreta do Dragão Manso', type: 'pub' },
      { name: 'Farmácia Alquímica de Éter', type: 'pharmacy' },
      { name: 'Fortaleza dos Exploradores', type: 'historic' },
    ];
    const defaultDungOffsets: Array<{
      id: string; lat: number; lng: number; name: string; type: string; rating: number; distance: number;
    }> = [];

    for (let dy = -2; dy <= 2; dy += 1) {
      for (let dx = -2; dx <= 2; dx += 1) {
        const cellX = dungeonCenterX + dx;
        const cellY = dungeonCenterY + dy;
        const seed = hashCoords(cellY, cellX, 991);
        if (seed % 100 >= 42) continue;
        const jitterX = ((seed % 101) / 100 - 0.5) * dungeonCellMeters * 0.38;
        const jitterY = (((seed >> 7) % 101) / 100 - 0.5) * dungeonCellMeters * 0.38;
        const position = worldMetersToGeo(
          (cellX + 0.5) * dungeonCellMeters + jitterX,
          (cellY + 0.5) * dungeonCellMeters + jitterY
        );
        const distance = getDistanceMeters(centerLat, centerLng, position.lat, position.lng);
        if (distance > radiusMeters * 2.4) continue;
        const template = templates[seed % templates.length];
        defaultDungOffsets.push({
          id: `${cellX}_${cellY}`,
          lat: position.lat,
          lng: position.lng,
          name: template.name,
          type: template.type,
          rating: Math.min(5, 3.6 + (seed % 14) / 10),
          distance,
        });
      }
    }

    defaultDungOffsets.sort((a, b) => a.distance - b.distance);
    defaultDungOffsets.slice(0, 6).forEach((off) => {
      const minLevel = off.rating >= 4.7 ? 25 : off.rating >= 4.4 ? 12 : 5;
      const recommendedGear = minLevel >= 25 ? 'Armas de Obsidiana e Elixires' : 'Corte de Ferro e Couro';

      const dungeon: Dungeon = {
        id: `dung_fallback_${off.id}`,
        name: `${off.rating >= 4.7 ? 'Grande Guilda' : 'Posto'} : ${off.name}`,
        description: `Masmorra comercial registrada de ${off.type.toUpperCase()} protegida pela guilda local. Derrote o chefe para habilitar trocas de mercadores. Avaliação comercial: ⭐${off.rating}`,
        biome: currentBiome,
        minLevel,
        lat: off.lat,
        lng: off.lng,
        roomsCount: 3,
        reputationAward: off.rating >= 4.7 ? 300 : 150,
        recommendedGear,
        isTradePost: true,
        rating: off.rating,
        isCleared: false,
        tradeItems: [
          { itemId: 'cooked_meat', name: 'Ração de Viagem de Fera', price: 18, stock: 12, category: 'food' },
          { itemId: 'wood_oak', name: 'Carvalho Primordial Seco', price: 8, stock: 20, category: 'wood' },
        ],
        boss: {
          id: `boss_fallback_${off.id}`,
          name: `Diretor de Finanças ${off.name.split(' ')[0]}`,
          title: `Fiscal da Guilda ${off.type.toUpperCase()}`,
          level: minLevel + 4,
          biome: currentBiome,
          maxHp: minLevel >= 25 ? 550 : 220,
          hp: minLevel >= 25 ? 550 : 220,
          attack: minLevel >= 25 ? 45 : 18,
          defense: minLevel >= 25 ? 20 : 8,
          xpReward: minLevel >= 25 ? 1000 : 350,
          icon: 'Swords',
          abilities: [
            {
              name: 'Gelo Retaliador',
              damage: minLevel >= 25 ? 55 : 20,
              description: 'Lança blocos de gelo nos inimigos.',
              cooldownTurns: 4,
            }
          ],
          lootTable: [
            { itemId: 'relic_arcane_shard', chance: 0.5, minQty: 1, maxQty: 1 },
          ],
        },
      };

      dungeons.push(dungeon);
    });
  }

  return { nodes, dungeons, currentBiome };
}
