import { BiomeType } from '../types/game';
import {
  CompanionHarvestSpecialty,
  CompanionInventoryItem,
  TamedCompanion,
} from '../types/dinosaur';
import { ARK_ISLAND_DINOSAURS } from '../data/arkDinosaurDatabase';
import { ITEMS_DATABASE } from '../data/gameData';

// Item weight mappings in kg per unit
export const ITEM_UNIT_WEIGHTS: Record<string, number> = {
  // Wood & Foliage
  wood_oak: 2.0,
  wood_redwood: 2.5,
  wood_ancient: 3.0,
  fiber_primitive: 0.4,
  herb_marigold: 0.3,
  herb_spore_shroom: 0.5,
  thatch: 0.4,
  berries: 0.3,

  // Minerals & Ores
  ore_copper: 2.0,
  ore_iron: 2.8,
  ore_obsidian: 3.5,
  ore_mithril: 4.0,
  stone: 1.8,
  flint: 1.2,

  // Organic & Carcasses
  raw_meat: 1.5,
  raw_prime_meat: 2.5,
  hide: 1.2,
  hide_leather: 1.0,
  hide_mammoth: 2.0,
  bone: 1.5,
  raw_salmon: 1.2,
  raw_lionfish: 1.5,
  black_pearl: 0.8,
  relic_arcane_shard: 1.0,
  t_rex_arm: 4.0,
  spino_sail: 5.0,
};

export function getItemUnitWeight(itemId: string): number {
  return ITEM_UNIT_WEIGHTS[itemId] || 1.0;
}

export function calculateCompanionInventoryWeight(items: CompanionInventoryItem[]): number {
  const total = items.reduce((acc, slot) => {
    const unitW = slot.unitWeight || getItemUnitWeight(slot.itemId);
    return acc + unitW * slot.quantity;
  }, 0);
  return Math.round(total * 10) / 10;
}

export function getDinoHarvestSpecialty(speciesId: string): CompanionHarvestSpecialty {
  const s = speciesId.toLowerCase();

  // Mineral Specialists
  if (
    s.includes('anky') ||
    s.includes('doedi') ||
    s.includes('trike') ||
    s.includes('triceratops') ||
    s.includes('pachy')
  ) {
    return 'minerals_metal';
  }

  // Large & Medium Herbivores / Wood & Berry Gatherers
  if (
    s.includes('bronto') ||
    s.includes('diplo') ||
    s.includes('stego') ||
    s.includes('parasaur') ||
    s.includes('therizino') ||
    s.includes('mammoth') ||
    s.includes('dodo')
  ) {
    return 'foliage_wood';
  }

  // Flyers & Scouts
  if (
    s.includes('ptera') ||
    s.includes('quetzal') ||
    s.includes('dimorph') ||
    s.includes('argent')
  ) {
    return 'scout_aerial';
  }

  // Carnivores / Hunters
  return 'hunting_meat';
}

export function getDinoMaxWeight(speciesId: string, level: number): number {
  const s = speciesId.toLowerCase();
  let baseWeight = 350;

  if (s.includes('bronto') || s.includes('titano')) {
    baseWeight = 1400;
  } else if (s.includes('quetzal')) {
    baseWeight = 1100;
  } else if (s.includes('diplo')) {
    baseWeight = 950;
  } else if (s.includes('t_rex') || s.includes('giga')) {
    baseWeight = 900;
  } else if (s.includes('spino')) {
    baseWeight = 850;
  } else if (s.includes('anky')) {
    baseWeight = 800;
  } else if (s.includes('doedi')) {
    baseWeight = 750;
  } else if (s.includes('stego')) {
    baseWeight = 650;
  } else if (s.includes('trike') || s.includes('triceratops')) {
    baseWeight = 550;
  } else if (s.includes('carno')) {
    baseWeight = 450;
  } else if (s.includes('parasaur')) {
    baseWeight = 380;
  } else if (s.includes('raptor')) {
    baseWeight = 220;
  } else if (s.includes('ptera')) {
    baseWeight = 190;
  } else if (s.includes('dodo')) {
    baseWeight = 60;
  }

  return Math.round(baseWeight + level * (baseWeight * 0.012));
}

