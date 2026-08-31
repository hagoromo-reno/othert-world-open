import React, { useEffect, useRef, useState, useMemo } from 'react';
import L from 'leaflet';
import {
  Compass,
  MapPin,
  Flame,
  TreePine,
  Pickaxe,
  Fish,
  Flower2,
  Footprints,
  Sparkles,
  Swords,
  Skull,
  Navigation,
  Globe,
  Radio,
  Zap,
  Filter,
  Crosshair,
  Layers,
  ChevronDown,
  LocateFixed,
} from 'lucide-react';
import { useGame } from '../../context/GameContext';
import { BIOMES_INFO, SKILLS_CONFIG } from '../../data/gameData';
import { ARK_ISLAND_DINOSAURS } from '../../data/arkDinosaurDatabase';
import { calculateCombatLevel, getDistanceMeters } from '../../utils/gameMath';
import { BiomeType, ResourceNode } from '../../types/game';
import { LiveDinosaur } from '../../types/dinosaur';

// Custom Lucide to SVG helper string for Leaflet DivIcon
function getNodeIconSvg(type: string, rarity: string, isWithinRange: boolean): string {
  let color = '#22c55e';
  let emoji = '🌲';
  let label = 'Madeira';
  
  if (type === 'woodcutting') {
    color = '#16a34a';
    emoji = '🪵';
    label = 'Madeira';
  } else if (type === 'mining') {
    color = '#f59e0b';
    emoji = '⛏️';
    label = 'Minério';
  } else if (type === 'fishing') {
    color = '#0284c7';
    emoji = '🐟';
    label = 'Pesca';
  } else if (type === 'foraging') {
    color = '#84cc16';
    emoji = '🌿';
    label = 'Coleta';
  } else if (type === 'hunting') {
    color = '#ea580c';
    emoji = '🐾';
    label = 'Caça';
  } else {
    color = '#c084fc';
    emoji = '✨';
    label = 'Arcano';
  }

  const borderClass =
    rarity === 'legendary'
      ? 'border-yellow-400 shadow-yellow-500/60'
      : rarity === 'epic'
      ? 'border-purple-400 shadow-purple-500/60'
      : rarity === 'rare'
      ? 'border-blue-400 shadow-blue-500/60'
      : 'border-stone-600 shadow-black/60';

  if (isWithinRange) {
    return `
      <div class="relative group cursor-pointer flex flex-col items-center justify-center -translate-x-1/2 -translate-y-1/2 in-range-node-glow">
        <!-- In-range badge -->
        <span class="text-[9px] font-black uppercase tracking-tighter bg-emerald-500 text-stone-950 px-1.5 py-0.2 rounded-full shadow-md -mb-1 z-10 border border-emerald-300">
          No Alcance
        </span>
        <div class="w-11 h-11 rounded-2xl bg-stone-900 border-2 border-emerald-400 shadow-xl shadow-emerald-950 flex items-center justify-center text-lg transform hover:scale-110 transition-transform">
          <span>${emoji}</span>
        </div>
        <div class="w-2 h-2 bg-emerald-500 rounded-full mt-0.5 animate-ping"></div>
      </div>
    `;
  }

  return `
    <div class="relative group cursor-pointer flex flex-col items-center justify-center -translate-x-1/2 -translate-y-1/2 opacity-85 hover:opacity-100 transition-opacity">
      <div class="w-9 h-9 rounded-xl bg-stone-950/90 border ${borderClass} shadow-md flex items-center justify-center text-sm transform hover:scale-115 transition-transform duration-200">
        <span>${emoji}</span>
      </div>
    </div>
  `;
}

type NodeFilterCategory = 'all' | 'woodcutting' | 'mining' | 'fishing' | 'foraging' | 'hunting' | 'dungeon' | 'dino';

