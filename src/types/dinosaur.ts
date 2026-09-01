import { BiomeType } from './game';

export type DinoDiet = 'herbivore' | 'carnivore' | 'omnivore' | 'piscivore';

export type DinoTemperament =
  | 'passive'       // Flees or ignores (Dodo, Parasaur, Carbonemys)
  | 'skittish'      // Flees rapidly on approach (Parasaur, Megaloceros)
  | 'defensive'     // Attacks back when provoked, protects herd (Trike, Stego, Anky, Bronto)
  | 'territorial'   // Attacks if player gets close (Therizino, Mammoth, Carno)
  | 'aggressive'    // Attacks on sight (T-Rex, Spino, Raptor, Dilo, Giga)
  | 'pack_hunter';  // Hunts in coordinated groups with alpha buffs (Raptor, Direwolf, Allo)

export type DinoSocialStructure = 'solo' | 'pair' | 'pack' | 'herd' | 'flock' | 'swarm';

export type DinoHabitat =
  | 'forest'
  | 'grassland'
  | 'waterway'
  | 'mountain'
  | 'swamp'
  | 'tundra'
  | 'beach'
  | 'desert'
  | 'sky';

export type DinosaurLifeStage = 'adult' | 'mature' | 'veteran' | 'elder';

export type DinoArchetype =
  | 'theropod_large'    // T-Rex, Giga, Spino, Carno, Allo
  | 'theropod_small'    // Raptor, Dilo, Compy, Baryonyx
  | 'sauropod'          // Bronto, Diplodocus, Titanosaur
  | 'ceratopsian'       // Triceratops, Pachyrhino
  | 'thyreophoran'      // Stegosaurus, Ankylosaurus, Doedicurus
  | 'hadrosaur'         // Parasaurolophus, Iguanodon, Pachy
  | 'avian_small'       // Dodo
  | 'croc_reptile'      // Sarcosuchus, Titanoboa, Carbonemys
  | 'pterosaur'         // Pteranodon, Quetzalcoatlus, Dimorphodon
  | 'mammalian';        // Mammoth, Direwolf, Sabertooth, Megaloceros, Woolly Rhino

export type DinoAIState =
  | 'grazing'
  | 'migrating'
  | 'patrolling'
  | 'hunting'
  | 'stalking'
  | 'attacking'
  | 'fleeing'
  | 'defending_herd'
  | 'roaring'
  | 'resting'
  | 'sleeping'
  | 'dead'
  | 'flying'
  | 'swimming'
  | 'tamed_following';

export interface DinoSpeciesConfig {
  id: string;
  name: string;
  scientificName: string;
  archetype: DinoArchetype;
  diet: DinoDiet;
  temperament: DinoTemperament;
  socialStructure: DinoSocialStructure;
  habitats: DinoHabitat[];
  baseHp: number;
  baseAttack: number;
  baseDefense: number;
  baseSpeed: number; // m/s
  sprintSpeed: number;
  isRideable?: boolean;
  saddleLevelReq?: number;
  scale: number;
  scaleVariation: number; // e.g. 0.15 = +/-15%
  primaryColor: string;
  secondaryColor: string;
  bellyColor: string;
  accentColor: string;
  eyeColor: string;
  roarsound: string;
  aggroRadius: number; // meters
  fleeHealthThreshold: number; // 0 to 1
  tamingFood: string[];
  torporThreshold: number;
  baseXp: number;
  drops: Array<{
    itemId: string;
    itemName: string;
    minQty: number;
    maxQty: number;
    chance: number;
  }>;
  dossier: {
    period: string;
    dietStr: string;
    temperamentStr: string;
    wildBehavior: string;
    tamingNotes: string;
    utility: string;
    quote: string;
  };
}

export interface DinoHerd {
  id: string;
  speciesId: string;
  leaderId: string;
  memberIds: string[];
  targetLat: number;
  targetLng: number;
  state: DinoAIState;
  formationType: 'v_formation' | 'cluster' | 'line' | 'defensive_ring';
  migratingTowardsOsmType?: string;
  lastTargetChange: number;
}

export interface LiveDinosaur {
  id: string;
  speciesId: string;
  name: string;
  level: number;
  gender: 'male' | 'female';
  scale: number;
  
  // Real Geographic Coordinates
  lat: number;
  lng: number;
  targetLat: number;
  targetLng: number;
  altitude: number; // 0 for ground, > 0 for flyers
  heading: number; // radians or degrees (0 = north)
  currentSpeed: number;
  