export function createTamedCompanionFromDino(
  speciesId: string,
  level: number,
  lat: number,
  lng: number,
  customName?: string,
  cryopodItemId?: string
): TamedCompanion {
  const config = ARK_ISLAND_DINOSAURS[speciesId] || ARK_ISLAND_DINOSAURS.parasaur;
  const specialty = getDinoHarvestSpecialty(speciesId);
  const maxW = getDinoMaxWeight(speciesId, level);
  const maxHp = Math.round(config.baseHp * (1 + (level - 1) * 0.08));

  return {
    id: `companion_${speciesId}_${Date.now()}`,
    speciesId,
    customName: customName || config.name,
    level,
    gender: Math.random() > 0.5 ? 'male' : 'female',
    hp: maxHp,
    maxHp,
    stamina: 150 + level * 8,
    maxStamina: 150 + level * 8,
    lat,
    lng,
    targetLat: lat,
    targetLng: lng,
    altitude: 0,
    heading: 0,
    currentSpeed: 0,
    command: 'follow',
    stance: 'neutral',
    targetNodeId: null,
    targetNodeName: null,
    maxWeight: maxW,
    currentWeight: 0,
    inventory: [],
    isEncumbered: false,
    harvestSpecialty: specialty,
    cryopodItemId: cryopodItemId || `cryopod_${speciesId}_${Date.now()}`,
    isSummoned: true,
    tamedAt: Date.now(),
    primaryColor: config.primaryColor,
    secondaryColor: config.secondaryColor,
    accentColor: config.accentColor,
  };
}

export interface CompanionHarvestYield {
  items: Array<{ itemId: string; quantity: number }>;
  xp: number;
  message: string;
}

export function generateCompanionHarvest(
  specialty: CompanionHarvestSpecialty,
  level: number
): CompanionHarvestYield {
  const results: Array<{ itemId: string; quantity: number }> = [];
  const levelBonus = Math.floor(level / 20);

  if (specialty === 'foliage_wood') {
    const woodQty = Math.floor(Math.random() * 4) + 3 + levelBonus;
    const fiberQty = Math.floor(Math.random() * 6) + 4 + levelBonus;
    const herbQty = Math.floor(Math.random() * 3) + 2;

    results.push({ itemId: 'wood_oak', quantity: woodQty });
    results.push({ itemId: 'fiber_primitive', quantity: fiberQty });
    results.push({ itemId: 'herb_marigold', quantity: herbQty });

    return {
      items: results,
      xp: 45 + level * 2,
      message: `🪵 Coletou Madeiras (${woodQty}x), Fibras (${fiberQty}x) e Frutas (${herbQty}x)!`,
    };
  }

  if (specialty === 'minerals_metal') {
    const ironQty = Math.floor(Math.random() * 3) + 2 + levelBonus;
    const copperQty = Math.floor(Math.random() * 4) + 3 + levelBonus;
    const obsidianQty = Math.random() > 0.65 ? Math.floor(Math.random() * 2) + 1 : 0;

    results.push({ itemId: 'ore_iron', quantity: ironQty });
    results.push({ itemId: 'ore_copper', quantity: copperQty });
    if (obsidianQty > 0) {
      results.push({ itemId: 'ore_obsidian', quantity: obsidianQty });
    }

    return {
      items: results,
      xp: 60 + level * 3,
      message: `⛏️ Garimpou Ferro (${ironQty}x), Cobre (${copperQty}x)${
        obsidianQty ? ` e Obsidiana (${obsidianQty}x)` : ''
      }!`,
    };
  }

  if (specialty === 'hunting_meat') {
    const meatQty = Math.floor(Math.random() * 5) + 4 + levelBonus;
    const hideQty = Math.floor(Math.random() * 4) + 3 + levelBonus;
    const boneQty = Math.floor(Math.random() * 3) + 2;
    const primeQty = Math.random() > 0.7 ? 1 : 0;

    results.push({ itemId: 'raw_meat', quantity: meatQty });
    results.push({ itemId: 'hide', quantity: hideQty });
    results.push({ itemId: 'bone', quantity: boneQty });
    if (primeQty > 0) {
      results.push({ itemId: 'raw_prime_meat', quantity: primeQty });
    }

    return {
      items: results,
      xp: 55 + level * 3,
      message: `🥩 Extraiu Carne Crua (${meatQty}x), Couro (${hideQty}x) e Ossos (${boneQty}x)${
        primeQty ? ' + Carne Nobre (1x)!' : '!'
      }`,
    };
  }

  // Aerial / Scout
  const fishQty = Math.floor(Math.random() * 4) + 3 + levelBonus;
  const pearlQty = Math.random() > 0.6 ? 1 : 0;
  const herbQty = Math.floor(Math.random() * 4) + 2;

  results.push({ itemId: 'raw_salmon', quantity: fishQty });
  results.push({ itemId: 'herb_marigold', quantity: herbQty });
  if (pearlQty > 0) {
    results.push({ itemId: 'black_pearl', quantity: pearlQty });
  }

  return {
    items: results,
    xp: 50 + level * 2,
    message: `🦅 Coletou Peixes Frescos (${fishQty}x), Ervas (${herbQty}x)${
      pearlQty ? ' e Pérola Negra (1x)!' : '!'
    }`,
  };
}
