import React, { createContext, useContext, useEffect, useState, useCallback, useRef } from 'react';
import confetti from 'canvas-confetti';
import {
  BiomeType,
  CraftingRecipe,
  Dungeon,
  Equipment,
  GameItem,
  InventorySlot,
  MarketListing,
  ResourceNode,
  SkillType,
  UserProfile,
  CharacterAppearance,
} from '../types/game';
import {
  calculateCombatLevel,
  calculateTotalLevel,
  getDistanceMeters,
  getLevelFromXp,
  getXpForLevel,
  getBiomeAtLocation,
} from '../utils/gameMath';
import { sound } from '../utils/audioSynth';
import {
  CRAFTING_RECIPES,
  INITIAL_MARKET_LISTINGS,
  ITEMS_DATABASE,
} from '../data/gameData';
import { DEFAULT_CHARACTER_APPEARANCE } from '../data/characterPresets';
import { generateLocalWorldNodes } from '../utils/worldGenerator';
import { fetchMapFeatures } from '../utils/osmMapService';

interface LevelUpNotification {
  skill: SkillType;
  newLevel: number;
  unlockedFeatures: string[];
}

interface GameContextType {
  user: UserProfile | null;
  currentBiome: BiomeType;
  nodes: ResourceNode[];
  dungeons: Dungeon[];
  marketListings: MarketListing[];
  selectedNode: ResourceNode | null;
  selectedDungeon: Dungeon | null;
  activeDungeon: Dungeon | null;
  activeDungeonTurn: number;
  dungeonCombatLog: string[];
  isGathering: boolean;
  gatheringProgress: number;
  gatheringNodeId: string | null;
  activeGatheringNode: ResourceNode | null;
  isGpsActive: boolean;
  gpsAccuracy: number | null;
  realGpsCoord: { lat: number; lng: number } | null;
  hasMovedVirtually: boolean;
  isJoystickEnabled: boolean;
  isMuted: boolean;
  levelUpModal: LevelUpNotification | null;
  notificationMsg: string | null;
  viewMode: '3d' | 'map';
  isCustomizerOpen: boolean;
  
  // Actions
  loginWithGoogle: (email?: string, name?: string) => void;
  logout: () => void;
  toggleMute: () => void;
  toggleJoystick: () => void;
  setViewMode: (mode: '3d' | 'map') => void;
  setIsCustomizerOpen: (open: boolean) => void;
  updateCharacterAppearance: (appearance: CharacterAppearance) => void;
  movePlayerByDelta: (deltaLat: number, deltaLng: number) => void;
  returnToGps: () => void;
  teleportToBiome: (biome: BiomeType) => void;
  selectNode: (node: ResourceNode | null) => void;
  selectDungeon: (dungeon: Dungeon | null) => void;
  startGathering: (node: ResourceNode) => void;
  cancelGathering: () => void;
  craftItem: (recipe: CraftingRecipe, quantity?: number) => boolean;
  equipItem: (item: GameItem) => void;
  unequipSlot: (slot: keyof Equipment) => void;
  useConsumable: (item: GameItem) => void;
  discardItem: (itemId: string, quantity: number) => void;
  
  // Dungeon Actions
  enterDungeon: (dungeon: Dungeon) => void;
  dungeonAction: (actionType: 'attack' | 'special' | 'defend' | 'potion' | 'flee') => void;
  exitDungeon: () => void;
  
  // Market Actions
  buyMarketListing: (listingId: string, quantity: number) => boolean;
  createMarketListing: (itemId: string, quantity: number, pricePerUnit: number) => boolean;
  cancelMarketListing: (listingId: string) => void;
  
  closeLevelUpModal: () => void;
  showToast: (msg: string) => void;

  // Community State and Actions
  communityDiscoveries: any[];
  boardMessages: any[];
  activeRaids: any[];
  shareDiscovery: (name: string, type: string) => Promise<void>;
  postBoardMessage: (message: string) => Promise<void>;
  startRaid: (dungeonId: string, dungeonName: string, dungeonLat: number, dungeonLng: number) => Promise<void>;
  joinRaid: (raidId: string) => Promise<void>;
  refreshCommunityData: () => Promise<void>;
}

const STORAGE_KEY = 'aethelgard_player_save_v1';
const MARKET_STORAGE_KEY = 'aethelgard_market_save_v1';

const DEFAULT_INITIAL_SKILLS: Record<SkillType, { xp: number; level: number }> = {
  woodcutting: { xp: 0, level: 1 },
  mining: { xp: 0, level: 1 },
  fishing: { xp: 0, level: 1 },
  foraging: { xp: 0, level: 1 },
  hunting: { xp: 0, level: 1 },
  smithing: { xp: 0, level: 1 },
  crafting: { xp: 0, level: 1 },
  cooking: { xp: 0, level: 1 },
  alchemy: { xp: 0, level: 1 },
  combat: { xp: 0, level: 1 },
};

const GameContext = createContext<GameContextType | null>(null);