export const GameMap: React.FC = () => {
  const {
    user,
    nodes,
    dungeons,
    currentBiome,
    selectNode,
    selectDungeon,
    startGathering,
    enterDungeon,
    isGathering,
    gatheringProgress,
    gatheringNodeId,
    teleportToBiome,
    isGpsActive,
    gpsAccuracy,
    setViewMode,
    setIsCustomizerOpen,
    dinos,
    selectDino,
    openDossier,
    activeCompanion,
    setIsCompanionModalOpen,
    returnToGps,
    hasMovedVirtually,
    sendCompanionToHarvest,
    nearbyPlayers,
  } = useGame();


  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const markersGroupRef = useRef<L.LayerGroup | null>(null);
  const otherPlayersGroupRef = useRef<L.LayerGroup | null>(null);
  const playerMarkerRef = useRef<L.Marker | null>(null);
  const playerCircleRef = useRef<L.Circle | null>(null);

  const [selectedMapNode, setSelectedMapNode] = useState<ResourceNode | null>(null);
  const [showBiomeSelector, setShowBiomeSelector] = useState(false);
  const [activeFilter, setActiveFilter] = useState<NodeFilterCategory>('all');
  const [mapStyle, setMapStyle] = useState<'rpg' | 'light'>('rpg');

  const biomeInfo = BIOMES_INFO[currentBiome] || BIOMES_INFO.primeval_forest;

  const playerCombatLevel = useMemo(() => {
    return user?.skills ? calculateCombatLevel(user.skills) : 3;
  }, [user?.skills]);

  // Recenter map smoothly onto player
  const centerOnPlayer = () => {
    if (!mapInstanceRef.current || !user) return;
    mapInstanceRef.current.setView([user.location.lat, user.location.lng], 17, {
      animate: true,
      duration: 0.6,
    });
  };

  // Initialize Leaflet Map
  useEffect(() => {
    if (!mapContainerRef.current || mapInstanceRef.current) return;

    const initialLat = user?.location.lat || -23.5874;
    const initialLng = user?.location.lng || -46.6576;

    const map = L.map(mapContainerRef.current, {
      center: [initialLat, initialLng],
      zoom: 17,
      zoomControl: false,
      attributionControl: true,
      maxZoom: 19,
      minZoom: 14,
    });

    // High quality clean OpenStreetMap tiles with fast subdomains
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      subdomains: ['a', 'b', 'c'],
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    }).addTo(map);

    L.control.zoom({ position: 'bottomright' }).addTo(map);

    const markersGroup = L.layerGroup().addTo(map);
    markersGroupRef.current = markersGroup;
    const otherPlayersGroup = L.layerGroup().addTo(map);
    otherPlayersGroupRef.current = otherPlayersGroup;
    mapInstanceRef.current = map;

    // Trigger map container resize calculation after mount
    setTimeout(() => {
      map.invalidateSize();
    }, 150);

    return () => {
      map.remove();
      mapInstanceRef.current = null;
    };
  }, []);

  // Update Player Marker & GPS radar range circle (75m gathering radius)
  useEffect(() => {
    if (!mapInstanceRef.current || !user) return;

    const { lat, lng } = user.location;

    // Pan map smoothly to player
    mapInstanceRef.current.panTo([lat, lng], { animate: true, duration: 0.4 });

    // High-visibility Player Hero Avatar Marker
    const playerIcon = L.divIcon({
      className: 'custom-player-hero-marker',
      html: `
        <div class="relative flex flex-col items-center justify-center select-none -translate-x-1/2 -translate-y-1/2 pointer-events-auto">
          <!-- Overhead VOCÊ Hero Badge -->
          <div class="mb-1 flex items-center gap-1 px-2 py-0.5 rounded-full bg-gradient-to-r from-amber-500 via-yellow-400 to-amber-500 border-2 border-stone-950 shadow-2xl shadow-amber-500/80 z-20">
            <span class="w-2 h-2 rounded-full bg-stone-950 animate-ping"></span>
            <span class="text-[10px] font-black text-stone-950 tracking-wider uppercase">
              VOCÊ • Nvl ${playerCombatLevel}
            </span>
          </div>

          <!-- Hero Avatar Node & Radar Beacon Wave -->
          <div class="relative flex items-center justify-center">
            <!-- Pulsing Multi-Ring Radar Beacon -->
            <div class="absolute w-28 h-28 rounded-full border-2 border-amber-400/60 bg-amber-400/15 player-beacon-ping"></div>
            <div class="absolute w-16 h-16 rounded-full border border-yellow-300/40 bg-yellow-400/20"></div>

            <!-- Avatar Container -->
            <div class="relative w-14 h-14 rounded-full border-3 border-amber-400 bg-stone-950 shadow-2xl overflow-hidden flex items-center justify-center z-10 player-hero-float">
              <img src="${user.avatarUrl}" alt="${user.displayName}" class="w-full h-full object-cover" />
            </div>

            <!-- Heading / Direction Triangle Indicator -->
            <div class="absolute -bottom-2 w-0 h-0 border-l-[6px] border-l-transparent border-r-[6px] border-r-transparent border-t-[8px] border-t-amber-400 filter drop-shadow z-20"></div>
          </div>
        </div>
      `,
      iconSize: [120, 110],
      iconAnchor: [60, 65],
    });

    if (!playerMarkerRef.current) {
      playerMarkerRef.current = L.marker([lat, lng], {
        icon: playerIcon,
        zIndexOffset: 10000,
      }).addTo(mapInstanceRef.current);
    } else {
      playerMarkerRef.current.setLatLng([lat, lng]);
      playerMarkerRef.current.setIcon(playerIcon);
    }

    // 75m interaction range circle
    if (!playerCircleRef.current) {
      playerCircleRef.current = L.circle([lat, lng], {
        radius: 75,
        color: '#f59e0b',
        weight: 2,
        opacity: 0.65,
        fillColor: '#f59e0b',
        fillOpacity: 0.08,
        dashArray: '6, 8',
      }).addTo(mapInstanceRef.current);
    } else {
      playerCircleRef.current.setLatLng([lat, lng]);
    }
  }, [user?.location.lat, user?.location.lng, user?.avatarUrl, user?.displayName, playerCombatLevel]);

  // Render Nearby Online Players with custom animated multiplayer markers
  useEffect(() => {
    if (!mapInstanceRef.current || !otherPlayersGroupRef.current) return;
    otherPlayersGroupRef.current.clearLayers();

    nearbyPlayers.forEach((player) => {
      const otherPlayerIcon = L.divIcon({
        className: 'custom-other-player-marker',
        html: `
          <div class="relative flex flex-col items-center justify-center select-none -translate-x-1/2 -translate-y-1/2 pointer-events-auto cursor-pointer group">
            <!-- Overhead Player Nameplate -->
            <div class="mb-1 flex items-center gap-1 px-2 py-0.5 rounded-full bg-stone-900/95 border-2 border-sky-400 shadow-xl z-20">
              <span class="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-ping"></span>
              <span class="text-[9px] font-black text-stone-100 uppercase tracking-tight">
                ${player.username} • Nvl ${player.combatLevel}
              </span>
            </div>

            <!-- Avatar Node & Radar Beacon Wave -->
            <div class="relative flex items-center justify-center">
              <div class="absolute w-14 h-14 rounded-full border border-sky-400/50 bg-sky-400/10 animate-ping" style="animation-duration: 3s"></div>
              <div class="w-9 h-9 rounded-full border-2 border-sky-400 bg-stone-950 shadow-2xl overflow-hidden flex items-center justify-center">
                <img src="${player.avatarUrl}" class="w-full h-full object-cover" />
              </div>
            </div>
          </div>
        `,
        iconSize: [100, 70],
        iconAnchor: [50, 45],
      });

      L.marker([player.lat, player.lng], {
        icon: otherPlayerIcon,
        zIndexOffset: 8000,
      }).addTo(otherPlayersGroupRef.current!);
    });
  }, [nearbyPlayers]);

  // Render Resource Nodes & Dungeon Portals filtered cleanly
  useEffect(() => {
    if (!mapInstanceRef.current || !markersGroupRef.current || !user) return;

    markersGroupRef.current.clearLayers();

    // Filter nodes based on active category
    const filteredNodes = nodes.filter((node) => {
      if (activeFilter === 'all') return true;
      if (activeFilter === 'dungeon') return false;
      return node.type === activeFilter;
    });

    // Render Nodes
    filteredNodes.forEach((node) => {
      const dist = getDistanceMeters(user.location.lat, user.location.lng, node.lat, node.lng);
      const isWithinRange = dist <= 75;

      const nodeIcon = L.divIcon({
        className: 'custom-node-icon',
        html: getNodeIconSvg(node.type, node.rarity, isWithinRange),
        iconSize: [60, 60],
        iconAnchor: [30, 30],
      });

      const marker = L.marker([node.lat, node.lng], {
        icon: nodeIcon,
        zIndexOffset: isWithinRange ? 500 : 100,
      });

      marker.on('click', () => {
        setSelectedMapNode(node);
        selectNode(node);
      });
      markersGroupRef.current?.addLayer(marker);
    });

    // Render Dungeons if filter is 'all' or 'dungeon'
    if (activeFilter === 'all' || activeFilter === 'dungeon') {
      dungeons.forEach((dung) => {
        const dist = getDistanceMeters(user.location.lat, user.location.lng, dung.lat, dung.lng);
        const isWithinDungRange = dist <= 100;

        const dungIcon = L.divIcon({
          className: 'custom-dungeon-icon',
          html: `
            <div class="relative group cursor-pointer flex flex-col items-center justify-center -translate-x-1/2 -translate-y-1/2 animate-bounce" style="animation-duration: 2.8s;">
              <span class="text-[9px] font-black uppercase tracking-wider bg-rose-600 text-white px-2 py-0.5 rounded-full shadow-lg border border-rose-400 mb-0.5">
                ⚔️ Dungeon (Nvl ${dung.minLevel}+)
              </span>
              <div class="w-12 h-12 rounded-2xl bg-stone-950 border-2 border-red-500 shadow-2xl shadow-red-950 flex flex-col items-center justify-center text-red-400">
                <Skull class="w-6 h-6 text-red-400" />
              </div>
            </div>
          `,
          iconSize: [110, 80],
          iconAnchor: [55, 40],
        });

        const dungMarker = L.marker([dung.lat, dung.lng], {
          icon: dungIcon,
          zIndexOffset: 800,
        });

        dungMarker.on('click', () => {
          selectDungeon(dung);
        });
        markersGroupRef.current?.addLayer(dungMarker);
      });
    }

    // Render Dinosaurs if filter is 'all' or 'dino'
    if (activeFilter === 'all' || activeFilter === 'dino') {
      const safeDinos = Array.isArray(dinos) ? dinos : [];
      safeDinos.forEach((dino) => {
        const config = ARK_ISLAND_DINOSAURS[dino.speciesId] || ARK_ISLAND_DINOSAURS.parasaur;
        const dist = getDistanceMeters(user.location.lat, user.location.lng, dino.lat, dino.lng);
        const isWithinDinoRange = dist <= 50;

        const dietBg =
          config.diet === 'carnivore'
            ? 'border-red-500 bg-red-950/80 text-red-300'
            : config.diet === 'piscivore'
            ? 'border-cyan-500 bg-cyan-950/80 text-cyan-300'
            : 'border-emerald-500 bg-emerald-950/80 text-emerald-300';

        const stateEmoji =
          dino.state === 'attacking'
            ? '🔥'
            : dino.state === 'fleeing'
            ? '💨'
            : dino.state === 'hunting'
            ? '🎯'
            : dino.isUnconscious
            ? '💤'
            : dino.isTamed
            ? '🌟'
            : '🌿';

        const dinoIcon = L.divIcon({
          className: 'custom-dino-icon',
          html: `
            <div class="relative group cursor-pointer flex flex-col items-center justify-center -translate-x-1/2 -translate-y-1/2">
              <span class="text-[8px] font-black uppercase tracking-tight px-1.5 py-0.2 rounded-full shadow-md border ${dietBg} whitespace-nowrap mb-0.5">
                ${stateEmoji} ${config.name} Nv.${dino.level}
              </span>
              <div class="w-10 h-10 rounded-2xl bg-stone-900 border-2 ${
                isWithinDinoRange ? 'border-amber-400 scale-110 shadow-lg shadow-amber-500/50' : 'border-stone-600 shadow-md'
              } flex items-center justify-center text-lg transform hover:scale-120 transition-all duration-200">
                <span>${config.diet === 'carnivore' ? '🦖' : config.temperament === 'aggressive' ? '🦕' : '🦎'}</span>
              </div>
            </div>
          `,
          iconSize: [120, 60],
          iconAnchor: [60, 30],
        });

        const dinoMarker = L.marker([dino.lat, dino.lng], {
          icon: dinoIcon,
          zIndexOffset: isWithinDinoRange ? 600 : 200,
        });

        dinoMarker.on('click', () => {
          selectDino(dino);
        });
        markersGroupRef.current?.addLayer(dinoMarker);
      });
    }

    // Render Active Party Companion
    if (activeCompanion && activeCompanion.isSummoned) {
      const config = ARK_ISLAND_DINOSAURS[activeCompanion.speciesId] || ARK_ISLAND_DINOSAURS.parasaur;
      const cmdIcon =
        activeCompanion.command === 'harvest'
          ? '⛏️ Coletando'
          : activeCompanion.command === 'guard'
          ? '🛡️ Protegendo'
          : activeCompanion.command === 'stay'
          ? '🛑 Parado'
          : '🏃 Seguindo';

      const compIcon = L.divIcon({
        className: 'custom-companion-icon',
        html: `
          <div class="relative group cursor-pointer flex flex-col items-center justify-center -translate-x-1/2 -translate-y-1/2">
            <span class="text-[9px] font-black uppercase tracking-tight px-2 py-0.5 rounded-full shadow-lg border border-cyan-400 bg-cyan-950/95 text-cyan-300 whitespace-nowrap mb-0.5 flex items-center gap-1 animate-pulse">
              👑 ${activeCompanion.customName} (${activeCompanion.currentWeight}/${activeCompanion.maxWeight}kg)
            </span>
            <div class="w-11 h-11 rounded-2xl bg-cyan-950/90 border-2 border-cyan-400 shadow-xl shadow-cyan-500/50 flex items-center justify-center text-xl transform hover:scale-125 transition-all">
              <span>🦕</span>
            </div>
            <span class="text-[8px] font-bold text-amber-300 bg-stone-950/90 px-1.5 py-0.2 rounded border border-amber-500/50 mt-0.5">
              ${cmdIcon}
            </span>
          </div>
        `,
        iconSize: [140, 75],
        iconAnchor: [70, 37],
      });

      const compMarker = L.marker([activeCompanion.lat, activeCompanion.lng], {
        icon: compIcon,
        zIndexOffset: 950,
      });

      compMarker.on('click', () => {
        setIsCompanionModalOpen(true);
      });
      markersGroupRef.current?.addLayer(compMarker);
    }
  }, [nodes, dungeons, dinos, activeCompanion, selectNode, selectDungeon, selectDino, setIsCompanionModalOpen, user, activeFilter]);


  const activeDistance = selectedMapNode && user
    ? getDistanceMeters(user.location.lat, user.location.lng, selectedMapNode.lat, selectedMapNode.lng)
    : 0;

  const isWithinRange = activeDistance <= 75;

  const filterOptions: { id: NodeFilterCategory; label: string; icon: string }[] = [
    { id: 'all', label: 'Todos', icon: '🌐' },
    { id: 'dino', label: 'Dinossauros (ARK)', icon: '🦖' },
    { id: 'woodcutting', label: 'Madeira', icon: '🪵' },
    { id: 'mining', label: 'Minério', icon: '⛏️' },
    { id: 'fishing', label: 'Pesca', icon: '🐟' },
    { id: 'foraging', label: 'Coleta', icon: '🌿' },
    { id: 'hunting', label: 'Caça', icon: '🐾' },
    { id: 'dungeon', label: 'Dungeons', icon: '⚔️' },
  ];

  return (
    <div className="relative w-full h-full min-h-[500px] overflow-hidden bg-stone-950">
      {/* Map Container */}
      <div ref={mapContainerRef} className="w-full h-full z-0" />

      {/* Top HUD: Minimalist Floating Island */}
      <div className="absolute top-2.5 left-2 right-2 sm:left-auto sm:right-auto sm:left-1/2 sm:-translate-x-1/2 z-20 max-w-md mx-auto pointer-events-auto space-y-1.5">
        <div className="bg-stone-950/80 backdrop-blur-md border border-stone-800/80 rounded-full px-3 py-1.5 shadow-xl flex items-center justify-between gap-2 text-stone-100">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <div
              className="w-6 h-6 rounded-full flex items-center justify-center shadow-inner flex-shrink-0"
              style={{ backgroundColor: biomeInfo.color + '30', border: `1px solid ${biomeInfo.color}` }}
            >
              <TreePine className="w-3.5 h-3.5" style={{ color: biomeInfo.color }} />
            </div>
            <div className="min-w-0 flex items-center gap-1.5 truncate">
              <span className="text-xs font-bold text-amber-300 truncate font-medieval">
                {biomeInfo.name}
              </span>
              <span className="text-[10px] text-stone-400 truncate hidden xs:inline">
                ({biomeInfo.climate})
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1.5 flex-shrink-0">
            <button
              onClick={() => setShowBiomeSelector(!showBiomeSelector)}
              className="px-2 py-0.5 rounded-full bg-stone-800/80 hover:bg-stone-700 border border-stone-700 text-[10px] font-bold text-amber-300 flex items-center gap-1 transition cursor-pointer active:scale-95"
              title="Explorar outros biomas"
            >
              <Globe className="w-3 h-3 text-amber-400" />
              <span>Biomas</span>
            </button>

            <button
              onClick={() => setViewMode('3d')}
              className="px-2.5 py-0.5 rounded-full bg-gradient-to-r from-amber-500 to-yellow-500 hover:from-amber-400 hover:to-yellow-400 text-stone-950 text-[10px] font-black shadow-md flex items-center gap-1 transition active:scale-95 cursor-pointer"
              title="Ativar Mundo e Boneco 3D"
            >
              <Sparkles className="w-3 h-3" />
              <span>3D</span>
            </button>
          </div>
        </div>

        {/* Category Filters Toolbar (Sleek Horizontal Scroll) */}
        <div className="flex items-center gap-1 overflow-x-auto pb-0.5 scrollbar-none no-scrollbar justify-center">
          {filterOptions.map((opt) => (
            <button
              key={opt.id}
              onClick={() => setActiveFilter(opt.id)}
              className={`px-2 py-0.5 rounded-full text-[10px] font-bold whitespace-nowrap flex items-center gap-1 transition shadow-sm cursor-pointer border ${
                activeFilter === opt.id
                  ? 'bg-amber-500 text-stone-950 border-amber-300'
                  : 'bg-stone-950/70 hover:bg-stone-900 text-stone-400 border-stone-800 backdrop-blur-md'
              }`}
            >
              <span>{opt.icon}</span>
              <span>{opt.label}</span>
            </button>
          ))}
        </div>

        {/* Biome Fast-Travel Drawer Dropdown */}
        {showBiomeSelector && (
          <div className="mt-1 bg-stone-900/95 backdrop-blur-md border border-amber-700/60 rounded-2xl p-3 shadow-2xl space-y-2 animate-in fade-in slide-in-from-top-2">
            <div className="flex items-center justify-between pb-1.5 border-b border-stone-800">
              <span className="text-xs font-bold text-amber-400 uppercase tracking-wider">
                🗺️ Explorar Biomas Primitivos (Estilo ARK)
              </span>
              <button
                onClick={() => setShowBiomeSelector(false)}
                className="text-stone-400 hover:text-stone-200 text-xs font-bold px-1"
              >
                ✕
              </button>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {Object.values(BIOMES_INFO).map((b) => (
                <button
                  key={b.type}
                  onClick={() => {
                    teleportToBiome(b.type);
                    setShowBiomeSelector(false);
                  }}
                  className={`p-2 rounded-xl border text-left transition flex flex-col items-start cursor-pointer ${
                    currentBiome === b.type
                      ? 'bg-amber-950/70 border-amber-500 text-amber-200 shadow-md'
                      : 'bg-stone-950/60 border-stone-800 text-stone-300 hover:border-stone-700'
                  }`}
                >
                  <span className="text-xs font-bold truncate w-full" style={{ color: b.color }}>
                    {b.name}
                  </span>
                  <span className="text-[10px] text-stone-400">{b.climate}</span>
                  <span className="text-[9px] text-stone-500 mt-1">Perigo: {'⭐'.repeat(b.dangerLevel)}</span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Floating Center On Player & Return to GPS Buttons */}
      <div className="absolute top-28 sm:top-24 right-3 z-10 flex flex-col gap-2">
        <button
          onClick={centerOnPlayer}
          className="px-3 py-2 rounded-xl bg-stone-900/95 hover:bg-stone-800 border border-amber-500/70 text-amber-400 text-xs font-bold shadow-2xl backdrop-blur-md flex items-center gap-1.5 transition active:scale-95 cursor-pointer"
          title="Centralizar câmera no personagem"
        >
          <Crosshair className="w-4 h-4 text-amber-400" />
          <span className="hidden sm:inline">Centralizar em Mim</span>
        </button>

        <button
          onClick={returnToGps}
          className={`px-3 py-2 rounded-xl border text-xs font-bold shadow-2xl backdrop-blur-md flex items-center gap-1.5 transition active:scale-95 cursor-pointer ${
            hasMovedVirtually
              ? 'bg-cyan-950/90 hover:bg-cyan-900 border-cyan-400 text-cyan-300 shadow-cyan-500/30 animate-pulse'
              : 'bg-stone-900/95 hover:bg-stone-800 border-cyan-800/60 text-cyan-400'
          }`}
          title="Retornar à Minha Localização GPS Real"
        >
          <LocateFixed className="w-4 h-4 text-cyan-400" />
          <span className="hidden sm:inline">Voltar ao GPS</span>
        </button>
      </div>

      {/* Selected Node Interaction Card */}
      {selectedMapNode && (
        <div className="absolute bottom-20 sm:bottom-6 left-3 right-3 sm:left-auto sm:right-6 sm:w-80 z-20">
          <div className="bg-stone-900/95 backdrop-blur-md border-2 border-amber-600/70 rounded-2xl p-4 shadow-2xl text-stone-100 animate-in fade-in slide-in-from-bottom-3">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-xl bg-stone-950 border border-stone-800 flex items-center justify-center text-xl shadow">
                  {selectedMapNode.type === 'woodcutting' && '🪵'}
                  {selectedMapNode.type === 'mining' && '⛏️'}
                  {selectedMapNode.type === 'fishing' && '🐟'}
                  {selectedMapNode.type === 'foraging' && '🌿'}
                  {selectedMapNode.type === 'hunting' && '🐾'}
                </div>
                <div>
                  <h3 className="text-sm font-bold text-amber-300 font-medieval">{selectedMapNode.name}</h3>
                  <div className="flex items-center gap-1.5 text-[11px] text-stone-400">
                    <span className="capitalize">{selectedMapNode.type}</span>
                    <span>•</span>
                    <span>Requer Nvl {selectedMapNode.levelReq}</span>
                  </div>
                </div>
              </div>
              <button
                onClick={() => setSelectedMapNode(null)}
                className="text-stone-400 hover:text-stone-200 text-sm font-bold px-1.5 py-0.5 rounded bg-stone-800 cursor-pointer"
              >
                ✕
              </button>
            </div>

            {/* Distance & Info */}
            <div className="mt-3 py-2 px-3 rounded-xl bg-stone-950/70 border border-stone-800 flex items-center justify-between text-xs">
              <span className="text-stone-400 flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5 text-amber-400" />
                Distância:
              </span>
              <span className={`font-mono font-bold ${isWithinRange ? 'text-emerald-400' : 'text-rose-400'}`}>
                {activeDistance}m {isWithinRange ? '(No Alcance)' : '(Muito Longe)'}
              </span>
            </div>

            {/* Drops preview */}
            <div className="mt-2.5 text-[11px] text-stone-300">
              <span className="text-stone-400 font-medium">Recompensas: </span>
              +{selectedMapNode.xpReward} XP, Recursos Naturais
            </div>

            {/* Gathering Progress Bar */}
            {isGathering && gatheringNodeId === selectedMapNode.id && (
              <div className="mt-3 space-y-1">
                <div className="flex justify-between text-[11px] font-bold text-amber-400">
                  <span className="flex items-center gap-1">
                    <Zap className="w-3 h-3 animate-bounce" /> Coletando...
                  </span>
                  <span>{gatheringProgress}%</span>
                </div>
                <div className="w-full bg-stone-950 h-2.5 rounded-full overflow-hidden border border-amber-900">
                  <div
                    className="bg-gradient-to-r from-amber-500 to-yellow-400 h-full transition-all duration-100"
                    style={{ width: `${gatheringProgress}%` }}
                  />
                </div>
              </div>
            )}

            {/* Action Buttons */}
            <div className="mt-3 flex flex-col sm:flex-row gap-2">
              <button
                disabled={!isWithinRange || isGathering}
                onClick={() => startGathering(selectedMapNode)}
                className={`flex-1 py-2.5 px-3 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 shadow-lg transition cursor-pointer ${
                  isWithinRange && !isGathering
                    ? 'bg-amber-500 hover:bg-amber-400 text-stone-950 active:scale-95'
                    : 'bg-stone-800 text-stone-500 cursor-not-allowed border border-stone-700'
                }`}
              >
                <Pickaxe className="w-3.5 h-3.5" />
                {isGathering && gatheringNodeId === selectedMapNode.id
                  ? 'Coletando...'
                  : isWithinRange
                  ? 'Coletar Recurso'
                  : 'Aproxime-se para Coletar'}
              </button>

              {activeCompanion && activeCompanion.isSummoned && (
                <button
                  disabled={activeCompanion.currentWeight >= activeCompanion.maxWeight}
                  onClick={() => {
                    sendCompanionToHarvest(selectedMapNode);
                    setSelectedMapNode(null);
                  }}
                  className={`py-2.5 px-3 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 shadow-lg transition cursor-pointer ${
                    activeCompanion.currentWeight >= activeCompanion.maxWeight
                      ? 'bg-stone-800 text-rose-400 cursor-not-allowed border border-stone-700'
                      : 'bg-emerald-600 hover:bg-emerald-500 text-stone-950 active:scale-95 border border-emerald-400'
                  }`}
                  title={`Enviar ${activeCompanion.customName} para colher (Alcance: ${activeCompanion.harvestReachMeters || 14}m)`}
                >
                  <span>🦕</span>
                  <span>Enviar {activeCompanion.customName}</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

