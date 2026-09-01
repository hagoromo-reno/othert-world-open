import React, { createContext, useContext, useEffect, useState, useCallback, useRef } from 'react';
import confetti from 'canvas-confetti';
import {
  BiomeType,
  CraftingRecipe,
  Dungeon,
  Equipment,
  GameItem,
  GameChatMessage,
  InventorySlot,
  MarketListing,
  ResourceNode,
  SkillType,
  UserProfile,
  CharacterAppearance,
  ConstructionBlock,
  ConstructionMaterial,
  ConstructionPieceType,
  OnlinePlayer,
  DuelSession,
  TradeSession,
  PartyMember,
} from '../types/game';
import { MapFeatureSet } from '../types/map3d';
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
  SKILLS_CONFIG,
} from '../data/gameData';
import { DEFAULT_CHARACTER_APPEARANCE } from '../data/characterPresets';
import { generateLocalWorldNodes } from '../utils/worldGenerator';
import { fetchMapFeatures } from '../utils/osmMapService';
import {
  LiveDinosaur,
  DinoHerd,
  TamedCompanion,
  CompanionCommand,
  CompanionStance,
} from '../types/dinosaur';
import { ARK_ISLAND_DINOSAURS } from '../data/arkDinosaurDatabase';
import { getDinoHarvestReach } from '../utils/companionService';
// Dinosaur AI is now server-authoritative (no client-side simulation)
import {
  createTamedCompanionFromDino,
  generateCompanionHarvest,
  calculateCompanionInventoryWeight,
  getItemUnitWeight,
} from '../utils/companionService';
import {
  isConstructionOnRoad,
  isInsideClosedConstruction,
  isPositionBlockedByConstruction,
  snapConstructionPosition,
  hasConstructionSupport,
  CONSTRUCTION_BLOCK_SIZE_METERS,
  pruneUnsupportedConstruction,
  hasRequiredHeightReinforcement,
  CONSTRUCTION_MAX_HEIGHT_BLOCKS,
} from '../utils/constructionSystem';

interface LevelUpNotification {
  skill: SkillType;
  newLevel: number;
  unlockedFeatures: string[];
}

interface ConstructionPlacementPreview {
  lat: number;
  lng: number;
  gridX: number;
  gridZ: number;
  level: number;
  valid: boolean;
  reason?: string;
  pieceType: ConstructionPieceType;
  rotation: 0 | 90;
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

  // Minecraft-style construction
  constructionBlocks: ConstructionBlock[];
  worldFeatures: MapFeatureSet | null;
  syncWorldFeatures: (features: MapFeatureSet) => void;
  previewConstructionBlock: (lat: number, lng: number, level?: number, pieceType?: ConstructionPieceType, rotation?: 0 | 90) => ConstructionPlacementPreview;
  placeConstructionBlock: (lat: number, lng: number, level?: number, material?: ConstructionMaterial, pieceType?: ConstructionPieceType, rotation?: 0 | 90) => boolean;
  removeConstructionBlock: (blockId: string) => void;
  clearOwnConstruction: () => void;
  isPlayerSheltered: boolean;

  // Stealth & Respawn Invisibility State
  isStealthActive: boolean;
  respawnInvisibilityRemaining: number;
  isRespawnModalOpen: boolean;
  toggleStealth: () => void;
  respawnPlayer: (respawnType?: 'current' | 'camp') => void;
  cancelInvisibility: () => void;

  // Dinosaur Living World State & Actions
  dinos: LiveDinosaur[];
  herds: DinoHerd[];
  selectedDino: LiveDinosaur | null;
  isDossierOpen: boolean;
  dossierSpeciesId: string;
  selectDino: (dino: LiveDinosaur | null) => void;
  openDossier: (speciesId?: string) => void;
  closeDossier: () => void;
  attackDino: (dinoId: string) => void;
  tranquilizeDino: (dinoId: string) => void;
  tameDino: (dinoId: string) => void;
  harvestDinoCarcass: (dinoId: string) => void;
  
  // Active Party & Dinosaur Companion
  activeCompanion: TamedCompanion | null;
  isCompanionModalOpen: boolean;
  setIsCompanionModalOpen: (open: boolean) => void;
  summonCompanion: (cryopodItemId?: string) => void;
  recallCompanion: () => void;
  setCompanionCommand: (command: CompanionCommand) => void;
  setCompanionStance: (stance: CompanionStance) => void;
  feedCompanion: () => void;
  renameCompanion: (newName: string) => void;
  mountCompanion: () => void;
  dismountCompanion: () => void;

  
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
  
  chatLogs: import('../types/game').GameChatMessage[];
  addChatMessage: (msg: Omit<import('../types/game').GameChatMessage, 'id' | 'timestamp'>) => void;
  
  // Taming Helpers
  addFoodToTaming: (dinoId: string, itemId: string, quantity?: number) => void;
  addNarcoticToTaming: (dinoId: string, itemId: string, quantity?: number) => void;
  sendCompanionToHarvest: (node: ResourceNode) => void;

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
  nearbyPlayers: OnlinePlayer[];
  selectedPlayer: OnlinePlayer | null;
  selectPlayer: (player: OnlinePlayer | null) => void;
  duelSession: DuelSession | null;
  startDuelChallenge: (targetPlayerId: string) => void;
  respondToDuel: (accepted: boolean) => void;
  attackInDuel: () => void;
  forfeitDuel: () => void;
  party: PartyMember[];
  inviteToParty: (targetPlayerId: string) => void;
  respondToParty: (accepted: boolean) => void;
  leaveParty: () => void;
  tradeSession: TradeSession | null;
  startTrade: (targetPlayerId: string) => void;
  respondToTrade: (accepted: boolean) => void;
  addItemToTrade: (item: GameItem, quantity: number) => void;
  confirmTrade: () => void;
  cancelTrade: () => void;
  sendPlayerEmote: (emote: string) => void;
  sendChatMessageRealtime: (text: string, category?: string, targetPlayerId?: string) => void;
  registerAccount: (params: {
    username: string;
    email: string;
    password: string;
    repeatPassword: string;
    selectedClass?: string;
  }) => Promise<{ success: boolean; error?: string }>;
  loginAccount: (identifier: string, password: string) => Promise<{ success: boolean; error?: string }>;
  isLocationModalOpen: boolean;
  setIsLocationModalOpen: (open: boolean) => void;
  resolveUserInitialLocation: (coords: { lat: number; lng: number; source: 'gps' | 'ip' }) => void;
}

