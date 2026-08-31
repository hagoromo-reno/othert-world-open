export type SkillType =
  | 'woodcutting'
  | 'mining'
  | 'fishing'
  | 'foraging'
  | 'hunting'
  | 'smithing'
  | 'crafting'
  | 'cooking'
  | 'alchemy'
  | 'combat'
  | 'stealth';

export type BiomeType =
  | 'primeval_forest'
  | 'redwood_highlands'
  | 'volcanic_crags'
  | 'coastal_shallows'
  | 'swamp_marsh'
  | 'tundra_peaks'
  | 'ancient_ruins';

export type ItemRarity = 'common' | 'uncommon' | 'rare' | 'epic' | 'legendary' | 'mythic';

export type ItemCategory =
  | 'resource'
  | 'tool'
  | 'weapon'
  | 'armor'
  | 'consumable'
  | 'relic'
  | 'material';

export interface GameItem {
  id: string;
  name: string;
  description: string;
  category: ItemCategory;
  rarity: ItemRarity;
  icon: string; // Lucide icon name or emoji
  value: number; // Base gold value
  stackable: boolean;
  equipSlot?: 'weapon' | 'shield' | 'helmet' | 'chest' | 'legs' | 'boots' | 'ring' | 'tool';
  stats?: {
    attack?: number;
    defense?: number;
    speed?: number;
    staminaMax?: number;
    healthMax?: number;
    gatheringBonus?: number;
  };
  effects?: {
    heal?: number;
    stamina?: number;
    buff?: string;
    duration?: number;
  };
  levelReq?: {
    skill: SkillType;
    level: number;
  };
}

export interface InventorySlot {
  item: GameItem;
  quantity: number;
}

export interface Equipment {
  weapon?: GameItem;
  shield?: GameItem;
  helmet?: GameItem;
  chest?: GameItem;
  legs?: GameItem;
  boots?: GameItem;
  ring?: GameItem;
  tool?: GameItem;
}

export interface ResourceNode {
  id: string;
  name: string;
  type: SkillType;
  biome: BiomeType;
  levelReq: number;
  lat: number;
  lng: number;
  rarity: ItemRarity;
  icon: string;
  maxHealth: number;
  currentHealth: number;
  respawnTimeMs: number;
  lastDepletedAt?: number;
  isDepleted: boolean;
  drops: Array<{
    itemId: string;
    minQty: number;
    maxQty: number;
    chance: number; // 0 to 1
  }>;
  xpReward: number;
  respawnTimer?: number;
}

export interface CraftingRecipe {
  id: string;
  name: string;
  skill: SkillType;
  levelReq: number;
  xpReward: number;
  outputItemId: string;
  outputQuantity: number;
  craftTimeSec: number;
  ingredients: Array<{
    itemId: string;
    quantity: number;
  }>;
  description: string;
  category: string;
}

export interface DungeonBoss {
  id: string;
  name: string;
  title: string;
  level: number;
  biome: BiomeType;
  maxHp: number;
  hp: number;
  attack: number;
  defense: number;
  xpReward: number;
  icon: string;
  abilities: Array<{
    name: string;
    damage: number;
    description: string;
    cooldownTurns: number;
  }>;
  lootTable: Array<{
    itemId: string;
    chance: number;
    minQty: number;
    maxQty: number;
  }>;
}

export interface Dungeon {
  id: string;
  name: string;
  description: string;
  biome: BiomeType;
  minLevel: number;
  lat: number;
  lng: number;
  roomsCount: number;
  boss: DungeonBoss;
  reputationAward: number;
  recommendedGear: string;
  isTradePost?: boolean;
  rating?: number;
  tradeItems?: Array<{ itemId: string; name: string; price: number; stock: number; category: string }>;
  isCleared?: boolean;
}

export interface MarketListing {
  id: string;
  sellerId: string;
  sellerName: string;
  sellerAvatar?: string;
  itemId: string;
  pricePerUnit: number;
  quantity: number;
  initialQuantity: number;
  createdAt: number;
  expiresAt: number;
  status: 'active' | 'sold' | 'cancelled';
}

export interface PlayerStats {
  nodesGathered: number;
  itemsCrafted: number;
  dungeonsCleared: number;
  monstersSlain: number;
  goldEarnedFromTrades: number;
  distanceWalkedMeters: number;
}

