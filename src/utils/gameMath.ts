import { BiomeType, SkillType } from '../types/game';

// OSRS Classic XP Formula (1 to 99)
export function getXpForLevel(level: number): number {
  if (level <= 1) return 0;
  let total = 0;
  for (let l = 1; l < level; l++) {
    total += Math.floor(l + 300 * Math.pow(2, l / 7.0));
  }
  return Math.floor(total / 4);
}

// Get level from XP
export function getLevelFromXp(xp: number): number {
  for (let lvl = 1; lvl <= 99; lvl++) {
    if (getXpForLevel(lvl + 1) > xp) {
      return lvl;
    }
  }
  return 99;
}

// Calculate progress percentage to next level
export function getLevelProgress(xp: number): { currentLevel: number; nextLevel: number; currentXpInLevel: number; neededXpForNext: number; percentage: number } {
  const currentLevel = getLevelFromXp(xp);
  if (currentLevel >= 99) {
    return {
      currentLevel: 99,
      nextLevel: 99,
      currentXpInLevel: 0,
      neededXpForNext: 0,
      percentage: 100,
    };
  }
  const currentLevelXp = getXpForLevel(currentLevel);
  const nextLevelXp = getXpForLevel(currentLevel + 1);
  const currentXpInLevel = xp - currentLevelXp;
  const neededXpForNext = nextLevelXp - currentLevelXp;
  const percentage = Math.min(100, Math.max(0, Math.floor((currentXpInLevel / neededXpForNext) * 100)));

  return {
    currentLevel,
    nextLevel: currentLevel + 1,
    currentXpInLevel,
    neededXpForNext,
    percentage,
  };
}

// Calculate Total Level & Combat Level
export function calculateCombatLevel(skills: Record<SkillType, { level: number }>): number {
  const combat = skills.combat?.level || 1;
  const smithing = skills.smithing?.level || 1;
  const alchemy = skills.alchemy?.level || 1;
  const hunting = skills.hunting?.level || 1;
  
  // OSRS-like weighted calculation
  const base = combat * 0.7 + (smithing + alchemy + hunting) * 0.1;
  return Math.max(3, Math.min(126, Math.floor(base)));
}

export function calculateTotalLevel(skills: Record<SkillType, { level: number }>): number {
  return Object.values(skills).reduce((acc, curr) => acc + curr.level, 0);
}

// Haversine Distance in meters
export function getDistanceMeters(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371e3; // metres
  const φ1 = (lat1 * Math.PI) / 180;
  const φ2 = (lat2 * Math.PI) / 180;
  const Δφ = ((lat2 - lat1) * Math.PI) / 180;
  const Δλ = ((lon2 - lon1) * Math.PI) / 180;

  const a =
    Math.sin(Δφ / 2) * Math.sin(Δφ / 2) +
    Math.cos(φ1) * Math.cos(φ2) * Math.sin(Δλ / 2) * Math.sin(Δλ / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

  return Math.round(R * c);
}

// Pseudo-Random number generator with string/coord seed
export function pseudoRandom(seed: number): number {
  const x = Math.sin(seed++) * 10000;
  return x - Math.floor(x);
}

// Biome Voronoi / Perlin-like spatial resolution
export function getBiomeAtLocation(lat: number, lng: number): BiomeType {
  // Scale coordinates to create distinct large regional biomes (~2km to 5km regions)
  // Broad regions: keeping this low prevents a short walk from abruptly recoloring
  // the entire world as if day had turned into night.
  const scale = 45;
  const n1 = Math.sin(lat * scale * 0.7 + lng * scale * 0.3);
  const n2 = Math.cos(lat * scale * 0.4 - lng * scale * 0.8);
  const combined = (n1 + n2 + 2) / 4; // 0 to 1

  if (combined < 0.18) return 'primeval_forest';
  if (combined < 0.33) return 'redwood_highlands';
  if (combined < 0.48) return 'volcanic_crags';
  if (combined < 0.62) return 'coastal_shallows';
  if (combined < 0.76) return 'swamp_marsh';
  if (combined < 0.90) return 'tundra_peaks';
  return 'ancient_ruins';
}

// Format numbers (e.g. 1.2M, 45.3K, etc.)
export function formatGold(num: number): string {
  if (num >= 10000000) return `${(num / 1000000).toFixed(1)}M`;
  if (num >= 100000) return `${(num / 1000).toFixed(0)}K`;
  if (num >= 1000) return `${(num / 1000).toFixed(1)}K`;
  return num.toLocaleString();
}