const STORAGE_KEY = 'aethelgard_player_save_v1';
const MARKET_STORAGE_KEY = 'aethelgard_market_save_v1';
const CONSTRUCTION_STORAGE_KEY = 'aethelgard_construction_save_v1';
const CONSTRUCTION_GRID_VERSION_KEY = 'aethelgard_construction_grid_v2';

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
  stealth: { xp: 0, level: 1 },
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
  const [worldFeatures, setWorldFeatures] = useState<MapFeatureSet | null>(null);
  const [constructionBlocks, setConstructionBlocks] = useState<ConstructionBlock[]>(() => {
    try {
      const saved = localStorage.getItem(CONSTRUCTION_STORAGE_KEY);
      const parsed: ConstructionBlock[] = saved ? JSON.parse(saved) : [];
      if (parsed.length > 0 && !localStorage.getItem(CONSTRUCTION_GRID_VERSION_KEY)) {
        const origin = parsed[0];
        const metersPerLng = 111320 * Math.cos((origin.lat * Math.PI) / 180);
        localStorage.setItem(CONSTRUCTION_GRID_VERSION_KEY, '2');
        return parsed.map((block) => ({
          ...block,
          lat: origin.lat + ((block.gridZ - origin.gridZ) * CONSTRUCTION_BLOCK_SIZE_METERS) / 111000,
          lng: origin.lng + ((block.gridX - origin.gridX) * CONSTRUCTION_BLOCK_SIZE_METERS) / metersPerLng,
        }));
      }
      return parsed;
    } catch {
      return [];
    }
  });
  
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
  const AUTH_TOKEN_KEY = 'aethelgard_auth_token_v1';
  const [authToken, setAuthToken] = useState<string | null>(() => localStorage.getItem(AUTH_TOKEN_KEY));
  const [nearbyPlayers, setNearbyPlayers] = useState<OnlinePlayer[]>([]);
  const [selectedPlayer, setSelectedPlayer] = useState<OnlinePlayer | null>(null);
  const [duelSession, setDuelSession] = useState<DuelSession | null>(null);
  const [party, setParty] = useState<PartyMember[]>([]);
  const [tradeSession, setTradeSession] = useState<TradeSession | null>(null);
  const [isLocationModalOpen, setIsLocationModalOpen] = useState<boolean>(false);
  const userRef = useRef<UserProfile | null>(user);
  userRef.current = user;

  const socketRef = useRef<WebSocket | null>(null);
  const lastWsMoveSentRef = useRef<number>(0);
  const idleWsTimerRef = useRef<NodeJS.Timeout | null>(null);

  const sendWsMessage = useCallback((payload: any) => {
    if (socketRef.current?.readyState === WebSocket.OPEN) {
      socketRef.current.send(JSON.stringify(payload));
    }
  }, []);

  // Auto-authenticate with server session token on startup
  useEffect(() => {
    const token = localStorage.getItem(AUTH_TOKEN_KEY);
    if (!token) return;
    fetch('/api/auth/me', {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data && data.success && data.user) {
          setUser((current) => {
            // Anti-rollback: retain existing player location if valid
            if (current?.location && Number.isFinite(current.location.lat) && Number.isFinite(current.location.lng)) {
              return {
                ...data.user,
                location: current.location,
              };
            }
            return data.user;
          });
          setAuthToken(token);
        } else {
          localStorage.removeItem(AUTH_TOKEN_KEY);
          setAuthToken(null);
        }
      })
      .catch(() => {});
  }, []);

  // Real-time WebSocket connection to /ws/game for multiplayer proximity & world synchronization
  useEffect(() => {
    if (!user) return;
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${window.location.host}/ws/game`;
    let socket: WebSocket | null = null;
    let keepAliveTimer: NodeJS.Timeout | null = null;
    let reconnectTimer: NodeJS.Timeout | null = null;
    let isDisposed = false;

    const connectWebSocket = () => {
      if (isDisposed) return;
      if (socketRef.current && socketRef.current.readyState === WebSocket.OPEN) return;

      try {
        socket = new WebSocket(wsUrl);
        socketRef.current = socket;

        socket.onopen = () => {
          if (reconnectTimer) {
            clearTimeout(reconnectTimer);
            reconnectTimer = null;
          }
          const currentUser = userRef.current || user;
          socket?.send(
            JSON.stringify({
              type: 'authenticate',
              playerId: currentUser.uid,
              username: currentUser.displayName,
              avatarUrl: currentUser.avatarUrl,
              combatLevel: calculateCombatLevel(currentUser.skills),
              appearance: currentUser.appearance,
              lat: currentUser.location.lat,
              lng: currentUser.location.lng,
              heading: currentUser.location.heading || 0,
            })
          );
        };

        socket.onclose = () => {
          socketRef.current = null;
          if (!isDisposed && !reconnectTimer) {
            reconnectTimer = setTimeout(connectWebSocket, 1500);
          }
        };

        socket.onerror = () => {
          try {
            socket?.close();
          } catch {}
        };

        socket.onmessage = (evt) => {
          try {
            const msg = JSON.parse(evt.data);
            if (msg.type === 'nearby_players') {
              // FILTER SELF from nearby players to prevent duplicate avatar
              const filtered = (msg.players || []).filter((p: any) => p.playerId !== user.uid);
              setNearbyPlayers(filtered);
            } else if (msg.type === 'player_joined') {
              // FILTER SELF from player_joined to prevent duplicate avatar
              if (msg.player.playerId === user.uid) return;
              setNearbyPlayers((prev) => {
                const filtered = prev.filter((p) => p.playerId !== msg.player.playerId);
                return [...filtered, msg.player];
              });
            } else if (msg.type === 'player_position') {
              setNearbyPlayers((prev) =>
                prev.map((p) =>
                  p.playerId === msg.playerId
                    ? {
                        ...p,
                        lat: msg.lat,
                        lng: msg.lng,
                        heading: msg.heading,
                        isMoving: msg.isMoving,
                        updatedAt: msg.updatedAt || Date.now(),
                      }
                    : p
                )
              );
            } else if (msg.type === 'player_left') {
              setNearbyPlayers((prev) => prev.filter((p) => p.playerId !== msg.playerId));
              setSelectedPlayer((curr) => (curr?.playerId === msg.playerId ? null : curr));
            } else if (msg.type === 'node_state_updated') {
              setNodes((prev) =>
                prev.map((n) =>
                  n.id === msg.nodeId || (msg.node && n.id === msg.node.id)
                    ? {
                        ...n,
                        currentHealth: msg.currentHealth !== undefined ? msg.currentHealth : (msg.node?.currentHealth ?? n.currentHealth),
                        isDepleted: msg.isDepleted !== undefined ? msg.isDepleted : (msg.node?.isDepleted ?? n.isDepleted),
                        lastDepletedAt: msg.isDepleted ? (msg.lastDepletedAt || Date.now()) : undefined,
                      }
                    : n
                )
              );
            // SERVER-AUTHORITATIVE: full world state (nodes + dinos) on connect or cell query
            } else if (msg.type === 'world_state') {
              if (Array.isArray(msg.nodes)) {
                setNodes(msg.nodes);
              }
              if (Array.isArray(msg.dinos)) {
                setDinos((prevDinos) => {
                  // Preserve dinos being actively tamed by this client
                  const inTaming = prevDinos.filter(
                    (d) => d.isUnconscious || (d.tameProgress && d.tameProgress > 0) || (d.tamingInventory && d.tamingInventory.length > 0)
                  );
                  const inTamingIds = new Set(inTaming.map((d) => d.id));
                  const serverDinos = msg.dinos.filter((d: LiveDinosaur) => !inTamingIds.has(d.id));
                  return [...inTaming, ...serverDinos];
                });
              }
            // SERVER-AUTHORITATIVE: incremental world state update (merge new cells on movement)
            } else if (msg.type === 'world_state_update') {
              if (Array.isArray(msg.nodes)) {
                setNodes((prev) => {
                  const existingIds = new Set(prev.map((n) => n.id));
                  const newNodes = msg.nodes.filter((n: ResourceNode) => !existingIds.has(n.id));
                  // Also update existing nodes (health/depletion could have changed)
                  const updatedMap = new Map<string, ResourceNode>(msg.nodes.map((n: ResourceNode) => [n.id, n]));
                  const merged = prev.map((n) => {
                    const updated = updatedMap.get(n.id);
                    return updated ? { ...n, currentHealth: updated.currentHealth, isDepleted: updated.isDepleted } : n;
                  });
                  return [...merged, ...newNodes];
                });
              }
              if (Array.isArray(msg.dinos)) {
                setDinos((prevDinos) => {
                  const inTaming = prevDinos.filter(
                    (d) => d.isUnconscious || (d.tameProgress && d.tameProgress > 0) || (d.tamingInventory && d.tamingInventory.length > 0)
                  );
                  const inTamingIds = new Set(inTaming.map((d) => d.id));
                  const serverDinos = msg.dinos.filter((d: LiveDinosaur) => !inTamingIds.has(d.id));
                  return [...inTaming, ...serverDinos];
                });
              }
            } else if (msg.type === 'dino_positions' && Array.isArray(msg.dinos)) {
              const posMap = new Map<string, any>(msg.dinos.map((d: any) => [d.id, d]));
              setDinos((prev) =>
                prev.map((dino) => {
                  const u = posMap.get(dino.id);
                  if (!u) return dino;
                  return {
                    ...dino,
                    lat: u.lat,
                    lng: u.lng,
                    heading: u.heading,
                    state: u.state || dino.state,
                    currentSpeed: u.currentSpeed !== undefined ? u.currentSpeed : dino.currentSpeed,
                  };
                })
              );
            } else if (msg.type === 'dino_state_updated') {
              const updateFn = (d: LiveDinosaur): LiveDinosaur => ({
                ...d,
                hp: msg.currentHp !== undefined ? msg.currentHp : (msg.dino?.hp ?? d.hp),
                torpor: msg.currentTorpor !== undefined ? msg.currentTorpor : (msg.dino?.torpor ?? d.torpor),
                isUnconscious: msg.isUnconscious !== undefined ? msg.isUnconscious : (msg.dino?.isUnconscious ?? d.isUnconscious),
                isDead: msg.isDead !== undefined ? msg.isDead : (msg.dino?.isDead ?? d.isDead),
                tameProgress: msg.tameProgress !== undefined ? msg.tameProgress : (msg.dino?.tameProgress ?? d.tameProgress),
                tamingInventory: msg.tamingInventory || msg.dino?.tamingInventory || d.tamingInventory,
                hunger: msg.hunger !== undefined ? msg.hunger : (msg.dino?.hunger ?? d.hunger),
                state: msg.dino?.state || (msg.isUnconscious ? 'sleeping' : msg.isDead ? 'dead' : d.state),
              });
              setDinos((prev) =>
                prev.map((d) =>
                  d.id === msg.dinoId || (msg.dino && d.id === msg.dino.id) ? updateFn(d) : d
                )
              );
              // Real-time synchronization for selected dinosaur modal across all players!
              setSelectedDino((curr) => {
                if (curr && (curr.id === msg.dinoId || (msg.dino && curr.id === msg.dino.id))) {
                  return updateFn(curr);
                }
                return curr;
              });
            } else if (msg.type === 'dino_removed') {
              setDinos((prev) => prev.filter((d) => d.id !== msg.dinoId));
              setSelectedDino((curr) => (curr?.id === msg.dinoId ? null : curr));
            } else if (msg.type === 'chat_message') {
              setChatLogs((prev) => [
                ...prev,
                {
                  id: msg.id || `msg_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
                  sender: msg.sender,
                  text: msg.text,
                  category: msg.category || 'player',
                  timestamp: msg.timestamp || Date.now(),
                },
              ]);
            } else if (msg.type === 'player_emote') {
              const emoteTexts: Record<string, string> = {
                wave: 'acenou amigavelmente!',
                cheer: 'comemorou com bravura!',
                dance: 'está dançando com ritmo tribal!',
                taunt: 'fez um gesto provocador desafiando para duelo!',
                bow: 'fez uma reverência cerimonial.',
              };
              const desc = emoteTexts[msg.emote] || `fez o gesto ${msg.emote}!`;
              setChatLogs((prev) => [
                ...prev,
                {
                  id: `emote_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
                  sender: 'Mundo',
                  text: `✨ [${msg.username}] ${desc}`,
                  category: 'game',
                  timestamp: Date.now(),
                },
              ]);
              showToast(`✨ ${msg.username} ${desc}`);
            } else if (msg.type === 'duel_request') {
              setDuelSession({
                targetPlayerId: msg.fromPlayerId,
                targetUsername: msg.fromUsername,
                status: 'pending_incoming',
                myHp: userRef.current?.hp || 100,
                myMaxHp: userRef.current?.maxHp || 100,
                opponentHp: 100,
                opponentMaxHp: 100,
              });
              sound.playDinoRoar();
              showToast(`⚔️ [${msg.fromUsername}] desafiou você para um duelo PvP!`);
            } else if (msg.type === 'duel_response') {
              if (msg.accepted) {
                setDuelSession((prev) =>
                  prev ? { ...prev, status: 'active', startedAt: Date.now() } : null
                );
                showToast(`⚔️ Duelo com ${msg.fromUsername} começou!`);
                sound.playSlash();
              } else {
                setDuelSession(null);
                showToast(`🛡️ ${msg.fromUsername} recusou o duelo.`);
              }
            } else if (msg.type === 'duel_action') {
              setDuelSession((prev) => {
                if (!prev) return null;
                const dmg = Number(msg.damage) || 12;
                const newMyHp = Math.max(0, prev.myHp - dmg);
                if (newMyHp <= 0) {
                  sendWsMessage({
                    type: 'duel_end',
                    targetPlayerId: prev.targetPlayerId,
                    winnerId: prev.targetPlayerId,
                  });
                  showToast(`☠️ Você foi derrotado no duelo por ${prev.targetUsername}!`);
                  return { ...prev, myHp: 0, status: 'finished', winnerId: prev.targetPlayerId };
                }
                return { ...prev, myHp: newMyHp };
              });
              sound.playMonsterHit();
            } else if (msg.type === 'duel_end') {
              setDuelSession((prev) => {
                if (!prev) return null;
                const won = msg.winnerId === userRef.current?.uid;
                if (won) {
                  showToast(`🏆 Vitória! Você derrotou ${prev.targetUsername} no duelo!`);
                  sound.playLevelUp();
                  awardXp('combat', 150);
                } else {
                  showToast(`☠️ O duelo com ${prev.targetUsername} foi encerrado.`);
                }
                return { ...prev, status: 'finished', winnerId: msg.winnerId };
              });
            } else if (msg.type === 'party_invite') {
              showToast(`🛡️ [${msg.fromUsername}] convidou você para formar um grupo!`);
            } else if (msg.type === 'trade_request') {
              setTradeSession({
                targetPlayerId: msg.fromPlayerId,
                targetUsername: msg.fromUsername,
                status: 'pending_incoming',
                myItems: [],
                myGold: 0,
                myConfirmed: false,
                opponentItems: [],
                opponentGold: 0,
                opponentConfirmed: false,
              });
              showToast(`💰 [${msg.fromUsername}] quer negociar itens com você!`);
            }
          } catch {
            // ignore malformed ws messages
          }
        };
      } catch {
        if (!isDisposed && !reconnectTimer) {
          reconnectTimer = setTimeout(connectWebSocket, 2000);
        }
      }
    };

    connectWebSocket();

    // Reconnect immediately and refresh world state when returning from background/inactive tab
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        if (!socketRef.current || socketRef.current.readyState !== WebSocket.OPEN) {
          if (reconnectTimer) clearTimeout(reconnectTimer);
          connectWebSocket();
        } else if (userRef.current) {
          // Request fresh state snapshot immediately upon waking up
          const cu = userRef.current;
          sendWsMessage({
            type: 'query_cells',
            lat: cu.location.lat,
            lng: cu.location.lng,
            radius: 650,
          });
        }
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    keepAliveTimer = setInterval(() => {
      if (socketRef.current?.readyState === WebSocket.OPEN && userRef.current) {
        const currentUser = userRef.current;
        socketRef.current.send(
          JSON.stringify({
            type: 'player_position',
            playerId: currentUser.uid,
            lat: currentUser.location.lat,
            lng: currentUser.location.lng,
            heading: currentUser.location.heading || 0,
            isMoving: false,
            isStealthActive: Boolean(isStealthActive),
            isDead: Boolean((currentUser.hp || 100) <= 0),
            respawnInvisibilityRemaining: Number(respawnInvisibilityRemaining) || 0,
          })
        );
      } else if (!isDisposed && (!socketRef.current || socketRef.current.readyState === WebSocket.CLOSED)) {
        connectWebSocket();
      }
    }, 1200);

    return () => {
      isDisposed = true;
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (keepAliveTimer) clearInterval(keepAliveTimer);
      if (socket) socket.close();
      socketRef.current = null;
    };
  }, [user?.uid]);

  const [realGpsCoord, setRealGpsCoord] = useState<{ lat: number; lng: number } | null>(null);
  const HAS_MOVED_VIRTUALLY_KEY = 'aethelgard_has_moved_virtually_v2';
  const [hasMovedVirtually, setHasMovedVirtually] = useState<boolean>(() => {
    try {
      return localStorage.getItem(HAS_MOVED_VIRTUALLY_KEY) === 'true';
    } catch {
      return false;
    }
  });
  const hasMovedVirtuallyRef = useRef(hasMovedVirtually);
  useEffect(() => {
    hasMovedVirtuallyRef.current = hasMovedVirtually;
    try {
      localStorage.setItem(HAS_MOVED_VIRTUALLY_KEY, String(hasMovedVirtually));
    } catch {}
  }, [hasMovedVirtually]);
  const [isJoystickEnabled, setIsJoystickEnabled] = useState<boolean>(true);
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [viewMode, setViewMode] = useState<'3d' | 'map'>('3d');
  const [isCustomizerOpen, setIsCustomizerOpen] = useState<boolean>(false);

  const isStealthActiveRef = useRef(false);
  const respawnInvisibilityRemainingRef = useRef(0);
  const herdsRef = useRef<DinoHerd[]>([]);
  const worldFeaturesRef = useRef<MapFeatureSet | null>(null);
  const constructionBlocksRef = useRef<ConstructionBlock[]>([]);
  const selectedDinoRef = useRef<LiveDinosaur | null>(null);
  const syncPosTimerRef = useRef<NodeJS.Timeout | null>(null);

  // Dinosaur System State — SERVER-AUTHORITATIVE (no localStorage)
  const [dinos, setDinos] = useState<LiveDinosaur[]>([]);
  const [herds, setHerds] = useState<DinoHerd[]>([]);
  const [selectedDino, setSelectedDino] = useState<LiveDinosaur | null>(null);
  const [isDossierOpen, setIsDossierOpen] = useState<boolean>(false);
  const [dossierSpeciesId, setDossierSpeciesId] = useState<string>('t_rex');

  // Stealth & Respawn Invisibility System State
  const [isStealthActive, setIsStealthActive] = useState<boolean>(false);
  const [respawnInvisibilityRemaining, setRespawnInvisibilityRemaining] = useState<number>(0);
  const [isRespawnModalOpen, setIsRespawnModalOpen] = useState<boolean>(false);

  // Party & Active Tamed Dinosaur Companion State
  const COMPANION_STORAGE_KEY = 'ark_gps_active_companion_v2';
  const [activeCompanion, setActiveCompanion] = useState<TamedCompanion | null>(() => {
    try {
      const saved = localStorage.getItem(COMPANION_STORAGE_KEY);
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });
  const [isCompanionModalOpen, setIsCompanionModalOpen] = useState<boolean>(false);

  useEffect(() => {
    if (activeCompanion) {
      localStorage.setItem(COMPANION_STORAGE_KEY, JSON.stringify(activeCompanion));
    } else {
      localStorage.removeItem(COMPANION_STORAGE_KEY);
    }
  }, [activeCompanion]);

  const selectDino = useCallback((d: LiveDinosaur | null) => {
    setSelectedDino(d);
  }, []);

  const openDossier = useCallback((speciesId?: string) => {
    if (speciesId) setDossierSpeciesId(speciesId);
    setIsDossierOpen(true);
  }, []);

  const closeDossier = useCallback(() => {
    setIsDossierOpen(false);
  }, []);

  const activeGatheringNode = nodes.find((n) => n.id === gatheringNodeId) || null;

  const updateCharacterAppearance = useCallback((app: CharacterAppearance) => {
    setUser((prev) => (prev ? { ...prev, appearance: app } : null));
  }, []);

  // Feedback notifications & Live OSRS Chat Logs
  const [chatLogs, setChatLogs] = useState<GameChatMessage[]>([
    {
      id: 'welcome_1',
      timestamp: Date.now(),
      text: 'Bem-vindo ao mundo pré-histórico de Othert World (ARK RPG)!',
      category: 'game',
    },
    {
      id: 'welcome_2',
      timestamp: Date.now(),
      text: 'Colete recursos, dome dinossauros e explore biomas reais.',
      category: 'game',
    },
  ]);

  const addChatMessage = useCallback((msg: Omit<GameChatMessage, 'id' | 'timestamp'>) => {
    const newMsg: GameChatMessage = {
      id: 'msg_' + Math.random().toString(36).substring(2, 9),
      timestamp: Date.now(),
      ...msg,
    };
    setChatLogs((prev) => [...prev.slice(-99), newMsg]);
  }, []);

  const [levelUpModal, setLevelUpModal] = useState<LevelUpNotification | null>(null);
  const [notificationMsg, setNotificationMsg] = useState<string | null>(null);
  const toastTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  const showToast = useCallback((msg: string, category: GameChatMessage['category'] = 'game') => {
    setNotificationMsg(msg);
    addChatMessage({ text: msg, category });
    if (toastTimeoutRef.current) clearTimeout(toastTimeoutRef.current);
    toastTimeoutRef.current = setTimeout(() => {
      setNotificationMsg(null);
    }, 3200);
  }, [addChatMessage]);

  // Invisibility timer countdown (1-second tick)
  useEffect(() => {
    if (respawnInvisibilityRemaining <= 0) return;
    const timer = setInterval(() => {
      setRespawnInvisibilityRemaining((prev) => {
        if (prev <= 1) {
          showToast('🛡️ A Camuflagem Pós-Morte expirou. Você voltou a ser visível para os dinossauros selvagens.');
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [respawnInvisibilityRemaining, showToast]);

  // Stealth mode toggle
  const toggleStealth = useCallback(() => {
    if (!user) return;
    if (user.stamina < 5 && !isStealthActive) {
      showToast('Estamina insuficiente para entrar em Modo Furtivo (requer 5+ estamina)!');
      return;
    }
    setIsStealthActive((prev) => {
      const next = !prev;
      if (next) {
        sound.playFish();
        showToast('🥷 Modo Furtivo ATIVADO. O raio de detecção dos predadores foi reduzido drasticamente!');
      } else {
        showToast('👁️ Modo Furtivo DESATIVADO.');
      }
      return next;
    });
  }, [user, isStealthActive, showToast]);

  // Respawn Handler (Safe Respawn with 1-Minute Invisibility)
  const respawnPlayer = useCallback((respawnType: 'current' | 'camp' = 'current') => {
    setUser((prev) => {
      if (!prev) return null;
      let newLocation = { ...prev.location };
      if (respawnType === 'camp') {
        newLocation = { ...newLocation, lat: -23.5874, lng: -46.6576 };
      }
      return {
        ...prev,
        hp: prev.maxHp,
        stamina: prev.maxStamina,
        location: newLocation,
      };
    });

    setIsRespawnModalOpen(false);
    setRespawnInvisibilityRemaining(60); // 60 seconds (1 full minute) of post-death camouflage
    sound.playLevelUp();
    confetti({ particleCount: 60, spread: 70 });
    showToast('✨ Você renasceu revigorado! Proteção de Camuflagem Pós-Morte ativada por 60 segundos.');
  }, [showToast]);

  const cancelInvisibility = useCallback(() => {
    setRespawnInvisibilityRemaining(0);
    showToast('🛡️ Camuflagem Pós-Morte cancelada manualmente. Dinossauros agora podem detectá-lo.');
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
        confetti({ particleCount: 65, spread: 60, origin: { y: 0.7 } });
        
        // Non-intrusive Toasty banner & Live OSRS Chat entry!
        const skillName = SKILLS_CONFIG[skill]?.namePt || skill;
        showToast(`🎉 NÍVEL AVANÇADO: Sua habilidade em ${skillName} subiu para o Nível ${newLevel}!`, 'level_up');
      }

      return {
        ...prev,
        skills: updatedSkills,
      };
    });
  }, []);

  // Stealth stamina drain and stealth XP when near dinos
  useEffect(() => {
    if (!isStealthActive || !user) return;
    const interval = setInterval(() => {
      setUser((prev) => {
        if (!prev) return null;
        if (prev.stamina <= 2) {
          setIsStealthActive(false);
          showToast('⚠️ Estamina esgotada! Modo Furtivo desativado.');
          return prev;
        }
        return { ...prev, stamina: Math.max(0, prev.stamina - 2) };
      });

      // Award stealth XP if near wild predators without getting detected
      const nearPredator = dinos.some((d) => {
        if (d.isDead || d.isUnconscious) return false;
        const dist = getDistanceMeters(d.lat, d.lng, user.location.lat, user.location.lng);
        return dist < 35;
      });

      if (nearPredator) {
        awardXp('stealth', 14);
      }
    }, 2500);

    return () => clearInterval(interval);
  }, [isStealthActive, user?.location.lat, user?.location.lng, dinos, awardXp, showToast]);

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

  useEffect(() => {
    localStorage.setItem(CONSTRUCTION_STORAGE_KEY, JSON.stringify(constructionBlocks));
  }, [constructionBlocks]);

  // Keep track of the last coordinates where world nodes were generated
  const lastWorldGenCoordRef = useRef<{ lat: number; lng: number }>({ lat: 0, lng: 0 });

  // SERVER-AUTHORITATIVE: Regenerate dungeons/biome locally, rely on server for nodes + dinos
  useEffect(() => {
    if (!user) return;
    const { lat, lng } = user.location;
    
    const distMoved = getDistanceMeters(
      lastWorldGenCoordRef.current.lat,
      lastWorldGenCoordRef.current.lng,
      lat,
      lng
    );

    // Smooth streaming: update when moved > 60m or initial load
    if (lastWorldGenCoordRef.current.lat !== 0 && distMoved < 60) {
      return;
    }

    lastWorldGenCoordRef.current = { lat, lng };
    let isCancelled = false;
    const calculatedBiome = getBiomeAtLocation(lat, lng);
    console.log(`[World Generation] Server-authoritative terrain refresh at Lat ${lat.toFixed(5)}, Lng ${lng.toFixed(5)} (${calculatedBiome})`);

    // Generate ONLY dungeons and biome locally (nodes come from server)
    const { dungeons: instantDungeons, currentBiome: instantBiome } = generateLocalWorldNodes(lat, lng, 500);
    setDungeons(instantDungeons);
    setCurrentBiome(instantBiome);

    // Enrich with OSM real-world polygon snapping (cosmetic terrain only)
    fetchMapFeatures(lat, lng, 480, calculatedBiome)
      .then((features) => {
        if (isCancelled) return;
        setWorldFeatures(features);
        console.log(`[World Generation] Map features resolved: ${features.roads.length} roads, ${features.terrains.length} terrains, ${features.buildings?.length || 0} structures`);
        const { dungeons: newDungeons, currentBiome: newBiome } = generateLocalWorldNodes(lat, lng, 500, features);
        setDungeons(newDungeons);
        setCurrentBiome(newBiome);
      })
      .catch((err) => {
        console.warn('Map feature snapping fallback to procedural:', err);
      });

    return () => {
      isCancelled = true;
    };
  }, [user?.location.lat, user?.location.lng]);

  // Keep mutable refs continuously synchronized with latest render state
  useEffect(() => {
    isStealthActiveRef.current = isStealthActive;
    respawnInvisibilityRemainingRef.current = respawnInvisibilityRemaining;
    herdsRef.current = herds;
    worldFeaturesRef.current = worldFeatures;
    constructionBlocksRef.current = constructionBlocks;
    selectedDinoRef.current = selectedDino;
  }, [isStealthActive, respawnInvisibilityRemaining, herds, worldFeatures, constructionBlocks, selectedDino]);

  // SERVER-AUTHORITATIVE: Dino AI is run ONLY on the server (tickActiveSpatialCells).
  // The client receives dino_positions, dino_state_updated, etc. via WebSocket.
  // No local stepDinosaurSimulation or replenishWildDinosaurs loops.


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

      // Accept GPS signal (allow desktop/Wi-Fi geolocation which has higher accuracy numbers)
      if (pos.coords.accuracy > 5000) {
        return;
      }

      setUser((prev) => {
        if (!prev) return prev;
        
        // If user is actively moving virtually or teleported, do NOT snap back!
        if (hasMovedVirtuallyRef.current) {
          return prev;
        }

        const dist = getDistanceMeters(prev.location.lat, prev.location.lng, geoLat, geoLng);
        // Filter out micro-jitter (< 1.5m) to prevent screen shaking
        if (dist < 1.5) {
          return prev;
        }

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
            distanceWalkedMeters: prev.stats.distanceWalkedMeters + (dist >= 2.5 && dist < 1000 ? dist : 0),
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

    // Default coordinates: São Paulo or captured GPS coordinate
    let initialLat = -23.5874;
    let initialLng = -46.6576;

    if (realGpsCoord) {
      initialLat = realGpsCoord.lat;
      initialLng = realGpsCoord.lng;
    }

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

    // If geolocation is available in browser, capture initial seed position once
    if (navigator.geolocation && !realGpsCoord) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const lat = pos.coords.latitude;
          const lng = pos.coords.longitude;
          setRealGpsCoord({ lat, lng });
          setUser((u) => (u ? { ...u, location: { ...u.location, lat, lng } } : u));
        },
        () => {},
        { enableHighAccuracy: true, timeout: 5000 }
      );
    }

    setUser(newUser);
    sound.playLevelUp();
    showToast(`Bem-vindo a Aethelgard, ${defaultName}!`);
  }, [realGpsCoord, showToast]);

  const registerAccount = useCallback(async (params: {
    username: string;
    email: string;
    password: string;
    repeatPassword: string;
    selectedClass?: string;
  }) => {
    try {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(params),
      });
      const data = await res.json();
      if (res.ok && data.success && data.user && data.token) {
        localStorage.setItem(AUTH_TOKEN_KEY, data.token);
        setAuthToken(data.token);
        let activeLoc = data.user.location;
        try {
          const localSaved = localStorage.getItem(STORAGE_KEY);
          if (localSaved) {
            const parsed = JSON.parse(localSaved);
            if (parsed?.location && Number.isFinite(parsed.location.lat)) {
              activeLoc = parsed.location;
            }
          }
        } catch {}
        const mergedUser = { ...data.user, location: activeLoc };
        setUser(mergedUser);
        userRef.current = mergedUser;
        setIsLocationModalOpen(true);
        sound.playLevelUp();
        showToast(`Bem-vindo a Aethelgard, ${data.user.displayName}!`);
        return { success: true };
      }
      return { success: false, error: data.error || 'Erro ao registrar conta.' };
    } catch (err: any) {
      return { success: false, error: err.message || 'Falha de conexão com o servidor.' };
    }
  }, [showToast]);

  const loginAccount = useCallback(async (identifier: string, password: string) => {
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier, password }),
      });
      const data = await res.json();
      if (res.ok && data.success && data.user && data.token) {
        localStorage.setItem(AUTH_TOKEN_KEY, data.token);
        setAuthToken(data.token);
        setUser(data.user);
        userRef.current = data.user;
        sound.playLevelUp();
        showToast(`Bem-vindo de volta, ${data.user.displayName}!`);
        return { success: true };
      }
      return { success: false, error: data.error || 'Credenciais inválidas.' };
    } catch (err: any) {
      return { success: false, error: err.message || 'Falha ao conectar com o servidor.' };
    }
  }, [showToast]);

  const resolveUserInitialLocation = useCallback((coords: { lat: number; lng: number; source: 'gps' | 'ip' }) => {
    setIsLocationModalOpen(false);
    setUser((prev) => {
      if (!prev) return null;
      const updated = {
        ...prev,
        location: {
          ...prev.location,
          lat: coords.lat,
          lng: coords.lng,
        },
      };
      userRef.current = updated;
      return updated;
    });

    if (authToken) {
      fetch('/api/player/sync', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          profile: {
            location: {
              lat: coords.lat,
              lng: coords.lng,
            },
          },
        }),
      }).catch(() => {});
    }

    showToast(
      coords.source === 'gps'
        ? '📍 Localização GPS sincronizada com precisão!'
        : '🌐 Localização aproximada por IP sintonizada com sucesso!'
    );
  }, [authToken, showToast]);

  const logout = useCallback(() => {
    if (authToken) {
      fetch('/api/auth/logout', {
        method: 'POST',
        headers: { Authorization: `Bearer ${authToken}` },
      }).catch(() => {});
    }
    setUser(null);
    setAuthToken(null);
    localStorage.removeItem(AUTH_TOKEN_KEY);
    localStorage.removeItem(STORAGE_KEY);
    showToast('Sessão encerrada.');
  }, [authToken, showToast]);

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

  const isPlayerSheltered = Boolean(
    user && isInsideClosedConstruction(user.location.lat, user.location.lng, constructionBlocks)
  );

  const syncWorldFeatures = useCallback((features: MapFeatureSet) => {
    setWorldFeatures(features);
  }, []);

  const previewConstructionBlock = useCallback((
    lat: number,
    lng: number,
    level: number = 0,
    pieceType: ConstructionPieceType = 'foundation',
    rotation: 0 | 90 = 0
  ): ConstructionPlacementPreview => {
    const snapped = snapConstructionPosition(lat, lng, level, constructionBlocks);
    const base = { ...snapped, pieceType, rotation };
    if (!user) return { ...base, valid: false, reason: 'Entre no jogo para construir.' };
    if (getDistanceMeters(user.location.lat, user.location.lng, snapped.lat, snapped.lng) > 60) {
      return { ...base, valid: false, reason: 'Fora do alcance de construção (máximo: 60m).' };
    }
    if (worldFeatures && isConstructionOnRoad(snapped, worldFeatures)) {
      return { ...base, valid: false, reason: 'Não é permitido construir sobre estradas ou trilhas.' };
    }
    const occupiesMovementSpace = pieceType !== 'foundation' && snapped.level <= 1;
    if (occupiesMovementSpace && getDistanceMeters(user.location.lat, user.location.lng, snapped.lat, snapped.lng) < 1.5) {
      return { ...base, valid: false, reason: 'Afaste-se: a peça ocuparia o personagem.' };
    }
    if (occupiesMovementSpace && dinos.some((dino) =>
      !dino.isDead && getDistanceMeters(dino.lat, dino.lng, snapped.lat, snapped.lng) < 1.8
    )) {
      return { ...base, valid: false, reason: 'Há um dinossauro ocupando esse espaço.' };
    }
    if (constructionBlocks.some((block) =>
      block.gridX === snapped.gridX && block.gridZ === snapped.gridZ && block.level === snapped.level
    )) {
      return { ...base, valid: false, reason: 'Já existe uma peça nessa posição.' };
    }
    if (pieceType === 'foundation' && constructionBlocks.some((block) =>
      block.gridX === snapped.gridX && block.gridZ === snapped.gridZ
    )) {
      return { ...base, valid: false, reason: 'Fundações devem avançar lateralmente, sem empilhamento direto.' };
    }
    if (pieceType !== 'foundation') {
      const columnFoundation = constructionBlocks
        .filter((block) =>
          block.pieceType === 'foundation' &&
          Math.abs(block.gridX - snapped.gridX) + Math.abs(block.gridZ - snapped.gridZ) <= 4 &&
          block.level < snapped.level
        )
        .sort((a, b) => b.level - a.level)[0];
      const relativeHeight = snapped.level - (columnFoundation?.level || 0);
      if (relativeHeight > CONSTRUCTION_MAX_HEIGHT_BLOCKS) {
        return { ...base, valid: false, reason: 'Altura máxima atingida: 32 blocos acima da fundação.' };
      }
    }
    if (!hasConstructionSupport(snapped, pieceType, constructionBlocks)) {
      return {
        ...base,
        valid: false,
        reason: snapped.level === 0
          ? 'Use uma fundação ou haste de fundação no solo.'
          : 'Sem suporte: o vão máximo horizontal é de 4 peças.',
      };
    }
    if (pieceType !== 'foundation' && !hasRequiredHeightReinforcement(snapped, constructionBlocks)) {
      return {
        ...base,
        valid: false,
        reason: 'Reforce a camada anterior de 8 blocos com uma viga ou plataforma lateral.',
      };
    }
    return { ...base, valid: true };
  }, [user, constructionBlocks, worldFeatures, dinos]);

  const placeConstructionBlock = useCallback((
    lat: number,
    lng: number,
    level: number = 0,
    material: ConstructionMaterial = 'wood',
    pieceType: ConstructionPieceType = 'foundation',
    rotation: 0 | 90 = 0
  ): boolean => {
    if (!user) return false;
    const snapped = previewConstructionBlock(lat, lng, level, pieceType, rotation);
    if (!snapped.valid) {
      showToast(snapped.reason || 'Não é possível construir nessa posição.');
      return false;
    }

    const block: ConstructionBlock = {
      id: `build_${user.uid}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      ownerId: user.uid,
      lat: snapped.lat,
      lng: snapped.lng,
      gridX: snapped.gridX,
      gridZ: snapped.gridZ,
      level: snapped.level,
      material,
      pieceType,
      rotation,
      placedAt: Date.now(),
    };
    setConstructionBlocks((previous) => [...previous, block]);
    return true;
  }, [user, previewConstructionBlock, showToast]);

  const removeConstructionBlock = useCallback((blockId: string) => {
    setConstructionBlocks((previous) =>
      pruneUnsupportedConstruction(previous.filter((block) => block.id !== blockId))
    );
  }, []);

  const clearOwnConstruction = useCallback(() => {
    if (!user) return;
    setConstructionBlocks((previous) => previous.filter((block) => block.ownerId !== user.uid));
    showToast('Sua construção foi removida.');
  }, [user, showToast]);

  // Move player via virtual joystick
  // Move player via virtual joystick with real-time multiplayer broadcast & heading
  const movePlayerByDelta = useCallback((deltaLat: number, deltaLng: number) => {
    setUser((prev) => {
      if (!prev) return null;
      const newLat = prev.location.lat + deltaLat;
      const newLng = prev.location.lng + deltaLng;
      if (isPositionBlockedByConstruction(newLat, newLng, constructionBlocks)) {
        return prev;
      }
      setHasMovedVirtually(true);
      hasMovedVirtuallyRef.current = true;
      const dist = getDistanceMeters(prev.location.lat, prev.location.lng, newLat, newLng);

      // Compute heading in radians (aligned with Three.js world space: -Z is North, +Z is South, +X is East, -X is West)
      let heading = prev.location.heading || 0;
      if (Math.abs(deltaLat) > 0.0000001 || Math.abs(deltaLng) > 0.0000001) {
        heading = Math.atan2(deltaLng, -deltaLat);
      }

      const updated = {
        ...prev,
        location: {
          ...prev.location,
          lat: newLat,
          lng: newLng,
          heading,
        },
        stats: {
          ...prev.stats,
          distanceWalkedMeters: prev.stats.distanceWalkedMeters + dist,
        },
      };

      // Keep userRef synced immediately
      userRef.current = updated;

      // Broadcast position to server & nearby players in real-time
      const now = Date.now();
      if (now - lastWsMoveSentRef.current >= 60) {
        lastWsMoveSentRef.current = now;
        sendWsMessage({
          type: 'move',
          lat: newLat,
          lng: newLng,
          heading,
          isMoving: true,
          isStealthActive: Boolean(isStealthActive),
          isDead: Boolean((updated.hp || 100) <= 0),
          respawnInvisibilityRemaining: Number(respawnInvisibilityRemaining) || 0,
        });
      }

      if (idleWsTimerRef.current) clearTimeout(idleWsTimerRef.current);
      idleWsTimerRef.current = setTimeout(() => {
        sendWsMessage({
          type: 'move',
          lat: newLat,
          lng: newLng,
          heading,
          isMoving: false,
          isStealthActive: Boolean(isStealthActive),
          isDead: Boolean((updated.hp || 100) <= 0),
          respawnInvisibilityRemaining: Number(respawnInvisibilityRemaining) || 0,
        });
      }, 140);

      // Immediately persist to localStorage
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
      } catch {}

      // Debounced sync with server database
      if (syncPosTimerRef.current) clearTimeout(syncPosTimerRef.current);
      syncPosTimerRef.current = setTimeout(() => {
        const token = localStorage.getItem(AUTH_TOKEN_KEY);
        if (token) {
          fetch('/api/player/sync', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({
              profile: {
                location: { lat: newLat, lng: newLng },
              },
            }),
          }).catch(() => {});
        }
      }, 1000);

      return updated;
    });
  }, [constructionBlocks, sendWsMessage]);

  // Return character to real physical GPS coordinate position
  const returnToGps = useCallback(() => {
    if (navigator.geolocation) {
      showToast('🛰️ Obtendo coordenadas de satélite GPS do dispositivo...');

      const handleSuccess = (pos: GeolocationPosition) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        const accuracy = Math.round(pos.coords.accuracy);
        console.log(`[GPS Teleport] Successfully acquired GPS: Lat ${lat.toFixed(6)}, Lng ${lng.toFixed(6)} (Accuracy: ${accuracy}m)`);
        
        setRealGpsCoord({ lat, lng });
        setIsGpsActive(true);
        setHasMovedVirtually(false);
        setUser((prev) => {
          if (!prev) return prev;
          return {
            ...prev,
            location: {
              ...prev.location,
              lat,
              lng,
              accuracy: pos.coords.accuracy,
              heading: pos.coords.heading || prev.location.heading || 0,
            },
          };
        });
        sound.playVictory();
        showToast(`📍 Posicionado em Lat ${lat.toFixed(4)}, Lng ${lng.toFixed(4)} (GPS ±${accuracy}m)!`);
      };

      const handleFallback = () => {
        // Fallback to low-accuracy (Network/Wi-Fi fast geolocation) without hardware lock timeout
        navigator.geolocation.getCurrentPosition(
          handleSuccess,
          (err) => {
            console.warn('[GPS Error] Geolocation query failed:', err.code, err.message);
            if (realGpsCoord) {
              setHasMovedVirtually(false);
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
              showToast(`📍 Retornado ao último GPS: Lat ${realGpsCoord.lat.toFixed(4)}, Lng ${realGpsCoord.lng.toFixed(4)}`);
            } else {
              showToast(`⚠️ Falha ao obter GPS (${err.message}). Permita acesso à localização no navegador.`);
            }
          },
          { enableHighAccuracy: false, timeout: 10000, maximumAge: 60000 }
        );
      };

      navigator.geolocation.getCurrentPosition(
        handleSuccess,
        (err) => {
          console.warn('[GPS HighAccuracy Timeout/Fail] Trying standard geolocation...', err.message);
          handleFallback();
        },
        { enableHighAccuracy: true, timeout: 4000, maximumAge: 10000 }
      );
    } else if (realGpsCoord) {
      setHasMovedVirtually(false);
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
      showToast('📍 Retornado à localização GPS.');
    } else {
      showToast('⚠️ Geolocation não suportada no seu navegador.');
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
    setHasMovedVirtually(true);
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

  // Real-time Party Companion Autonomous Behavior & Harvesting Loop (Every 800ms)
  useEffect(() => {
    if (!user || !activeCompanion || !activeCompanion.isSummoned) return;

    const compInterval = setInterval(() => {
      setActiveCompanion((prevComp) => {
        if (!prevComp || !prevComp.isSummoned) return prevComp;

        const playerLat = user.location.lat;
        const playerLng = user.location.lng;
        const distToPlayer = getDistanceMeters(prevComp.lat, prevComp.lng, playerLat, playerLng);
        const config = ARK_ISLAND_DINOSAURS[prevComp.speciesId] || ARK_ISLAND_DINOSAURS.parasaur;
        const speedMps = (config.baseSpeed || 5.0) * 1.35;

        let newLat = prevComp.lat;
        let newLng = prevComp.lng;
        let newSpeed = 0;
        let newHeading = prevComp.heading;
        let newInventory = [...prevComp.inventory];
        let newWeight = prevComp.currentWeight;
        let isEncumbered = prevComp.currentWeight >= prevComp.maxWeight;
        let targetNodeId = prevComp.targetNodeId;
        let targetNodeName = prevComp.targetNodeName;
        let targetLat = prevComp.targetLat;
        let targetLng = prevComp.targetLng;

        // Command: FOLLOW
        if (prevComp.command === 'follow') {
          targetNodeId = undefined;
          targetNodeName = undefined;
          targetLat = undefined;
          targetLng = undefined;

          if (distToPlayer > 4.5) {
            const stepDist = speedMps * 0.8;
            const fraction = Math.min(1, stepDist / distToPlayer);
            newLat = prevComp.lat + (playerLat - prevComp.lat) * fraction;
            newLng = prevComp.lng + (playerLng - prevComp.lng) * fraction;
            newSpeed = speedMps;
            newHeading = Math.atan2(playerLng - prevComp.lng, playerLat - prevComp.lat) * (180 / Math.PI);
          } else {
            newSpeed = 0;
          }
        }

        // Command: HARVEST (Garimpar)
        else if (prevComp.command === 'harvest') {
          if (isEncumbered) {
            // Full! Return to player
            targetNodeName = '🎒 Retornando (Mochila Cheia)';
            if (distToPlayer > 3.5) {
              const stepDist = speedMps * 0.8;
              const fraction = Math.min(1, stepDist / distToPlayer);
              newLat = prevComp.lat + (playerLat - prevComp.lat) * fraction;
              newLng = prevComp.lng + (playerLng - prevComp.lng) * fraction;
              newSpeed = speedMps;
              newHeading = Math.atan2(playerLng - prevComp.lng, playerLat - prevComp.lat) * (180 / Math.PI);
            } else {
              newSpeed = 0;
            }
          } else {
            // Filter nodes by companion specialty
            let matchingNodes = nodes.filter((n) => {
              if (prevComp.harvestSpecialty === 'foliage_wood') {
                return n.type === 'woodcutting' || n.type === 'foraging';
              }
              if (prevComp.harvestSpecialty === 'minerals_metal') {
                return n.type === 'mining';
              }
              if (prevComp.harvestSpecialty === 'hunting_meat') {
                return n.type === 'hunting' || n.type === 'foraging';
              }
              return n.type === 'fishing' || n.type === 'foraging';
            });

            if (matchingNodes.length === 0) matchingNodes = nodes;

            // Pick closest node within 120 meters
            let closestNode: ResourceNode | null = null;
            let minNodeDist = 999;
            matchingNodes.forEach((n) => {
              const d = getDistanceMeters(prevComp.lat, prevComp.lng, n.lat, n.lng);
              if (d < minNodeDist && d <= 120) {
                minNodeDist = d;
                closestNode = n;
              }
            });

            if (closestNode) {
              const targetNode = closestNode as ResourceNode;
              targetNodeId = targetNode.id;
              targetNodeName = targetNode.name;
              targetLat = targetNode.lat;
              targetLng = targetNode.lng;

              if (minNodeDist > 3.5) {
                // Directly walk towards the specific resource node coordinates!
                const stepDist = speedMps * 0.8;
                const fraction = Math.min(1, stepDist / minNodeDist);
                newLat = prevComp.lat + (targetNode.lat - prevComp.lat) * fraction;
                newLng = prevComp.lng + (targetNode.lng - prevComp.lng) * fraction;
                newSpeed = speedMps;
                newHeading = Math.atan2(targetNode.lng - prevComp.lng, targetNode.lat - prevComp.lat) * (180 / Math.PI);
              } else {
                // At the node: Gather resource batch!
                newSpeed = 0;
                const harvestYield = generateCompanionHarvest(prevComp.harvestSpecialty, prevComp.level);
                
                harvestYield.items.forEach((drop) => {
                  const dbItem = ITEMS_DATABASE[drop.itemId];
                  const existing = newInventory.find((i) => i.itemId === drop.itemId);
                  if (existing) {
                    existing.quantity += drop.quantity;
                  } else {
                    newInventory.push({
                      itemId: drop.itemId,
                      itemName: dbItem ? dbItem.name : drop.itemId,
                      itemIcon: dbItem ? dbItem.icon : '📦',
                      quantity: drop.quantity,
                      unitWeight: getItemUnitWeight(drop.itemId),
                    });
                  }
                });

                newWeight = calculateCompanionInventoryWeight(newInventory);

                // Check if reached max weight
                if (newWeight >= prevComp.maxWeight) {
                  isEncumbered = true;
                  sound.playLevelUp();
                  showToast(
                    `⚠️ ${prevComp.customName} atingiu a Carga Máxima (${newWeight}kg/${prevComp.maxWeight}kg)! Retornando ao jogador para desabastecer.`
                  );
                } else {
                  sound.playChop();
                }

                // Award gathering XP to player
                awardXp('foraging', Math.round(harvestYield.xp * 0.5));
              }
            } else {
              // No matching nodes in 120m radius, follow player
              targetNodeId = undefined;
              targetNodeName = '🌿 Procurando Recursos Próximos...';
              targetLat = undefined;
              targetLng = undefined;

              if (distToPlayer > 4.5) {
                const stepDist = speedMps * 0.8;
                const fraction = Math.min(1, stepDist / distToPlayer);
                newLat = prevComp.lat + (playerLat - prevComp.lat) * fraction;
                newLng = prevComp.lng + (playerLng - prevComp.lng) * fraction;
                newSpeed = speedMps;
                newHeading = Math.atan2(playerLng - prevComp.lng, playerLat - prevComp.lat) * (180 / Math.PI);
              } else {
                newSpeed = 0;
              }
            }
          }
        }

        // Command: GUARD (Proteger)
        else if (prevComp.command === 'guard') {
          targetNodeId = undefined;
          targetNodeName = '🛡️ Em Guarda';
          targetLat = undefined;
          targetLng = undefined;

          if (distToPlayer > 5.0) {
            const stepDist = speedMps * 0.8;
            const fraction = Math.min(1, stepDist / distToPlayer);
            newLat = prevComp.lat + (playerLat - prevComp.lat) * fraction;
            newLng = prevComp.lng + (playerLng - prevComp.lng) * fraction;
            newSpeed = speedMps;
            newHeading = Math.atan2(playerLng - prevComp.lng, playerLat - prevComp.lat) * (180 / Math.PI);
          } else {
            newSpeed = 0;
          }
        }

        // Command: STAY
        else if (prevComp.command === 'stay') {
          targetNodeId = undefined;
          targetNodeName = '⏸️ Aguardando no Local';
          newSpeed = 0;
        }

        if (isPositionBlockedByConstruction(newLat, newLng, constructionBlocks, 0.9)) {
          newLat = prevComp.lat;
          newLng = prevComp.lng;
          newSpeed = 0;
        }

        return {
          ...prevComp,
          lat: newLat,
          lng: newLng,
          currentSpeed: newSpeed,
          heading: newHeading,
          inventory: newInventory,
          currentWeight: newWeight,
          isEncumbered,
          targetNodeId,
          targetNodeName,
          targetLat,
          targetLng,
        };
      });
    }, 800);

    return () => clearInterval(compInterval);
  }, [user, activeCompanion?.isSummoned, nodes, constructionBlocks, showToast, awardXp]);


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

        // Notify server and all nearby players about node harvest damage & depletion
        sendWsMessage({
          type: 'harvest_node',
          nodeId: node.id,
          damage: 35,
        });

        sound.playCoins();
        showToast(`Coletado com sucesso! +${node.xpReward} XP [${dropsSummary.join(', ')}]`);
      }
    }, intervalTime);
  }, [user, showToast, addItemToInventory, awardXp, sendWsMessage]);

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

  // Dinosaur Combat & Interaction Handlers
  const attackDino = useCallback(
    (dinoId: string) => {
      if (!user) return;
      if (respawnInvisibilityRemaining > 0) {
        showToast('🛡️ Você está sob Camuflagem Pós-Morte! Cancele-a ou aguarde o tempo expirar para interagir com dinossauros.');
        return;
      }
      const target = dinos.find((d) => d.id === dinoId);
      if (!target || target.isDead) return;

      const config = ARK_ISLAND_DINOSAURS[target.speciesId] || ARK_ISLAND_DINOSAURS.parasaur;
      const combatLvl = user.skills.combat?.level || 1;
      const weaponDmg = user.equipment?.weapon?.stats?.attack || 12;
      const playerAttack = weaponDmg + combatLvl * 2;
      const damage = Math.max(5, Math.round(playerAttack * (0.85 + Math.random() * 0.3) - config.baseDefense * 0.2));

      const remainingHp = Math.max(0, target.hp - damage);
      sound.playSlash();

      if (remainingHp <= 0) {
        // Dinosaur Slain -> Turns into Carcass on ground for looting!
        sound.playMonsterHit();
        showToast(`☠️ ${config.name} Nv.${target.level} foi abatido! A carcaça permanece no chão para você colher recursos.`);

        awardXp('combat', Math.round(config.baseHp * 1.5));

        const deadDino: LiveDinosaur = {
          ...target,
          hp: 0,
          isDead: true,
          deadAt: Date.now(),
          state: 'dead',
          currentSpeed: 0,
        };

        setDinos((prev) => prev.map((d) => (d.id === dinoId ? deadDino : d)));
        setSelectedDino(deadDino);

        // Sync damage & death to server and nearby players
        sendWsMessage({
          type: 'damage_dino',
          dinoId,
          damage,
        });
      } else {
        // Dino damaged & triggered aggro/flee
        sound.playDinoRoar();
        setDinos((prev) =>
          prev.map((d) => {
            if (d.id !== dinoId) return d;
            return {
              ...d,
              hp: remainingHp,
              state: config.diet === 'herbivore' ? 'fleeing' : 'attacking',
            };
          })
        );
        showToast(`⚔️ Você desferiu ${damage} de dano em ${config.name}!`);

        // Sync damage to server and nearby players
        sendWsMessage({
          type: 'damage_dino',
          dinoId,
          damage,
        });
      }
    },
    [user, dinos, respawnInvisibilityRemaining, awardXp, showToast, sendWsMessage]
  );

  const harvestDinoCarcass = useCallback(
    (dinoId: string) => {
      if (!user) return;
      const target = dinos.find((d) => d.id === dinoId);
      if (!target) return;

      const config = ARK_ISLAND_DINOSAURS[target.speciesId] || ARK_ISLAND_DINOSAURS.parasaur;

      // 1. Guaranteed Basic Harvest (Meat, Hide, Bone)
      const rawMeatItem: GameItem = (ITEMS_DATABASE as Record<string, GameItem>)['raw_meat'] || {
        id: 'raw_meat',
        name: 'Carne Crua',
        description: 'Carne fresca colhida de dinossauro.',
        icon: '🥩',
        rarity: 'common',
        category: 'material',
        value: 10,
        stackable: true,
      };
      const hideItem: GameItem = (ITEMS_DATABASE as Record<string, GameItem>)['hide'] || {
        id: 'hide',
        name: 'Couro Resistente',
        description: 'Couro espesso de réptil pré-histórico.',
        icon: '🛡️',
        rarity: 'common',
        category: 'material',
        value: 12,
        stackable: true,
      };
      const boneItem: GameItem = (ITEMS_DATABASE as Record<string, GameItem>)['bone'] || {
        id: 'bone',
        name: 'Ossos Fósseis',
        description: 'Ossos densos usados para ferramentas e armas.',
        icon: '🦴',
        rarity: 'uncommon',
        category: 'material',
        value: 15,
        stackable: true,
      };

      const meatQty = Math.floor(Math.random() * 8) + 6;
      const hideQty = Math.floor(Math.random() * 12) + 8;
      const boneQty = Math.floor(Math.random() * 6) + 4;

      addItemToInventory(rawMeatItem, meatQty);
      addItemToInventory(hideItem, hideQty);
      addItemToInventory(boneItem, boneQty);

      // 2. Extra Special Drops & Prime Meat
      config.drops.forEach((drop) => {
        if (Math.random() <= drop.chance) {
          const qty = Math.floor(Math.random() * (drop.maxQty - drop.minQty + 1)) + drop.minQty;
          const dropItem: GameItem = (ITEMS_DATABASE as Record<string, GameItem>)[drop.itemId] || {
            id: drop.itemId,
            name: drop.itemName,
            description: `Recurso orgânico especial de ${config.name}.`,
            icon: '🦖',
            rarity: 'rare',
            category: 'material',
            value: 40,
            stackable: true,
          };
          addItemToInventory(dropItem, qty);
        }
      });

      // Grant Hunting XP & Feedback
      awardXp('hunting', Math.round(config.baseHp * 2 + target.level * 25));
      sound.playVictory();
      confetti({ particleCount: 45, spread: 70, origin: { y: 0.6 } });
      showToast(`🥩 Carcaça de ${config.name} colhida! +${meatQty} Carne, +${hideQty} Couro, +${boneQty} Ossos adicionados à mochila.`);

      // Remove carcass from world
      setDinos((prev) => prev.filter((d) => d.id !== dinoId));
      setSelectedDino(null);
    },
    [user, dinos, addItemToInventory, awardXp, showToast]
  );

  const tranquilizeDino = useCallback(
    (dinoId: string) => {
      if (!user) return;
      if (respawnInvisibilityRemaining > 0) {
        showToast('🛡️ Você está sob Camuflagem Pós-Morte! Cancele-a ou aguarde o tempo expirar para disparar sedativos.');
        return;
      }
      const target = dinos.find((d) => d.id === dinoId);
      if (!target || target.isDead) return;

      const config = ARK_ISLAND_DINOSAURS[target.speciesId] || ARK_ISLAND_DINOSAURS.parasaur;
      const torporApplied = Math.round(35 + Math.random() * 25);
      const newTorpor = Math.min(target.maxTorpor || 100, target.torpor + torporApplied);
      sound.playTranquilizer();

      const isNowUnconscious = newTorpor >= (target.maxTorpor || 100) * 0.75;
      const updatedDino: LiveDinosaur = {
        ...target,
        torpor: newTorpor,
        isUnconscious: isNowUnconscious || target.isUnconscious,
        state: isNowUnconscious ? 'sleeping' : (config.diet === 'herbivore' ? 'fleeing' : 'attacking'),
        currentSpeed: isNowUnconscious ? 0 : target.currentSpeed,
      };

      setDinos((prev) => prev.map((d) => (d.id === dinoId ? updatedDino : d)));
      setSelectedDino(updatedDino);

      if (isNowUnconscious && !target.isUnconscious) {
        sound.playLevelUp();
        showToast(`💤 ${config.name} desmaiou e está dormindo no chão! (Torpor > 75%). Pronto para ser domesticado.`);
      } else {
        showToast(`🎯 Dardo sedativo aplicado (+${torporApplied} Torpor em ${config.name})!`);
      }

      sendWsMessage({
        type: 'tranquilize_dino',
        dinoId,
        torporDamage: torporApplied,
      });
    },
    [user, dinos, respawnInvisibilityRemaining, showToast, sendWsMessage]
  );

  // Feed unconscious dinosaur to build taming inventory (ARK Style Taming)
  const addFoodToTaming = useCallback(
    (dinoId: string, itemId: string, quantity: number = 1) => {
      if (!user) return;
      const target = dinos.find((d) => d.id === dinoId);
      if (!target || !target.isUnconscious) {
        showToast('O dinossauro precisa estar inconsciente para você colocar alimentos no inventário!');
        return;
      }

      const invSlot = user.inventory.find((s) => s.item.id === itemId);
      if (!invSlot || invSlot.quantity < quantity) {
        showToast('Quantidade insuficiente deste item na sua mochila.');
        return;
      }

      const itemInfo = ITEMS_DATABASE[itemId];
      if (!itemInfo) return;

      // Remove from player inventory
      removeItemFromInventory(itemId, quantity);

      // Add to dino taming inventory
      let updatedInv: any[] = [];
      let updatedDinoObj: LiveDinosaur | null = null;
      setDinos((prev) =>
        prev.map((d) => {
          if (d.id !== dinoId) return d;
          const currentInv = d.tamingInventory ? [...d.tamingInventory] : [];
          const existing = currentInv.find((f) => f.itemId === itemId);
          if (existing) {
            existing.quantity += quantity;
          } else {
            currentInv.push({
              itemId,
              itemName: itemInfo.name,
              icon: itemInfo.icon || '🍖',
              quantity,
            });
          }
          updatedInv = currentInv;
          updatedDinoObj = {
            ...d,
            tamingInventory: currentInv,
          };
          return updatedDinoObj;
        })
      );

      if (updatedDinoObj) {
        setSelectedDino(updatedDinoObj);
      }

      // Sync via WebSocket immediately
      sendWsMessage({
        type: 'update_dino',
        dinoId,
        updates: { tamingInventory: updatedInv },
      });

      sound.playCook();
      showToast(`🥩 Adicionado ${quantity}x ${itemInfo.name} ao inventário de domesticação!`, 'taming');
    },
    [user, dinos, removeItemFromInventory, showToast, sendWsMessage]
  );

  // Administer Narcotic / Sedative to keep unconscious dino asleep
  const addNarcoticToTaming = useCallback(
    (dinoId: string, itemId: string, quantity: number = 1) => {
      if (!user) return;
      const target = dinos.find((d) => d.id === dinoId);
      if (!target || !target.isUnconscious) {
        showToast('O dinossauro não está inconsciente.');
        return;
      }

      const invSlot = user.inventory.find((s) => s.item.id === itemId);
      if (!invSlot || invSlot.quantity < quantity) {
        showToast('Você não possui este sedativo na mochila.');
        return;
      }

      removeItemFromInventory(itemId, quantity);

      // Boost torpor
      const torporGain = (itemId === 'narcotic' ? 50 : 15) * quantity;
      const newTorporVal = Math.min(target.maxTorpor || 100, target.torpor + torporGain);
      const updatedDinoObj: LiveDinosaur = {
        ...target,
        torpor: newTorporVal,
      };

      setDinos((prev) => prev.map((d) => (d.id === dinoId ? updatedDinoObj : d)));
      setSelectedDino(updatedDinoObj);

      sendWsMessage({
        type: 'update_dino',
        dinoId,
        updates: { torpor: newTorporVal },
      });

      sound.playTranquilizer();
      showToast(`💤 Sedativo administrado (+${torporGain} Torpor)! O dinossauro permanecerá dormindo.`, 'taming');
    },
    [user, dinos, removeItemFromInventory, showToast, sendWsMessage]
  );

  const tameDino = useCallback(
    (dinoId: string) => {
      if (!user) return;
      if (respawnInvisibilityRemaining > 0) {
        showToast('🛡️ Você está sob Camuflagem Pós-Morte! Cancele-a para domesticar.');
        return;
      }
      const target = dinos.find((d) => d.id === dinoId);
      if (!target) return;

      const config = ARK_ISLAND_DINOSAURS[target.speciesId] || ARK_ISLAND_DINOSAURS.parasaur;

      // Create Cryopod Item to put the dinosaur in user's inventory
      const cryopodItem: GameItem = {
        id: `cryopod_${target.speciesId}_${Date.now()}`,
        name: `Criocápsula: ${config.name} Nv.${target.level}`,
        description: `Criocápsula holográfica contendo um ${config.name} domesticado (Nível ${target.level}, HP Máx ${target.maxHp}, Dano ${config.baseAttack}). Use a partir da mochila quando desejar invocá-lo!`,
        icon: '🦕',
        rarity: target.level >= 50 ? 'legendary' : target.level >= 25 ? 'epic' : 'rare',
        category: 'consumable',
        value: target.level * 75 + 250,
        stackable: false,
      };

      // Add Cryopod to inventory (DOES NOT ENTER ACTIVE PARTY DIRECTLY)
      addItemToInventory(cryopodItem, 1);

      // Feedback & Celebrations
      sound.playLevelUp();
      confetti({ particleCount: 75, spread: 85, origin: { y: 0.6 } });
      showToast(
        `🌟 ${config.name} Nv.${target.level} foi 100% DOMESTICADO e transformado em Criocápsula na sua Mochila!`,
        'taming'
      );

      awardXp('hunting', 450);
      awardXp('combat', 350);

      // Remove from wild scene and server via WS
      sendWsMessage({
        type: 'remove_dino',
        dinoId,
      });

      setDinos((prev) => prev.filter((d) => d.id !== dinoId));
      setSelectedDino(null);
    },
    [user, dinos, respawnInvisibilityRemaining, addItemToInventory, awardXp, showToast, sendWsMessage]
  );

  // Send companion to harvest a specific natural resource node with size-based reach
  const sendCompanionToHarvest = useCallback(
    (node: ResourceNode) => {
      if (!activeCompanion || !activeCompanion.isSummoned) {
        showToast('Você precisa ter um dinossauro companheiro invocado ao seu lado!');
        return;
      }

      if (activeCompanion.currentWeight >= activeCompanion.maxWeight) {
        showToast(`⚠️ ${activeCompanion.customName} está sobrecarregado (Carga Máxima)! Descarregue o alforje primeiro.`);
        return;
      }

      const reach = activeCompanion.harvestReachMeters || getDinoHarvestReach(activeCompanion.speciesId);

      setActiveCompanion((prev) => {
        if (!prev) return null;
        return {
          ...prev,
          command: 'harvest',
          actionState: 'moving_to_target',
          actionProgress: 0,
          targetNodeId: node.id,
          targetNodeName: node.name,
          targetNodeLat: node.lat,
          targetNodeLng: node.lng,
          targetLat: node.lat,
          targetLng: node.lng,
        };
      });

      showToast(`🦕 ${activeCompanion.customName} está se movendo até "${node.name}" (Alcance de coleta: ${reach}m)!`, 'companion');
    },
    [activeCompanion, showToast]
  );

  const summonCompanion = useCallback(
    (cryopodItemId?: string) => {
      if (!user) return;
      if (activeCompanion && activeCompanion.isSummoned) {
        showToast(`🐾 ${activeCompanion.customName} já está ativo no mundo ao seu lado!`);
        setIsCompanionModalOpen(true);
        return;
      }

      // If existing active companion stored
      if (activeCompanion) {
        const updatedComp = {
          ...activeCompanion,
          isSummoned: true,
          lat: user.location.lat + 0.00004,
          lng: user.location.lng + 0.00004,
        };
        setActiveCompanion(updatedComp);
        sound.playLevelUp();
        confetti({ particleCount: 40, spread: 60 });
        showToast(`✨ ${activeCompanion.customName} saiu da Criocápsula e está pronto para agir!`);
        return;
      }

      // Search in inventory for cryopod
      const cryoSlot = user.inventory.find(
        (slot) =>
          slot.item.id === cryopodItemId ||
          slot.item.id.startsWith('cryopod_') ||
          slot.item.name.toLowerCase().includes('criocápsula')
      );

      if (cryoSlot) {
        // Parse species
        const idParts = cryoSlot.item.id.split('_');
        const species = idParts[1] || 'parasaur';
        const newComp = createTamedCompanionFromDino(
          species,
          15,
          user.location.lat + 0.00004,
          user.location.lng + 0.00004,
          cryoSlot.item.name.replace('Criocápsula: ', '').split(' Nv.')[0],
          cryoSlot.item.id
        );
        newComp.isSummoned = true;
        setActiveCompanion(newComp);
        sound.playLevelUp();
        confetti({ particleCount: 40, spread: 60 });
        showToast(`✨ ${newComp.customName} foi invocado e entrou para a sua Party!`);
      } else {
        showToast(`ℹ️ Nenhuma Criocápsula com dinossauro encontrada na mochila.`);
      }
    },
    [user, activeCompanion, showToast]
  );

  const recallCompanion = useCallback(() => {
    if (!activeCompanion) return;
    setActiveCompanion((prev) => (prev ? { ...prev, isSummoned: false } : null));
    setIsCompanionModalOpen(false);
    sound.playLevelUp();
    showToast(`✨ ${activeCompanion.customName} foi recolhido com segurança para a Criocápsula.`);
  }, [activeCompanion, showToast]);

  const setCompanionCommand = useCallback(
    (command: CompanionCommand) => {
      if (!activeCompanion) return;
      setActiveCompanion((prev) => (prev ? { ...prev, command } : null));
      const cmdLabels: Record<CompanionCommand, string> = {
        follow: '🏃 Seguir Jogador',
        harvest: '⛏️ Garimpar Recursos Próximos',
        guard: '🛡️ Modo Protetor / Guarda',
        stay: '🛑 Parar e Ficar Aqui',
      };
      showToast(`🐾 Comando alterado para: ${cmdLabels[command]}`);
    },
    [activeCompanion, showToast]
  );

  const setCompanionStance = useCallback(
    (stance: CompanionStance) => {
      if (!activeCompanion) return;
      setActiveCompanion((prev) => (prev ? { ...prev, stance } : null));
      showToast(`🐾 Postura alterada para: ${stance.toUpperCase()}`);
    },
    [activeCompanion, showToast]
  );

  // Active Companion Autonomous Harvesting & Movement Ticker (Runs every 1s)
  useEffect(() => {
    if (!activeCompanion || !activeCompanion.isSummoned || !user) return;

    const companionInterval = setInterval(() => {
      setActiveCompanion((comp) => {
        if (!comp || !comp.isSummoned) return comp;

        // If player is mounted on companion, sync position with player
        if (comp.isMounted) {
          return {
            ...comp,
            lat: user.location.lat,
            lng: user.location.lng,
            targetLat: user.location.lat,
            targetLng: user.location.lng,
            actionState: 'idle',
          };
        }

        const reach = comp.harvestReachMeters || getDinoHarvestReach(comp.speciesId);
        const distToPlayer = getDistanceMeters(comp.lat, comp.lng, user.location.lat, user.location.lng);

        // 1. If currently Encumbered (Full Backpack), stop harvesting and return to player
        if (comp.isEncumbered || comp.currentWeight >= comp.maxWeight) {
          if (distToPlayer > 5) {
            const headingToPlayer = Math.atan2(user.location.lat - comp.lat, user.location.lng - comp.lng);
            const stepLat = Math.cos(headingToPlayer) * 0.000045;
            const stepLng = Math.sin(headingToPlayer) * 0.000045;
            return {
              ...comp,
              lat: comp.lat + stepLat,
              lng: comp.lng + stepLng,
              actionState: 'returning_to_player',
              heading: headingToPlayer,
            };
          }
          return {
            ...comp,
            actionState: 'idle',
            command: 'follow',
          };
        }

        // 2. Autonomous Resource Seeking when Command is 'harvest'
        if (comp.command === 'harvest') {
          // If no target node or target depleted, find NEAREST matching resource node around companion!
          let targetNode = nodes.find((n) => n.id === comp.targetNodeId && !n.isDepleted);
          
          if (!targetNode) {
            // Find valid candidate nodes within 75m of companion
            const nearbyNodes = nodes
              .filter((n) => !n.isDepleted)
              .map((n) => ({
                node: n,
                dist: getDistanceMeters(comp.lat, comp.lng, n.lat, n.lng),
              }))
              .sort((a, b) => a.dist - b.dist);

            if (nearbyNodes.length > 0 && nearbyNodes[0].dist <= 75) {
              targetNode = nearbyNodes[0].node;
            }
          }

          if (targetNode) {
            const distToNode = getDistanceMeters(comp.lat, comp.lng, targetNode.lat, targetNode.lng);

            // Within size-based harvest reach (e.g. Bronto 26m, Rex 18m, Raptor 7m)
            if (distToNode <= reach) {
              const currentProg = (comp.actionProgress || 0) + 34; // 3 ticks to harvest

              if (currentProg >= 100) {
                // Yield harvest
                const harvestYield = generateCompanionHarvest(comp.harvestSpecialty, comp.level);
                const updatedInv = [...comp.inventory];

                harvestYield.items.forEach((item) => {
                  const existing = updatedInv.find((s) => s.itemId === item.itemId);
                  const dbItem = ITEMS_DATABASE[item.itemId];
                  if (existing) {
                    existing.quantity += item.quantity;
                  } else {
                    updatedInv.push({
                      itemId: item.itemId,
                      itemName: dbItem?.name || item.itemId,
                      itemIcon: dbItem?.icon || '📦',
                      quantity: item.quantity,
                      unitWeight: getItemUnitWeight(item.itemId),
                    });
                  }
                });

                const newWeight = calculateCompanionInventoryWeight(updatedInv);
                const isOver = newWeight >= comp.maxWeight;

                showToast(`🦕 ${comp.customName}: ${harvestYield.message}`, 'companion');

                return {
                  ...comp,
                  inventory: updatedInv,
                  currentWeight: newWeight,
                  isEncumbered: isOver,
                  actionState: isOver ? 'returning_to_player' : 'idle',
                  actionProgress: 0,
                  targetNodeId: null,
                  targetNodeName: null,
                };
              }

              return {
                ...comp,
                actionState: 'gathering',
                actionProgress: currentProg,
                targetNodeId: targetNode.id,
                targetNodeName: targetNode.name,
              };
            } else {
              // Move towards node
              const headingToNode = Math.atan2(targetNode.lat - comp.lat, targetNode.lng - comp.lng);
              const stepLat = Math.cos(headingToNode) * 0.000045;
              const stepLng = Math.sin(headingToNode) * 0.000045;

              return {
                ...comp,
                lat: comp.lat + stepLat,
                lng: comp.lng + stepLng,
                heading: headingToNode,
                actionState: 'moving_to_target',
                targetNodeId: targetNode.id,
                targetNodeName: targetNode.name,
              };
            }
          }
        }

        // 3. Normal Follow Player
        if (comp.command === 'follow') {
          if (distToPlayer > 8) {
            const headingToPlayer = Math.atan2(user.location.lat - comp.lat, user.location.lng - comp.lng);
            const stepLat = Math.cos(headingToPlayer) * 0.000045;
            const stepLng = Math.sin(headingToPlayer) * 0.000045;
            return {
              ...comp,
              lat: comp.lat + stepLat,
              lng: comp.lng + stepLng,
              heading: headingToPlayer,
              actionState: 'moving_to_target',
            };
          }
          return {
            ...comp,
            actionState: 'idle',
          };
        }

        return comp;
      });
    }, 1000);

    return () => clearInterval(companionInterval);
  }, [activeCompanion?.isSummoned, activeCompanion?.command, activeCompanion?.isMounted, user?.location.lat, user?.location.lng, nodes, showToast]);

  const unloadCompanionInventory = useCallback(() => {
    if (!activeCompanion || !user) return;

    if (activeCompanion.inventory.length === 0) {
      showToast(`ℹ️ O alforje do dinossauro já está vazio.`);
      return;
    }

    // Check distance between player and dinosaur
    const dist = getDistanceMeters(
      user.location.lat,
      user.location.lng,
      activeCompanion.lat,
      activeCompanion.lng
    );

    if (dist > 15 && !activeCompanion.isMounted) {
      showToast(`⚠️ O dinossauro está a ${dist}m de distância! Aproxime-se dele ou chame-o para seguir antes de descarregar.`);
      return;
    }

    const itemsToTransfer = [...activeCompanion.inventory];
    let totalItems = 0;

    itemsToTransfer.forEach((slot) => {
      const dbItem = ITEMS_DATABASE[slot.itemId] || {
        id: slot.itemId,
        name: slot.itemName,
        description: 'Recurso coletado por companheiro dinossauro.',
        category: 'resource',
        rarity: 'common',
        icon: slot.itemIcon || 'Box',
        value: 20,
        stackable: true,
      };
      addItemToInventory(dbItem as GameItem, slot.quantity);
      totalItems += slot.quantity;
    });

    const clearedWeight = activeCompanion.currentWeight;

    setActiveCompanion((prev) =>
      prev
        ? {
            ...prev,
            inventory: [],
            currentWeight: 0,
            isEncumbered: false,
          }
        : null
    );

    sound.playCoins();
    showToast(
      `📦 Descarregados ${totalItems} itens (${clearedWeight}kg) do alforje diretamente para a sua mochila!`
    );
  }, [activeCompanion, user, addItemToInventory, showToast]);

  // Mount & Dismount Companion System
  const mountCompanion = useCallback(() => {
    if (!activeCompanion || !activeCompanion.isSummoned || !user) return;

    if (!activeCompanion.isRideable) {
      showToast(`⚠️ ${activeCompanion.customName} não possui porte para ser montado!`);
      return;
    }

    const dist = getDistanceMeters(user.location.lat, user.location.lng, activeCompanion.lat, activeCompanion.lng);
    if (dist > 16) {
      showToast(`⚠️ Aproxime-se de ${activeCompanion.customName} para montar (${dist}m de distância).`);
      return;
    }

    setActiveCompanion((prev) => (prev ? { ...prev, isMounted: true, command: 'follow' } : null));
    sound.playLevelUp();
    confetti({ particleCount: 35, spread: 50 });
    showToast(`🏇 Você montou em ${activeCompanion.customName}! Velocidade de locomoção ampliada.`);
  }, [activeCompanion, user, showToast]);

  const dismountCompanion = useCallback(() => {
    if (!activeCompanion) return;
    setActiveCompanion((prev) => (prev ? { ...prev, isMounted: false } : null));
    showToast(`🦶 Você desmontou de ${activeCompanion.customName}.`);
  }, [activeCompanion, showToast]);

  const feedCompanion = useCallback(() => {
    if (!activeCompanion || !user) return;
    if (activeCompanion.hp >= activeCompanion.maxHp) {
      showToast(`❤️ ${activeCompanion.customName} já está com a vida cheia!`);
      return;
    }

    // Find food in user inventory
    const foodSlot = user.inventory.find(
      (s) =>
        s.item.id === 'raw_meat' ||
        s.item.id === 'raw_prime_meat' ||
        s.item.id === 'herb_marigold' ||
        s.item.id === 'raw_salmon'
    );

    if (!foodSlot || foodSlot.quantity <= 0) {
      showToast(`ℹ️ Você não tem carnes ou ervas frescas na mochila para alimentar o dinossauro.`);
      return;
    }

    // Deduct 1 food
    discardItem(foodSlot.item.id, 1);

    // Heal companion
    const healAmount = foodSlot.item.id === 'raw_prime_meat' ? 120 : 60;
    setActiveCompanion((prev) =>
      prev
        ? {
            ...prev,
            hp: Math.min(prev.maxHp, prev.hp + healAmount),
          }
        : null
    );

    sound.playCook();
    showToast(`🍖 Você alimentou ${activeCompanion.customName} (+${healAmount} HP)!`);
  }, [activeCompanion, user, discardItem, showToast]);

  const renameCompanion = useCallback(
    (newName: string) => {
      if (!activeCompanion) return;
      setActiveCompanion((prev) => (prev ? { ...prev, customName: newName } : null));
      showToast(`🐾 Nome do dinossauro atualizado para: "${newName}"!`);
    },
    [activeCompanion, showToast]
  );

  // Player-to-Player Interaction Callbacks
  const selectPlayer = useCallback((player: OnlinePlayer | null) => {
    setSelectedPlayer(player);
  }, []);

  const startDuelChallenge = useCallback((targetPlayerId: string) => {
    if (!user) return;
    const target = nearbyPlayers.find((p) => p.playerId === targetPlayerId);
    if (!target) {
      showToast('Jogador não encontrado nas redondezas para duelo.');
      return;
    }
    setDuelSession({
      targetPlayerId: target.playerId,
      targetUsername: target.username,
      status: 'pending_outgoing',
      myHp: user.hp,
      myMaxHp: user.maxHp,
      opponentHp: 100,
      opponentMaxHp: 100,
    });
    sendWsMessage({
      type: 'duel_request',
      targetPlayerId: target.playerId,
    });
    showToast(`⚔️ Desafio de duelo enviado para ${target.username}!`);
  }, [user, nearbyPlayers, sendWsMessage, showToast]);

  const respondToDuel = useCallback((accepted: boolean) => {
    if (!duelSession) return;
    sendWsMessage({
      type: 'duel_response',
      targetPlayerId: duelSession.targetPlayerId,
      accepted,
    });
    if (accepted) {
      setDuelSession((prev) => prev ? { ...prev, status: 'active', startedAt: Date.now() } : null);
      showToast(`⚔️ Você aceitou o duelo contra ${duelSession.targetUsername}!`);
      sound.playSlash();
    } else {
      setDuelSession(null);
      showToast('Duelo recusado.');
    }
  }, [duelSession, sendWsMessage, showToast]);

  const attackInDuel = useCallback(() => {
    if (!user || !duelSession || duelSession.status !== 'active') return;
    const combatLvl = user.skills.combat?.level || 1;
    const weaponDmg = user.equipment?.weapon?.stats?.attack || 15;
    const damage = Math.max(8, Math.round((weaponDmg + combatLvl * 2) * (0.8 + Math.random() * 0.4)));
    sound.playSlash();

    const newOppHp = Math.max(0, duelSession.opponentHp - damage);
    sendWsMessage({
      type: 'duel_action',
      targetPlayerId: duelSession.targetPlayerId,
      damage,
    });

    if (newOppHp <= 0) {
      sendWsMessage({
        type: 'duel_end',
        targetPlayerId: duelSession.targetPlayerId,
        winnerId: user.uid,
      });
      sound.playLevelUp();
      showToast(`🏆 Vitória no duelo contra ${duelSession.targetUsername}!`);
      awardXp('combat', 180);
      setDuelSession((prev) => prev ? { ...prev, opponentHp: 0, status: 'finished', winnerId: user.uid } : null);
    } else {
      setDuelSession((prev) => prev ? { ...prev, opponentHp: newOppHp } : null);
      showToast(`⚔️ Você desferiu ${damage} de dano em ${duelSession.targetUsername}!`);
    }
  }, [user, duelSession, sendWsMessage, awardXp, showToast]);

  const forfeitDuel = useCallback(() => {
    if (!duelSession) return;
    sendWsMessage({
      type: 'duel_end',
      targetPlayerId: duelSession.targetPlayerId,
      winnerId: duelSession.targetPlayerId,
    });
    setDuelSession(null);
    showToast('Você desistiu do duelo.');
  }, [duelSession, sendWsMessage, showToast]);

  const inviteToParty = useCallback((targetPlayerId: string) => {
    const target = nearbyPlayers.find((p) => p.playerId === targetPlayerId);
    if (!target) return;
    sendWsMessage({
      type: 'party_invite',
      targetPlayerId,
    });
    showToast(`🛡️ Convite de grupo enviado para ${target.username}!`);
  }, [nearbyPlayers, sendWsMessage, showToast]);

  const respondToParty = useCallback((accepted: boolean) => {
    if (!selectedPlayer) return;
    sendWsMessage({
      type: 'party_response',
      targetPlayerId: selectedPlayer.playerId,
      accepted,
    });
    if (accepted && user) {
      setParty((prev) => [
        ...prev,
        {
          playerId: selectedPlayer.playerId,
          username: selectedPlayer.username,
          avatarUrl: selectedPlayer.avatarUrl,
          combatLevel: selectedPlayer.combatLevel,
          lat: selectedPlayer.lat,
          lng: selectedPlayer.lng,
          isLeader: false,
        },
      ]);
      showToast(`🛡️ Você entrou no grupo com ${selectedPlayer.username}!`);
    }
  }, [selectedPlayer, user, sendWsMessage, showToast]);

  const leaveParty = useCallback(() => {
    setParty([]);
    showToast('Você saiu do grupo.');
  }, [showToast]);

  const startTrade = useCallback((targetPlayerId: string) => {
    const target = nearbyPlayers.find((p) => p.playerId === targetPlayerId);
    if (!target) return;
    setTradeSession({
      targetPlayerId,
      targetUsername: target.username,
      status: 'pending_outgoing',
      myItems: [],
      myGold: 0,
      myConfirmed: false,
      opponentItems: [],
      opponentGold: 0,
      opponentConfirmed: false,
    });
    sendWsMessage({
      type: 'trade_request',
      targetPlayerId,
    });
    showToast(`💰 Proposta de negociação enviada para ${target.username}!`);
  }, [nearbyPlayers, sendWsMessage, showToast]);

  const respondToTrade = useCallback((accepted: boolean) => {
    if (!tradeSession) return;
    sendWsMessage({
      type: 'trade_response',
      targetPlayerId: tradeSession.targetPlayerId,
      accepted,
    });
    if (accepted) {
      setTradeSession((prev) => prev ? { ...prev, status: 'active' } : null);
      showToast(`💰 Negociação iniciada com ${tradeSession.targetUsername}!`);
    } else {
      setTradeSession(null);
      showToast('Negociação recusada.');
    }
  }, [tradeSession, sendWsMessage, showToast]);

  const addItemToTrade = useCallback((item: GameItem, quantity: number) => {
    if (!tradeSession || tradeSession.status !== 'active') return;
    setTradeSession((prev) => {
      if (!prev) return null;
      const updated = [...prev.myItems, { item, quantity }];
      sendWsMessage({
        type: 'trade_update',
        targetPlayerId: prev.targetPlayerId,
        myItems: updated,
        myGold: prev.myGold,
      });
      return { ...prev, myItems: updated, myConfirmed: false };
    });
  }, [tradeSession, sendWsMessage]);

  const confirmTrade = useCallback(() => {
    if (!tradeSession || tradeSession.status !== 'active') return;
    setTradeSession((prev) => {
      if (!prev) return null;
      sendWsMessage({
        type: 'trade_confirm',
        targetPlayerId: prev.targetPlayerId,
      });
      showToast('Você confirmou a troca! Aguardando o parceiro...');
      return { ...prev, myConfirmed: true };
    });
  }, [tradeSession, sendWsMessage, showToast]);

  const cancelTrade = useCallback(() => {
    if (tradeSession) {
      sendWsMessage({
        type: 'trade_cancel',
        targetPlayerId: tradeSession.targetPlayerId,
      });
      setTradeSession(null);
      showToast('Negociação cancelada.');
    }
  }, [tradeSession, sendWsMessage, showToast]);

  const sendPlayerEmote = useCallback((emote: string) => {
    sendWsMessage({
      type: 'player_emote',
      emote,
    });
  }, [sendWsMessage]);

  const sendChatMessageRealtime = useCallback((text: string, category: string = 'player', targetPlayerId?: string) => {
    sendWsMessage({
      type: 'chat_message',
      text,
      category,
      targetPlayerId,
    });
  }, [sendWsMessage]);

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
        constructionBlocks,
        worldFeatures,
        syncWorldFeatures,
        previewConstructionBlock,
        placeConstructionBlock,
        removeConstructionBlock,
        clearOwnConstruction,
        isPlayerSheltered,
        isStealthActive,
        respawnInvisibilityRemaining,
        isRespawnModalOpen,
        toggleStealth,
        respawnPlayer,
        cancelInvisibility,
        dinos,
        herds,
        selectedDino,
        isDossierOpen,
        dossierSpeciesId,
        selectDino,
        openDossier,
        closeDossier,
        attackDino,
        tranquilizeDino,
        tameDino,
        harvestDinoCarcass,
        activeCompanion,
        isCompanionModalOpen,
        setIsCompanionModalOpen,
        summonCompanion,
        recallCompanion,
        setCompanionCommand,
        setCompanionStance,
        unloadCompanionInventory,
        feedCompanion,
        renameCompanion,
        mountCompanion,
        dismountCompanion,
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
        chatLogs,
        addChatMessage,
        addFoodToTaming,
        addNarcoticToTaming,
        sendCompanionToHarvest,
        communityDiscoveries,
        boardMessages,
        activeRaids,
        shareDiscovery,
        postBoardMessage,
        startRaid,
        joinRaid,
        refreshCommunityData,
        nearbyPlayers,
        selectedPlayer,
        selectPlayer,
        duelSession,
        startDuelChallenge,
        respondToDuel,
        attackInDuel,
        forfeitDuel,
        party,
        inviteToParty,
        respondToParty,
        leaveParty,
        tradeSession,
        startTrade,
        respondToTrade,
        addItemToTrade,
        confirmTrade,
        cancelTrade,
        sendPlayerEmote,
        sendChatMessageRealtime,
        registerAccount,
        loginAccount,
        isLocationModalOpen,
        setIsLocationModalOpen,
        resolveUserInitialLocation,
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