  // Vitals
  hp: number;
  maxHp: number;
  stamina: number;
  maxStamina: number;
  torpor: number;
  maxTorpor: number;
  isUnconscious: boolean;
  isDead?: boolean;
  deadAt?: number;
  isHarvested?: boolean;
  
  // Social & AI State
  state: DinoAIState;
  stateTimer: number;
  herdId?: string;
  isHerdLeader?: boolean;
  partnerId?: string; // Mate ID for paired species (couples)
  socialRole?: 'solo' | 'couple_male' | 'couple_female' | 'herd_leader' | 'herd_member' | 'pack_leader' | 'pack_member';
  targetEntityId?: string; // Player or other dino ID
  huntingTargetId?: string; // Target prey being actively hunted
  targetPlayerId?: string; // Target player being actively hunted
  huntStartTime?: number; // Timestamp when current hunt pursuit began
  fleeingFromId?: string; // Predator causing panic
  fightsToTheDeath?: boolean; // Berserk or apex predators that never retreat
  lastDamageTaken?: number; // Recent damage received for floating damage indicators
  lastRoarTime: number;
  lastAttackTime: number;
  spawnTime: number;
  birthLevel?: number;
  serverBornAt?: number;
  lastLevelUpAt?: number;
  maxLevelReachedAt?: number;
  recycleAt?: number;
  lifeStage?: DinosaurLifeStage;
  
  // Taming System (ARK Style: Food Inventory, Hunger & Torpor Decay)
  isTamed: boolean;
  tameProgress: number; // 0 to 100
  tamerId?: string;
  customName?: string;
  hunger?: number; // 0 to maxHunger (e.g. 1000)
  maxHunger?: number;
  tamingInventory?: Array<{ itemId: string; itemName: string; icon: string; quantity: number }>;
  torporDrainRate?: number; // per second
  
  // Visual variations
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  
  // Habitat & Snapping
  currentBiome: BiomeType;
  snappedToFeature?: string;
}

export type CompanionCommand = 'follow' | 'stay' | 'harvest' | 'guard';
export type CompanionStance = 'passive' | 'neutral' | 'aggressive';
export type CompanionHarvestSpecialty = 'foliage_wood' | 'minerals_metal' | 'hunting_meat' | 'scout_aerial';
export type CompanionActionState = 'idle' | 'moving_to_target' | 'gathering' | 'returning_to_player';

export interface CompanionInventoryItem {
  itemId: string;
  itemName: string;
  itemIcon: string;
  quantity: number;
  unitWeight: number;
}

export interface TamedCompanion {
  id: string;
  speciesId: string;
  customName: string;
  level: number;
  gender: 'male' | 'female';
  hp: number;
  maxHp: number;
  stamina: number;
  maxStamina: number;
  
  // Real coordinates & motion
  lat: number;
  lng: number;
  targetLat: number;
  targetLng: number;
  altitude: number;
  heading: number;
  currentSpeed: number;
  
  // Tactical Command & Action State
  command: CompanionCommand;
  stance: CompanionStance;
  actionState?: CompanionActionState;
  actionProgress?: number; // 0 to 100
  targetNodeId?: string | null;
  targetNodeName?: string | null;
  targetNodeLat?: number | null;
  targetNodeLng?: number | null;
  harvestReachMeters?: number; // Size-based gathering reach (e.g. Bronto 25m, Rex 18m, Raptor 8m)
  
  // Weight & Inventory Capacity
  maxWeight: number; // in kg (e.g. Bronto 1400kg, Anky 850kg, Rex 950kg, Raptor 220kg)
  currentWeight: number;
  inventory: CompanionInventoryItem[];
  isEncumbered: boolean; // true when currentWeight >= maxWeight
  
  // Gathering Specialization
  harvestSpecialty: CompanionHarvestSpecialty;
  
  // Riding & Mount System
  isRideable: boolean;
  isMounted?: boolean;
  rideSpeedMultiplier?: number; // Speed scaling when mounted
  
  // Cryopod reference
  cryopodItemId: string;
  isSummoned: boolean;
  tamedAt: number;
  
  // Visuals
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
}

export interface DinoInteractionResult {
  type: 'damage' | 'tame_progress' | 'tamed' | 'knockout' | 'flee' | 'killed';
  damageDealt?: number;
  torporDealt?: number;
  message: string;
  drops?: Array<{ itemId: string; itemName: string; quantity: number }>;
  xpGained?: number;
}