export const GameProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  // Player state
  const [user, setUser] = useState<UserProfile | null>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        return JSON.parse(saved);
      }
    } catch (e) {
      console.error('Failed to load player save:', e);
    }
    return null;
  });

  // Market state
  const [marketListings, setMarketListings] = useState<MarketListing[]>(() => {
    try {
      const saved = localStorage.getItem(MARKET_STORAGE_KEY);
      if (saved) return JSON.parse(saved);
    } catch {
      // fallback
    }
    return INITIAL_MARKET_LISTINGS;
  });

  // World state
  const [nodes, setNodes] = useState<ResourceNode[]>([]);
  const [dungeons, setDungeons] = useState<Dungeon[]>([]);
  const [currentBiome, setCurrentBiome] = useState<BiomeType>('primeval_forest');
  
  // UI & Selection state
  const [selectedNode, setSelectedNode] = useState<ResourceNode | null>(null);
  const [selectedDungeon, setSelectedDungeon] = useState<Dungeon | null>(null);
  const [activeDungeon, setActiveDungeon] = useState<Dungeon | null>(null);
  const [activeDungeonTurn, setActiveDungeonTurn] = useState<number>(1);
  const [dungeonCombatLog, setDungeonCombatLog] = useState<string[]>([]);
  
  // Gathering loop state
  const [isGathering, setIsGathering] = useState<boolean>(false);
  const [gatheringProgress, setGatheringProgress] = useState<number>(0);
  const [gatheringNodeId, setGatheringNodeId] = useState<string | null>(null);
  const gatherTimerRef = useRef<NodeJS.Timeout | null>(null);

  // Settings
  const [isGpsActive, setIsGpsActive] = useState<boolean>(false);
  const [gpsAccuracy, setGpsAccuracy] = useState<number | null>(null);
  const [realGpsCoord, setRealGpsCoord] = useState<{ lat: number; lng: number } | null>(null);
  const [hasMovedVirtually, setHasMovedVirtually] = useState<boolean>(false);
  const hasMovedVirtuallyRef = useRef(false);
  useEffect(() => {
    hasMovedVirtuallyRef.current = hasMovedVirtually;
  }, [hasMovedVirtually]);
  const [isJoystickEnabled, setIsJoystickEnabled] = useState<boolean>(true);
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [viewMode, setViewMode] = useState<'3d' | 'map'>('3d');
  const [isCustomizerOpen, setIsCustomizerOpen] = useState<boolean>(false);

  const activeGatheringNode = nodes.find((n) => n.id === gatheringNodeId) || null;

  const updateCharacterAppearance = useCallback((app: CharacterAppearance) => {
    setUser((prev) => (prev ? { ...prev, appearance: app } : null));
  }, []);

  // Feedback notifications
  const [levelUpModal, setLevelUpModal] = useState<LevelUpNotification | null>(null);
  const [notificationMsg, setNotificationMsg] = useState<string | null>(null);
  const toastTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  const showToast = useCallback((msg: string) => {
    setNotificationMsg(msg);
    if (toastTimeoutRef.current) clearTimeout(toastTimeoutRef.current);
    toastTimeoutRef.current = setTimeout(() => {
      setNotificationMsg(null);
    }, 3200);
  }, []);

  // Community Client State & Hooks
  const [communityDiscoveries, setCommunityDiscoveries] = useState<any[]>([]);
  const [boardMessages, setBoardMessages] = useState<any[]>([]);
  const [activeRaids, setActiveRaids] = useState<any[]>([]);

  const refreshCommunityData = useCallback(async () => {
    if (!user) return;
    const { lat, lng } = user.location;
    try {
      const [discRes, boardRes, raidsRes] = await Promise.all([
        fetch(`/api/community/discoveries?lat=${lat}&lng=${lng}`),
        fetch(`/api/community/board?lat=${lat}&lng=${lng}`),
        fetch(`/api/community/raids?lat=${lat}&lng=${lng}`)
      ]);
      if (discRes.ok) {
        const d = await discRes.json();
        setCommunityDiscoveries(d);
      }
      if (boardRes.ok) {
        const b = await boardRes.json();
        setBoardMessages(b);
      }
      if (raidsRes.ok) {
        const r = await raidsRes.json();
        setActiveRaids(r);
      }
    } catch (err) {
      console.warn('[Community Context] Error loading community state:', err);
    }
  }, [user?.location.lat, user?.location.lng]);

  useEffect(() => {
    refreshCommunityData();
    const interval = setInterval(refreshCommunityData, 35000);
    return () => clearInterval(interval);
  }, [refreshCommunityData]);

  const shareDiscovery = useCallback(async (name: string, type: string) => {
    if (!user) return;
    const { lat, lng } = user.location;
    try {
      const res = await fetch('/api/community/discoveries', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, type, lat, lng, reporter: user.name }),
      });
      if (res.ok) {
        showToast(`📍 Compartilhado: ${name}!`);
        refreshCommunityData();
      }
    } catch (e) {
      console.error(e);
    }
  }, [user, refreshCommunityData, showToast]);

  const postBoardMessage = useCallback(async (message: string) => {
    if (!user) return;
    const { lat, lng } = user.location;
    try {
      const res = await fetch('/api/community/board', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: user.name, message, lat, lng }),
      });
      if (res.ok) {
        showToast('💬 Dica fixada no Mural de Avisos!');
        refreshCommunityData();
      }
    } catch (e) {
      console.error(e);
    }
  }, [user, refreshCommunityData, showToast]);

  const startRaid = useCallback(async (dungeonId: string, dungeonName: string, dungeonLat: number, dungeonLng: number) => {
    if (!user) return;
    try {
      const res = await fetch('/api/community/raids', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ dungeonId, dungeonName, lat: dungeonLat, lng: dungeonLng, creator: user.name }),
      });
      if (res.ok) {
        showToast('⚔️ Chamada de Rally iniciada! Guerreiros convocados!');
        refreshCommunityData();
      }
    } catch (e) {
      console.error(e);
    }
  }, [user, refreshCommunityData, showToast]);

  const joinRaid = useCallback(async (raidId: string) => {
    try {
      const res = await fetch(`/api/community/raids/${raidId}/join`, {
        method: 'POST',
      });
      if (res.ok) {
        showToast('🤝 Você se juntou ao grupo de ataque cooperativo!');
        refreshCommunityData();
      }
    } catch (e) {
      console.error(e);
    }
  }, [refreshCommunityData, showToast]);

  // Save player state changes
  useEffect(() => {
    if (user) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(user));
    }
  }, [user]);

  // Save market listings
  useEffect(() => {
    localStorage.setItem(MARKET_STORAGE_KEY, JSON.stringify(marketListings));
  }, [marketListings]);

  // Keep track of the last coordinates where world nodes were generated
  const lastWorldGenCoordRef = useRef<{ lat: number; lng: number }>({ lat: 0, lng: 0 });

  // Regenerate world only when user location shifts significantly (> 200m) or initial load
  useEffect(() => {
    if (!user) return;
    const { lat, lng } = user.location;
    
    const distMoved = getDistanceMeters(
      lastWorldGenCoordRef.current.lat,
      lastWorldGenCoordRef.current.lng,
      lat,
      lng
    );

    // If already generated and moved less than 200m, keep objects completely stable
    if (lastWorldGenCoordRef.current.lat !== 0 && distMoved < 200) {
      return;
    }

    lastWorldGenCoordRef.current = { lat, lng };
    let isCancelled = false;
    const calculatedBiome = getBiomeAtLocation(lat, lng);

    fetchMapFeatures(lat, lng, 380, calculatedBiome)
      .then((features) => {
        if (isCancelled) return;
        const { nodes: newNodes, dungeons: newDungeons, currentBiome: newBiome } = generateLocalWorldNodes(lat, lng, 450, features);
        setNodes(newNodes);
        setDungeons(newDungeons);
        setCurrentBiome(newBiome);
      })
      .catch((err) => {
        console.warn('Failed to fetch features for node snapping, falling back to procedural:', err);
        if (isCancelled) return;
        const { nodes: newNodes, dungeons: newDungeons, currentBiome: newBiome } = generateLocalWorldNodes(lat, lng, 450);
        setNodes(newNodes);
        setDungeons(newDungeons);
        setCurrentBiome(newBiome);
      });

    return () => {
      isCancelled = true;
    };
  }, [user?.location.lat, user?.location.lng]);

  // Real Geolocation Tracking
  useEffect(() => {
    if (!navigator.geolocation) return;

    let watchId: number;

    const onGeoSuccess = (pos: GeolocationPosition) => {
      setIsGpsActive(true);
      setGpsAccuracy(Math.round(pos.coords.accuracy));
      
      const geoLat = pos.coords.latitude;
      const geoLng = pos.coords.longitude;
      
      setRealGpsCoord({ lat: geoLat, lng: geoLng });

      setUser((prev) => {
        if (!prev) return prev;
        
        // If user is actively moving virtually, do NOT teleport back!
        if (hasMovedVirtuallyRef.current) {
          return prev;
        }

        const dist = getDistanceMeters(prev.location.lat, prev.location.lng, geoLat, geoLng);
        return {
          ...prev,
          location: {
            lat: geoLat,
            lng: geoLng,
            accuracy: pos.coords.accuracy,
            heading: pos.coords.heading || prev.location.heading || 0,
          },
          stats: {
            ...prev.stats,
            distanceWalkedMeters: prev.stats.distanceWalkedMeters + (dist > 2 && dist < 1000 ? dist : 0),
          },
        };
      });
    };

    const onGeoError = (err: GeolocationPositionError) => {
      console.warn('Geolocation access fallback to virtual map:', err.message);
      setIsGpsActive(false);
    };

    try {
      watchId = navigator.geolocation.watchPosition(onGeoSuccess, onGeoError, {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 2000,
      });
    } catch {
      setIsGpsActive(false);
    }

    return () => {
      if (watchId) navigator.geolocation.clearWatch(watchId);
    };
  }, []);

  // Regenerate stamina & health gradually
  useEffect(() => {
    if (!user) return;
    const interval = setInterval(() => {
      setUser((prev) => {
        if (!prev) return null;
        let changed = false;
        let newStamina = prev.stamina;
        let newHp = prev.hp;

        if (prev.stamina < prev.maxStamina) {
          newStamina = Math.min(prev.maxStamina, prev.stamina + 2);
          changed = true;
        }
        if (prev.hp < prev.maxHp && !activeDungeon) {
          newHp = Math.min(prev.maxHp, prev.hp + 1);
          changed = true;
        }

        if (!changed) return prev;
        return { ...prev, stamina: newStamina, hp: newHp };
      });
    }, 2500);

    return () => clearInterval(interval);
  }, [user?.maxHp, user?.maxStamina, activeDungeon]);

  // Login handler
  const loginWithGoogle = useCallback((email?: string, name?: string) => {
    const defaultEmail = email || 'aventureiro.arcano@gmail.com';
    const defaultName = name || 'Valdorion o Desbravador';
    const avatar = `https://api.dicebear.com/7.x/adventurer/svg?seed=${encodeURIComponent(defaultName)}&backgroundColor=b6e3f4,c0aede,d1d4f9`;

    // Default coordinates: São Paulo (Ibirapuera Park / Primeval area) or User Location
    const initialLat = -23.5874;
    const initialLng = -46.6576;

    const newUser: UserProfile = {
      uid: 'usr_' + Math.random().toString(36).substring(2, 9),
      email: defaultEmail,
      displayName: defaultName,
      avatarUrl: avatar,
      isGoogleAuth: true,
      createdAt: Date.now(),
      title: 'Desbravador das Eras',
      gold: 500,
      hp: 120,
      maxHp: 120,
      stamina: 100,
      maxStamina: 100,
      skills: DEFAULT_INITIAL_SKILLS,
      inventory: [
        { item: ITEMS_DATABASE.tool_bronze_pick, quantity: 1 },
        { item: ITEMS_DATABASE.weapon_bronze_sword, quantity: 1 },
        { item: ITEMS_DATABASE.food_cooked_trout, quantity: 5 },
        { item: ITEMS_DATABASE.potion_healing, quantity: 2 },
      ],
      equipment: {
        weapon: ITEMS_DATABASE.weapon_bronze_sword,
        tool: ITEMS_DATABASE.tool_bronze_pick,
        chest: ITEMS_DATABASE.armor_leather_tunic,
      },
      stats: {
        nodesGathered: 0,
        itemsCrafted: 0,
        dungeonsCleared: 0,
        monstersSlain: 0,
        goldEarnedFromTrades: 0,
        distanceWalkedMeters: 0,
      },
      location: {
        lat: initialLat,
        lng: initialLng,
        accuracy: 10,
        heading: 0,
      },
      appearance: DEFAULT_CHARACTER_APPEARANCE,
      unlockedWaypoints: [],
    };

    setUser(newUser);
    sound.playLevelUp();
    showToast(`Bem-vindo a Aethelgard, ${defaultName}!`);
  }, [showToast]);

  const logout = useCallback(() => {
    setUser(null);
    localStorage.removeItem(STORAGE_KEY);
    showToast('Sessão encerrada.');
  }, [showToast]);

  const toggleMute = useCallback(() => {
    setIsMuted((prev) => {
      const next = !prev;
      sound.setMuted(next);
      return next;
    });
  }, []);

  const toggleJoystick = useCallback(() => {
    setIsJoystickEnabled((prev) => !prev);
  }, []);

  // Move player via virtual joystick
  const movePlayerByDelta = useCallback((deltaLat: number, deltaLng: number) => {
    setHasMovedVirtually(true);
    setUser((prev) => {
      if (!prev) return null;
      const newLat = prev.location.lat + deltaLat;
      const newLng = prev.location.lng + deltaLng;
      const dist = getDistanceMeters(prev.location.lat, prev.location.lng, newLat, newLng);

      return {
        ...prev,
        location: {
          ...prev.location,
          lat: newLat,
          lng: newLng,
        },
        stats: {
          ...prev.stats,
          distanceWalkedMeters: prev.stats.distanceWalkedMeters + dist,
        },
      };
    });
  }, []);

  // Return character to real physical GPS coordinate position
  const returnToGps = useCallback(() => {
    if (realGpsCoord) {
      setUser((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          location: {
            ...prev.location,
            lat: realGpsCoord.lat,
            lng: realGpsCoord.lng,
          },
        };
      });
      setHasMovedVirtually(false);
      showToast('Retornando ao GPS real...');
    } else {
      showToast('Aguardando sinal do GPS para retornar.');
    }
  }, [realGpsCoord, showToast]);

  // Teleport to Biome coordinate presets
  const teleportToBiome = useCallback((biome: BiomeType) => {
    const biomeCoords: Record<BiomeType, { lat: number; lng: number }> = {
      primeval_forest: { lat: -23.5874, lng: -46.6576 },
      redwood_highlands: { lat: -23.5980, lng: -46.6430 },
      volcanic_crags: { lat: -23.5700, lng: -46.6700 },
      coastal_shallows: { lat: -23.6100, lng: -46.6800 },
      swamp_marsh: { lat: -23.5600, lng: -46.6300 },
      tundra_peaks: { lat: -23.5500, lng: -46.6900 },
      ancient_ruins: { lat: -23.6200, lng: -46.6200 },
    };

    const target = biomeCoords[biome] || biomeCoords.primeval_forest;
    setUser((prev) => {
      if (!prev) return null;
      return {
        ...prev,
        location: {
          ...prev.location,
          lat: target.lat,
          lng: target.lng,
        },
      };
    });
    sound.playVictory();
    showToast(`Teleportado para o Bioma: ${biome}`);
  }, [showToast]);

  // Award XP and handle level up calculations
  const awardXp = useCallback((skill: SkillType, amount: number) => {
    setUser((prev) => {
      if (!prev) return null;
      const currentSkill = prev.skills[skill] || { xp: 0, level: 1 };
      const newXp = currentSkill.xp + amount;
      const oldLevel = currentSkill.level;
      const newLevel = getLevelFromXp(newXp);

      const updatedSkills = {
        ...prev.skills,
        [skill]: {
          xp: newXp,
          level: newLevel,
        },
      };

      if (newLevel > oldLevel) {
        // Level up event!
        sound.playLevelUp();
        confetti({
          particleCount: 80,
          spread: 70,
          origin: { y: 0.6 },
          colors: ['#f59e0b', '#fbbf24', '#22c55e', '#38bdf8'],
        });

        setLevelUpModal({
          skill,
          newLevel,
          unlockedFeatures: [
            `Nível ${newLevel} atingido em ${skill.toUpperCase()}!`,
            'Novas receitas de criação e nós de coleta habilitados.',
            'Eficiência aprimorada e mais resistência a fadiga.',
          ],
        });
      }

      return {
        ...prev,
        skills: updatedSkills,
      };
    });
  }, []);

  // Add Item to Inventory
  const addItemToInventory = useCallback((item: GameItem, quantity: number) => {
    setUser((prev) => {
      if (!prev) return null;
      const inv = [...prev.inventory];
      
      if (item.stackable) {
        const existingIdx = inv.findIndex((slot) => slot.item.id === item.id);
        if (existingIdx >= 0) {
          inv[existingIdx] = {
            ...inv[existingIdx],
            quantity: inv[existingIdx].quantity + quantity,
          };
        } else {
          inv.push({ item, quantity });
        }
      } else {
        for (let i = 0; i < quantity; i++) {
          inv.push({ item, quantity: 1 });
        }
      }

      return { ...prev, inventory: inv };
    });
  }, []);

  // Remove Item from Inventory
  const removeItemFromInventory = useCallback((itemId: string, quantity: number): boolean => {
    let success = false;
    setUser((prev) => {
      if (!prev) return null;
      const inv = [...prev.inventory];
      const idx = inv.findIndex((s) => s.item.id === itemId);

      if (idx < 0) return prev;
      if (inv[idx].quantity < quantity) return prev;

      if (inv[idx].quantity === quantity) {
        inv.splice(idx, 1);
      } else {
        inv[idx] = {
          ...inv[idx],
          quantity: inv[idx].quantity - quantity,
        };
      }

      success = true;
      return { ...prev, inventory: inv };
    });
    return success;
  }, []);

  // Gathering Engine
  const startGathering = useCallback((node: ResourceNode) => {
    if (!user) return;
    
    // Check range
    const dist = getDistanceMeters(user.location.lat, user.location.lng, node.lat, node.lng);
    if (dist > 75) {
      showToast(`Muito longe! Aproxime-se do nó (${dist}m de distância, máximo 75m).`);
      return;
    }

    // Check level req
    const userSkill = user.skills[node.type]?.level || 1;
    if (userSkill < node.levelReq) {
      showToast(`Nível insuficiente! Requer ${node.type.toUpperCase()} nível ${node.levelReq}.`);
      return;
    }

    // Check stamina
    if (user.stamina < 8) {
      showToast('Sem Stamina! Descanse ou consuma um Elixir/Comida.');
      return;
    }

    // Cancel existing
    if (gatherTimerRef.current) clearInterval(gatherTimerRef.current);

    setIsGathering(true);
    setGatheringNodeId(node.id);
    setGatheringProgress(0);

    // Play initial sound
    if (node.type === 'woodcutting') sound.playChop();
    else if (node.type === 'mining') sound.playMine();
    else if (node.type === 'fishing') sound.playFish();
    else sound.playForage();

    const duration = 2400; // 2.4s gather time
    const intervalTime = 100;
    let elapsed = 0;

    gatherTimerRef.current = setInterval(() => {
      elapsed += intervalTime;
      const progress = Math.min(100, Math.floor((elapsed / duration) * 100));
      setGatheringProgress(progress);

      if (elapsed >= duration) {
        clearInterval(gatherTimerRef.current!);
        setIsGathering(false);
        setGatheringProgress(0);
        setGatheringNodeId(null);

        // Deduct stamina
        setUser((prev) => (prev ? { ...prev, stamina: Math.max(0, prev.stamina - 8) } : null));

        // Generate drops
        let dropsSummary: string[] = [];
        node.drops.forEach((d) => {
          if (Math.random() <= d.chance) {
            const qty = Math.floor(Math.random() * (d.maxQty - d.minQty + 1)) + d.minQty;
            const item = ITEMS_DATABASE[d.itemId];
            if (item && qty > 0) {
              addItemToInventory(item, qty);
              dropsSummary.push(`${qty}x ${item.name}`);
            }
          }
        });

        // Award XP & stats
        awardXp(node.type, node.xpReward);
        setUser((prev) =>
          prev
            ? {
                ...prev,
                stats: {
                  ...prev.stats,
                  nodesGathered: prev.stats.nodesGathered + 1,
                },
              }
            : null
        );

        sound.playCoins();
        showToast(`Coletado com sucesso! +${node.xpReward} XP [${dropsSummary.join(', ')}]`);
      }
    }, intervalTime);
  }, [user, showToast, addItemToInventory, awardXp]);

  const cancelGathering = useCallback(() => {
    if (gatherTimerRef.current) clearInterval(gatherTimerRef.current);
    setIsGathering(false);
    setGatheringProgress(0);
    setGatheringNodeId(null);
  }, []);

  // Crafting System
  const craftItem = useCallback((recipe: CraftingRecipe, quantity: number = 1): boolean => {
    if (!user) return false;

    // Check level req
    const userLevel = user.skills[recipe.skill]?.level || 1;
    if (userLevel < recipe.levelReq) {
      showToast(`Nível de ${recipe.skill.toUpperCase()} ${recipe.levelReq} necessário!`);
      return false;
    }

    // Check ingredients
    for (const ing of recipe.ingredients) {
      const requiredTotal = ing.quantity * quantity;
      const available = user.inventory.find((s) => s.item.id === ing.itemId)?.quantity || 0;
      if (available < requiredTotal) {
        const itemInfo = ITEMS_DATABASE[ing.itemId];
        showToast(`Ingredientes insuficientes! Faltam ${requiredTotal - available}x ${itemInfo?.name || ing.itemId}.`);
        return false;
      }
    }

    // Deduct ingredients
    for (const ing of recipe.ingredients) {
      removeItemFromInventory(ing.itemId, ing.quantity * quantity);
    }

    // Add crafted output
    const outputItem = ITEMS_DATABASE[recipe.outputItemId];
    if (outputItem) {
      addItemToInventory(outputItem, recipe.outputQuantity * quantity);
    }

    // Award XP
    awardXp(recipe.skill, recipe.xpReward * quantity);

    if (recipe.skill === 'smithing') sound.playSmithing();
    else if (recipe.skill === 'cooking') sound.playCook();
    else sound.playCoins();

    setUser((prev) =>
      prev
        ? {
            ...prev,
            stats: {
              ...prev.stats,
              itemsCrafted: prev.stats.itemsCrafted + quantity,
            },
          }
        : null
    );

    showToast(`Criado com sucesso: ${quantity * recipe.outputQuantity}x ${outputItem?.name}! (+${recipe.xpReward * quantity} XP)`);
    return true;
  }, [user, showToast, removeItemFromInventory, addItemToInventory, awardXp]);

  // Equip Item
  const equipItem = useCallback((item: GameItem) => {
    if (!user || !item.equipSlot) return;

    // Check level requirement
    if (item.levelReq) {
      const userLevel = user.skills[item.levelReq.skill]?.level || 1;
      if (userLevel < item.levelReq.level) {
        showToast(`Requer ${item.levelReq.skill.toUpperCase()} nível ${item.levelReq.level} para equipar.`);
        return;
      }
    }

    setUser((prev) => {
      if (!prev) return null;
      const currentEquipped = prev.equipment[item.equipSlot!];
      const inv = [...prev.inventory];

      // Remove 1 unit of item from inventory
      const idx = inv.findIndex((s) => s.item.id === item.id);
      if (idx >= 0) {
        if (inv[idx].quantity === 1) inv.splice(idx, 1);
        else inv[idx] = { ...inv[idx], quantity: inv[idx].quantity - 1 };
      }

      // Return currently equipped item to inventory if exists
      if (currentEquipped) {
        inv.push({ item: currentEquipped, quantity: 1 });
      }

      const updatedEquipment = {
        ...prev.equipment,
        [item.equipSlot!]: item,
      };

      // Recalculate max HP & Max Stamina bonuses
      let bonusHp = 0;
      let bonusStamina = 0;
      (Object.values(updatedEquipment) as (GameItem | undefined)[]).forEach((eq) => {
        if (eq?.stats?.healthMax) bonusHp += eq.stats.healthMax;
        if (eq?.stats?.staminaMax) bonusStamina += eq.stats.staminaMax;
      });

      return {
        ...prev,
        inventory: inv,
        equipment: updatedEquipment,
        maxHp: 120 + bonusHp,
        maxStamina: 100 + bonusStamina,
      };
    });

    sound.playSmithing();
    showToast(`Equipado: ${item.name}!`);
  }, [user, showToast]);

  // Unequip Slot
  const unequipSlot = useCallback((slot: keyof Equipment) => {
    if (!user) return;
    const item = user.equipment[slot];
    if (!item) return;

    setUser((prev) => {
      if (!prev) return null;
      const updatedEquipment = { ...prev.equipment, [slot]: undefined };
      const inv = [...prev.inventory, { item, quantity: 1 }];

      return {
        ...prev,
        inventory: inv,
        equipment: updatedEquipment,
      };
    });

    showToast(`Desequipado: ${item.name}.`);
  }, [user, showToast]);

  // Consumable (Food / Potions)
  const useConsumable = useCallback((item: GameItem) => {
    if (!user || item.category !== 'consumable') return;

    let healed = 0;
    let staminaRestored = 0;

    if (item.effects?.heal) {
      healed = item.effects.heal;
    }
    if (item.effects?.stamina) {
      staminaRestored = item.effects.stamina;
    }

    removeItemFromInventory(item.id, 1);

    setUser((prev) => {
      if (!prev) return null;
      return {
        ...prev,
        hp: Math.min(prev.maxHp, prev.hp + healed),
        stamina: Math.min(prev.maxStamina, prev.stamina + staminaRestored),
      };
    });

    sound.playCook();
    showToast(`Consumido ${item.name}: +${healed} HP, +${staminaRestored} Stamina!`);
  }, [user, removeItemFromInventory, showToast]);

  const discardItem = useCallback((itemId: string, quantity: number) => {
    removeItemFromInventory(itemId, quantity);
    showToast(`Itens descartados.`);
  }, [removeItemFromInventory, showToast]);

  // Enter Dungeon
  const enterDungeon = useCallback((dungeon: Dungeon) => {
    if (!user) return;
    setActiveDungeon(dungeon);
    setActiveDungeonTurn(1);

    const activeRaidForDungeon = activeRaids.find(
      (r) => r.dungeonId === dungeon.id && r.isActive
    );
    const raidParticipants = activeRaidForDungeon ? activeRaidForDungeon.participantsCount : 1;
    const initialLogs = [
      `Você adentrou a ${dungeon.name}!`,
      `O ar é denso de energia mística. O guardião ${dungeon.boss.name} (Nível ${dungeon.boss.level}) surge das sombras!`,
    ];
    if (raidParticipants > 1) {
      initialLogs.push(
        `🤝 FORÇA COOPERATIVA ATIVA: +${(raidParticipants - 1) * 10}% de bônus de combate concedidos por ${raidParticipants} aventureiros de Aethelgard unidos!`
      );
    }
    setDungeonCombatLog(initialLogs);
    sound.playMonsterHit();
  }, [user, activeRaids]);

  // Dungeon Turn Combat Action
  const dungeonAction = useCallback((actionType: 'attack' | 'special' | 'defend' | 'potion' | 'flee') => {
    if (!activeDungeon || !user) return;

    if (actionType === 'flee') {
      setActiveDungeon(null);
      setDungeonCombatLog([]);
      showToast('Você escapou da dungeon em segurança.');
      return;
    }

    let playerDamage = 0;
    let playerDefenseBonus = 0;
    const logs: string[] = [];

    const activeRaidForDungeon = activeRaids.find(
      (r) => r.dungeonId === activeDungeon.id && r.isActive
    );
    const raidParticipants = activeRaidForDungeon ? activeRaidForDungeon.participantsCount : 1;
    const raidMultiplier = 1 + (raidParticipants - 1) * 0.10;

    // Calculate player gear attack/defense
    let totalAtk = 10 + (user.skills.combat?.level || 1) * 3;
    let totalDef = 5;

    (Object.values(user.equipment) as (GameItem | undefined)[]).forEach((eq) => {
      if (eq?.stats?.attack) totalAtk += eq.stats.attack;
      if (eq?.stats?.defense) totalDef += eq.stats.defense;
    });

    if (raidParticipants > 1) {
      totalAtk = Math.round(totalAtk * raidMultiplier);
      totalDef = Math.round(totalDef * raidMultiplier);
    }

    if (actionType === 'attack') {
      sound.playSlash();
      playerDamage = Math.floor(totalAtk * (0.85 + Math.random() * 0.35));
      logs.push(`⚔️ Você desfere um golpe certeiro causando ${playerDamage} de dano!`);
    } else if (actionType === 'special') {
      if (user.stamina < 25) {
        showToast('Stamina insuficiente para Golpe Especial (requer 25)!');
        return;
      }
      sound.playSlash();
      setUser((prev) => (prev ? { ...prev, stamina: prev.stamina - 25 } : null));
      playerDamage = Math.floor(totalAtk * 1.9 + 15);
      logs.push(`⚡ GOLPE ESPECIAL ANCESTRAL! Causou estrondosos ${playerDamage} de dano crítico!`);
    } else if (actionType === 'defend') {
      playerDefenseBonus = 25;
      logs.push(`🛡️ Você ergue seu escudo em postura defensiva (Defesa aumentada neste turno).`);
    } else if (actionType === 'potion') {
      const pot = user.inventory.find((s) => s.item.id === 'potion_healing');
      if (!pot) {
        showToast('Você não possui Poções de Cura na mochila!');
        return;
      }
      useConsumable(pot.item);
      logs.push(`🧪 Você bebeu uma Poção de Cura no calor da batalha!`);
    }

    const nextBossHp = Math.max(0, activeDungeon.boss.hp - playerDamage);
    activeDungeon.boss.hp = nextBossHp;

    // Check Boss Defeat
    if (nextBossHp <= 0) {
      sound.playVictory();
      confetti({ particleCount: 120, spread: 80 });
      logs.push(`🏆 VITÓRIA! O ${activeDungeon.boss.name} foi derrotado!`);

      // Roll dungeon loot
      activeDungeon.boss.lootTable.forEach((loot) => {
        if (Math.random() <= loot.chance) {
          const qty = Math.floor(Math.random() * (loot.maxQty - loot.minQty + 1)) + loot.minQty;
          const item = ITEMS_DATABASE[loot.itemId];
          if (item && qty > 0) {
            addItemToInventory(item, qty);
            logs.push(`🎁 Recompensa Rara: ${qty}x ${item.name}`);
          }
        }
      });

      awardXp('combat', activeDungeon.boss.xpReward);
      setUser((prev) =>
        prev
          ? {
              ...prev,
              stats: {
                ...prev.stats,
                dungeonsCleared: prev.stats.dungeonsCleared + 1,
                monstersSlain: prev.stats.monstersSlain + 1,
              },
            }
          : null
      );

      setDungeonCombatLog((prev) => [...logs, ...prev]);
      setTimeout(() => {
        setActiveDungeon(null);
        showToast(`Dungeon Concluída! +${activeDungeon.boss.xpReward} Combat XP.`);
      }, 3500);
      return;
    }

    // Boss Turn Counter-Attack
    let bossDamage = Math.max(4, Math.floor(activeDungeon.boss.attack * (0.8 + Math.random() * 0.4) - (totalDef + playerDefenseBonus) * 0.4));
    
    // Boss ability roll
    if (activeDungeonTurn % 3 === 0 && activeDungeon.boss.abilities.length > 0) {
      const ability = activeDungeon.boss.abilities[0];
      bossDamage = Math.floor(ability.damage - (totalDef + playerDefenseBonus) * 0.3);
      logs.push(`🔥 ${activeDungeon.boss.name} usou [${ability.name}]! Infligiu ${bossDamage} de dano devastador!`);
    } else {
      logs.push(`💥 ${activeDungeon.boss.name} contra-atacou causando ${bossDamage} de dano.`);
    }

    sound.playMonsterHit();
    const nextPlayerHp = Math.max(0, user.hp - bossDamage);

    setUser((prev) => (prev ? { ...prev, hp: nextPlayerHp } : null));
    setActiveDungeonTurn((prev) => prev + 1);
    setDungeonCombatLog((prev) => [...logs, ...prev]);

    if (nextPlayerHp <= 0) {
      sound.playMonsterHit();
      showToast('Você sucumbiu aos ferimentos na dungeon! Retornando ao acampamento seguro...');
      setTimeout(() => {
        setActiveDungeon(null);
        setUser((prev) => (prev ? { ...prev, hp: 40, stamina: 30 } : null));
      }, 2500);
    }
  }, [activeDungeon, user, showToast, addItemToInventory, awardXp, useConsumable, activeDungeonTurn]);

  const exitDungeon = useCallback(() => {
    setActiveDungeon(null);
    setDungeonCombatLog([]);
  }, []);

  // Global Market Actions (Grand Exchange)
  const buyMarketListing = useCallback((listingId: string, quantity: number): boolean => {
    if (!user) return false;
    const listing = marketListings.find((l) => l.id === listingId);
    if (!listing || listing.status !== 'active') {
      showToast('Oferta não está mais disponível.');
      return false;
    }

    const actualQty = Math.min(quantity, listing.quantity);
    const totalPrice = listing.pricePerUnit * actualQty;

    if (user.gold < totalPrice) {
      showToast(`Ouro insuficiente! Necessário ${totalPrice} GP (Você tem: ${user.gold} GP).`);
      return false;
    }

    const item = ITEMS_DATABASE[listing.itemId];
    if (!item) return false;

    // Deduct gold & Add item
    setUser((prev) => (prev ? { ...prev, gold: prev.gold - totalPrice } : null));
    addItemToInventory(item, actualQty);

    // Update listing
    setMarketListings((prev) =>
      prev
        .map((l) => {
          if (l.id === listingId) {
            const rem = l.quantity - actualQty;
            return {
              ...l,
              quantity: rem,
              status: (rem <= 0 ? 'sold' : 'active') as 'sold' | 'active',
            };
          }
          return l;
        })
        .filter((l) => l.status === 'active')
    );

    sound.playCoins();
    showToast(`Comprado: ${actualQty}x ${item.name} por ${totalPrice} GP!`);
    return true;
  }, [user, marketListings, addItemToInventory, showToast]);

  const createMarketListing = useCallback((itemId: string, quantity: number, pricePerUnit: number): boolean => {
    if (!user) return false;
    if (quantity <= 0 || pricePerUnit <= 0) {
      showToast('Preço e quantidade devem ser maiores que zero.');
      return false;
    }

    const available = user.inventory.find((s) => s.item.id === itemId)?.quantity || 0;
    if (available < quantity) {
      showToast('Quantidade indisponível no inventário.');
      return false;
    }

    const item = ITEMS_DATABASE[itemId];
    if (!item) return false;

    // Remove from player inventory
    removeItemFromInventory(itemId, quantity);

    const newListing: MarketListing = {
      id: 'listing_' + Math.random().toString(36).substring(2, 9),
      sellerId: user.uid,
      sellerName: user.displayName,
      sellerAvatar: user.avatarUrl,
      itemId,
      pricePerUnit,
      quantity,
      initialQuantity: quantity,
      createdAt: Date.now(),
      expiresAt: Date.now() + 86400000 * 3, // 3 days
      status: 'active',
    };

    setMarketListings((prev) => [newListing, ...prev]);
    sound.playCoins();
    showToast(`Oferta publicada no Mercado Global: ${quantity}x ${item.name} por ${pricePerUnit} GP cada!`);
    return true;
  }, [user, removeItemFromInventory, showToast]);

  const cancelMarketListing = useCallback((listingId: string) => {
    const listing = marketListings.find((l) => l.id === listingId);
    if (!listing) return;

    const item = ITEMS_DATABASE[listing.itemId];
    if (item && listing.quantity > 0) {
      addItemToInventory(item, listing.quantity);
    }

    setMarketListings((prev) => prev.filter((l) => l.id !== listingId));
    showToast('Oferta cancelada e itens devolvidos à sua mochila.');
  }, [marketListings, addItemToInventory, showToast]);

  const selectNode = useCallback((node: ResourceNode | null) => setSelectedNode(node), []);
  const selectDungeon = useCallback((dung: Dungeon | null) => setSelectedDungeon(dung), []);
  const closeLevelUpModal = useCallback(() => setLevelUpModal(null), []);

  return (
    <GameContext.Provider
      value={{
        user,
        currentBiome,
        nodes,
        dungeons,
        marketListings,
        selectedNode,
        selectedDungeon,
        activeDungeon,
        activeDungeonTurn,
        dungeonCombatLog,
        isGathering,
        gatheringProgress,
        gatheringNodeId,
        activeGatheringNode,
        isGpsActive,
        gpsAccuracy,
        realGpsCoord,
        hasMovedVirtually,
        isJoystickEnabled,
        isMuted,
        levelUpModal,
        notificationMsg,
        viewMode,
        isCustomizerOpen,
        loginWithGoogle,
        logout,
        toggleMute,
        toggleJoystick,
        setViewMode,
        setIsCustomizerOpen,
        updateCharacterAppearance,
        movePlayerByDelta,
        returnToGps,
        teleportToBiome,
        selectNode,
        selectDungeon,
        startGathering,
        cancelGathering,
        craftItem,
        equipItem,
        unequipSlot,
        useConsumable,
        discardItem,
        enterDungeon,
        dungeonAction,
        exitDungeon,
        buyMarketListing,
        createMarketListing,
        cancelMarketListing,
        closeLevelUpModal,
        showToast,
        communityDiscoveries,
        boardMessages,
        activeRaids,
        shareDiscovery,
        postBoardMessage,
        startRaid,
        joinRaid,
        refreshCommunityData,
      }}
    >
      {children}
    </GameContext.Provider>
  );
};

export const useGame = () => {
  const ctx = useContext(GameContext);
  if (!ctx) throw new Error('useGame must be used within a GameProvider');
  return ctx;
};
