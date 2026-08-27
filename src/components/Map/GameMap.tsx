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
} from 'lucide-react';
import { useGame } from '../../context/GameContext';
import { BIOMES_INFO, SKILLS_CONFIG } from '../../data/gameData';
import { calculateCombatLevel, getDistanceMeters } from '../../utils/gameMath';
import { BiomeType, ResourceNode } from '../../types/game';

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

type NodeFilterCategory = 'all' | 'woodcutting' | 'mining' | 'fishing' | 'foraging' | 'hunting' | 'dungeon';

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
  } = useGame();

  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const markersGroupRef = useRef<L.LayerGroup | null>(null);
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

    // High quality RPG Voyager tiles
    L.tileLayer('https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png', {
      maxZoom: 19,
      subdomains: 'abcd',
      attribution: '&copy; OpenStreetMap contributors &copy; CARTO',
    }).addTo(map);

    L.control.zoom({ position: 'bottomright' }).addTo(map);

    const markersGroup = L.layerGroup().addTo(map);
    markersGroupRef.current = markersGroup;
    mapInstanceRef.current = map;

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
  }, [nodes, dungeons, selectNode, selectDungeon, user, activeFilter]);

  const activeDistance = selectedMapNode && user
    ? getDistanceMeters(user.location.lat, user.location.lng, selectedMapNode.lat, selectedMapNode.lng)
    : 0;

  const isWithinRange = activeDistance <= 75;

  const filterOptions: { id: NodeFilterCategory; label: string; icon: string }[] = [
    { id: 'all', label: 'Todos', icon: '🌐' },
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

      {/* Top HUD: Biome & Filter Toolbar */}
      <div className="absolute top-3 left-3 right-3 z-10 max-w-xl mx-auto space-y-2 pointer-events-auto">
        {/* Biome Header Card */}
        <div className="bg-stone-900/95 backdrop-blur-md border border-amber-800/60 rounded-2xl p-2.5 sm:p-3 shadow-2xl flex items-center justify-between gap-2.5 text-stone-100">
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className="w-10 h-10 rounded-xl flex items-center justify-center shadow-inner flex-shrink-0"
              style={{ backgroundColor: biomeInfo.color + '25', border: `1.5px solid ${biomeInfo.color}` }}
            >
              <TreePine className="w-5 h-5" style={{ color: biomeInfo.color }} />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-xs sm:text-sm font-bold uppercase tracking-wider text-amber-400 font-medieval truncate">
                  {biomeInfo.name}
                </span>
                <span className="text-[10px] px-1.5 py-0.5 rounded bg-stone-800 border border-stone-700 text-stone-300 font-medium">
                  {biomeInfo.climate}
                </span>
              </div>
              <p className="text-[10px] sm:text-[11px] text-stone-400 truncate">
                Recursos: {biomeInfo.primaryResources.slice(0, 2).join(', ')}...
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 flex-shrink-0">
            <button
              onClick={() => setViewMode('3d')}
              className="px-3 py-1.5 rounded-xl bg-gradient-to-r from-amber-500 to-yellow-500 hover:from-amber-400 hover:to-yellow-400 text-stone-950 text-xs font-black shadow-lg flex items-center gap-1.5 transition active:scale-95 cursor-pointer"
              title="Ativar Mundo e Boneco 3D"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Modo 3D</span>
            </button>

            <button
              onClick={() => setShowBiomeSelector(!showBiomeSelector)}
              className="px-2.5 py-1.5 rounded-xl bg-stone-800 hover:bg-stone-700 border border-stone-700 text-xs font-semibold text-amber-300 flex items-center gap-1 transition cursor-pointer active:scale-95"
              title="Explorar outros biomas"
            >
              <Globe className="w-3.5 h-3.5 text-amber-400" />
              <span className="hidden sm:inline">Biomas</span>
            </button>

            <div className="hidden sm:flex flex-col items-end">
              <div className="flex items-center gap-1 text-[10px] text-emerald-400 font-mono">
                <Radio className={`w-3 h-3 ${isGpsActive ? 'text-emerald-400 animate-pulse' : 'text-amber-500'}`} />
                {isGpsActive ? `GPS ±${gpsAccuracy || 5}m` : 'GPS Virtual'}
              </div>
              <span className="text-[9px] text-amber-300/80 font-medium">Raio Coleta: 75m</span>
            </div>
          </div>
        </div>

        {/* Category Filters Toolbar (Anti-Pollution / Declutter) */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none no-scrollbar">
          {filterOptions.map((opt) => (
            <button
              key={opt.id}
              onClick={() => setActiveFilter(opt.id)}
              className={`px-2.5 py-1 rounded-xl text-xs font-bold whitespace-nowrap flex items-center gap-1 transition shadow-md cursor-pointer border ${
                activeFilter === opt.id
                  ? 'bg-amber-500 text-stone-950 border-amber-300 scale-105'
                  : 'bg-stone-900/90 hover:bg-stone-800 text-stone-300 border-stone-700/80 backdrop-blur-md'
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

      {/* Floating Center On Player Button */}
      <div className="absolute top-28 sm:top-24 right-3 z-10 flex flex-col gap-2">
        <button
          onClick={centerOnPlayer}
          className="px-3 py-2 rounded-xl bg-stone-900/95 hover:bg-stone-800 border border-amber-500/70 text-amber-400 text-xs font-bold shadow-2xl backdrop-blur-md flex items-center gap-1.5 transition active:scale-95 cursor-pointer"
          title="Centralizar câmera no personagem"
        >
          <Crosshair className="w-4 h-4 text-amber-400 animate-spin" style={{ animationDuration: '8s' }} />
          <span className="hidden sm:inline">Centralizar em Mim</span>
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
            <div className="mt-3 flex gap-2">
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
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