export type HairStyleType = 'short' | 'spiky' | 'long' | 'braids' | 'ponytail' | 'helmet' | 'bald';
export type ArmorStyleType = 'cloth' | 'leather' | 'chainmail' | 'iron_plate' | 'dragon_armor';
export type HeldToolType = 'none' | 'pickaxe' | 'axe' | 'sword' | 'staff' | 'fishing_rod';

export interface CharacterAppearance {
  gender: 'adventurer' | 'warrior' | 'mage' | 'rogue';
  skinColor: string; // hex
  hairStyle: HairStyleType;
  hairColor: string; // hex
  shirtColor: string; // hex
  pantsColor: string; // hex
  armorStyle: ArmorStyleType;
  hasCape: boolean;
  capeColor: string; // hex
  hasBackpack: boolean;
  backpackColor: string; // hex
  heldTool: HeldToolType;
  headgear: 'none' | 'crown' | 'bandana' | 'horns' | 'hood';
  scale: number; // 0.8 to 1.2
}

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  avatarUrl: string;
  isGoogleAuth: boolean;
  createdAt: number;
  title: string;
  gold: number;
  hp: number;
  maxHp: number;
  stamina: number;
  maxStamina: number;
  skills: Record<SkillType, { xp: number; level: number }>;
  inventory: InventorySlot[];
  equipment: Equipment;
  stats: PlayerStats;
  appearance?: CharacterAppearance;
  location: {
    lat: number;
    lng: number;
    accuracy?: number;
    heading?: number;
  };
  activeDungeonState?: {
    dungeonId: string;
    currentRoom: number;
    playerHp: number;
    playerStamina: number;
    bossHp: number;
    turn: number;
    combatLog: string[];
    isCompleted: boolean;
  } | null;
  unlockedWaypoints: Array<{
    id: string;
    name: string;
    lat: number;
    lng: number;
    biome: BiomeType;
  }>;
  lastGatherTimestamp?: number;
}

export interface BiomeInfo {
  type: BiomeType;
  name: string;
  description: string;
  color: string;
  bgGradient: string;
  accentColor: string;
  primaryResources: string[];
  climate: string;
  dangerLevel: number; // 1-5 stars
  ambientSoundType: string;
}

export interface GameChatMessage {
  id: string;
  timestamp: number;
  text: string;
  sender?: string;
  category: 'game' | 'combat' | 'taming' | 'level_up' | 'loot' | 'companion' | 'player';
}

export type ConstructionMaterial = 'wood' | 'stone';
export type ConstructionPieceType = 'foundation' | 'pillar' | 'block' | 'beam';

export interface ConstructionBlock {
  id: string;
  ownerId: string;
  lat: number;
  lng: number;
  gridX: number;
  gridZ: number;
  level: number;
  material: ConstructionMaterial;
  pieceType?: ConstructionPieceType;
  rotation?: 0 | 90;
  placedAt: number;
}

export interface OnlinePlayer {
  playerId: string;
  username: string;
  email?: string;
  avatarUrl: string;
  combatLevel: number;
  lat: number;
  lng: number;
  heading: number;
  appearance?: CharacterAppearance;
  updatedAt: number;
  isMoving?: boolean;
  inDuelWith?: string;
  duelHp?: number;
  duelMaxHp?: number;
}

export interface DuelSession {
  targetPlayerId: string;
  targetUsername: string;
  status: 'pending_outgoing' | 'pending_incoming' | 'active' | 'finished';
  myHp: number;
  myMaxHp: number;
  opponentHp: number;
  opponentMaxHp: number;
  startedAt?: number;
  winnerId?: string;
}

export interface TradeSession {
  targetPlayerId: string;
  targetUsername: string;
  status: 'pending_incoming' | 'pending_outgoing' | 'active' | 'completed' | 'cancelled';
  myItems: InventorySlot[];
  myGold: number;
  myConfirmed: boolean;
  opponentItems: InventorySlot[];
  opponentGold: number;
  opponentConfirmed: boolean;
}

export interface PartyMember {
  playerId: string;
  username: string;
  avatarUrl: string;
  combatLevel: number;
  lat: number;
  lng: number;
  isLeader: boolean;
}

