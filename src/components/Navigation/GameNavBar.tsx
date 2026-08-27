import React from 'react';
import {
  Map,
  Trophy,
  Hammer,
  Package,
  Coins,
  Volume2,
  VolumeX,
  Compass,
  LogOut,
  Sparkles,
  Heart,
  Zap,
  User,
  Layers,
} from 'lucide-react';
import { useGame } from '../../context/GameContext';
import { calculateCombatLevel, calculateTotalLevel, formatGold } from '../../utils/gameMath';

export type GameTab = 'map' | 'skills' | 'crafting' | 'inventory' | 'market';

export const GameNavBar: React.FC<{
  activeTab: GameTab;
  setActiveTab: (tab: GameTab) => void;
}> = ({ activeTab, setActiveTab }) => {
  const {
    user,
    logout,
    isMuted,
    toggleMute,
    isJoystickEnabled,
    toggleJoystick,
    viewMode,
    setViewMode,
    setIsCustomizerOpen,
  } = useGame();

  if (!user) return null;

  const totalLevel = calculateTotalLevel(user.skills);
  const combatLevel = calculateCombatLevel(user.skills);

  return (
    <>
      {/* Top Main Bar */}
      <header className="h-14 bg-stone-950/95 border-b border-amber-800/50 px-3 sm:px-6 flex items-center justify-between z-30 flex-shrink-0">
        {/* Left: Brand & Player Level Badge */}
        <div className="flex items-center gap-2.5">
          <div className="flex items-center gap-2 cursor-pointer" onClick={() => setIsCustomizerOpen(true)}>
            <div className="relative">
              <img
                src={user.avatarUrl}
                alt={user.displayName}
                className="w-9 h-9 rounded-lg border border-amber-500 bg-stone-900 object-cover shadow"
              />
              <span className="absolute -bottom-1 -right-1 p-0.5 rounded bg-amber-500 text-stone-950 text-[9px] font-black">
                3D
              </span>
            </div>
            <div className="hidden sm:block">
              <h1 className="text-xs font-extrabold font-medieval text-amber-400 leading-tight flex items-center gap-1.5">
                {user.displayName}
                <span className="text-[9px] px-1 py-0.2 rounded bg-amber-950 border border-amber-600 text-amber-300 font-sans font-bold">
                  {user.appearance?.gender || 'Aventureiro'}
                </span>
              </h1>
              <div className="flex items-center gap-2 text-[10px] text-stone-400 font-mono">
                <span className="text-amber-400 font-bold">Total: {totalLevel}</span>
                <span>•</span>
                <span className="text-rose-400 font-bold">Combate: {combatLevel}</span>
              </div>
            </div>
          </div>
        </div>

        {/* Center: HP & Stamina Micro-Vitals */}
        <div className="flex items-center gap-2 sm:gap-4 bg-stone-900/90 px-3 py-1 rounded-xl border border-stone-800 text-xs font-mono">
          <div className="flex items-center gap-1 text-rose-400">
            <Heart className="w-3.5 h-3.5 fill-rose-500" />
            <span>{user.hp}/{user.maxHp}</span>
          </div>
          <div className="flex items-center gap-1 text-amber-400">
            <Zap className="w-3.5 h-3.5 fill-amber-500" />
            <span>{user.stamina}/{user.maxStamina}</span>
          </div>
          <div className="hidden sm:flex items-center gap-1 text-yellow-400 font-bold">
            <Coins className="w-3.5 h-3.5" />
            <span>{formatGold(user.gold)} GP</span>
          </div>
        </div>

        {/* Right: Controls & Toggles */}
        <div className="flex items-center gap-1.5">
          {/* 3D Customizer Quick Button */}
          <button
            onClick={() => setIsCustomizerOpen(true)}
            className="px-2 py-1 rounded-lg bg-gradient-to-r from-amber-500/20 to-yellow-500/20 hover:from-amber-500/30 hover:to-yellow-500/30 border border-amber-500/60 text-amber-300 text-xs font-bold flex items-center gap-1 transition active:scale-95 cursor-pointer"
            title="Customizar Personagem 3D"
          >
            <User className="w-3.5 h-3.5 text-amber-400" />
            <span className="hidden md:inline text-[10px]">Boneco 3D</span>
          </button>

          {/* 3D / 2D View Mode Toggle */}
          {activeTab === 'map' && (
            <button
              onClick={() => setViewMode(viewMode === '3d' ? 'map' : '3d')}
              className={`p-2 rounded-lg text-xs transition border cursor-pointer ${
                viewMode === '3d'
                  ? 'bg-amber-950 border-amber-600 text-amber-300'
                  : 'bg-stone-900 border-stone-800 text-stone-400'
              }`}
              title={viewMode === '3d' ? 'Alternar para Mapa 2D' : 'Alternar para Mundo 3D'}
            >
              <Layers className="w-4 h-4" />
            </button>
          )}

          <button
            onClick={toggleJoystick}
            className={`p-2 rounded-lg text-xs transition border cursor-pointer ${
              isJoystickEnabled
                ? 'bg-amber-950 border-amber-600 text-amber-300'
                : 'bg-stone-900 border-stone-800 text-stone-500'
            }`}
            title="Ativar/Desativar Joystick Virtual"
          >
            <Compass className="w-4 h-4" />
          </button>

          <button
            onClick={toggleMute}
            className="p-2 rounded-lg bg-stone-900 border border-stone-800 text-stone-400 hover:text-stone-200 transition cursor-pointer"
            title="Alternar Áudio Retro"
          >
            {isMuted ? <VolumeX className="w-4 h-4 text-stone-500" /> : <Volume2 className="w-4 h-4 text-amber-400" />}
          </button>

          <button
            onClick={logout}
            className="p-2 rounded-lg bg-stone-900 hover:bg-stone-800 border border-stone-800 text-stone-400 hover:text-stone-200 transition cursor-pointer"
            title="Sair da Conta"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Bottom Floating Navigation Tabs Bar */}
      <nav className="fixed bottom-0 left-0 right-0 z-30 bg-stone-950/95 border-t border-amber-900/60 backdrop-blur-md px-2 py-1.5 shadow-2xl">
        <div className="max-w-md mx-auto grid grid-cols-5 gap-1 text-center">
          <button
            onClick={() => setActiveTab('map')}
            className={`py-1.5 px-1 rounded-xl flex flex-col items-center justify-center transition cursor-pointer ${
              activeTab === 'map'
                ? 'bg-amber-500 text-stone-950 font-bold shadow-md shadow-amber-950/50'
                : 'text-stone-400 hover:text-stone-200'
            }`}
          >
            <Map className="w-4 h-4" />
            <span className="text-[10px] mt-0.5 font-bold">Mapa GPS</span>
          </button>

          <button
            onClick={() => setActiveTab('skills')}
            className={`py-1.5 px-1 rounded-xl flex flex-col items-center justify-center transition cursor-pointer ${
              activeTab === 'skills'
                ? 'bg-amber-500 text-stone-950 font-bold shadow-md shadow-amber-950/50'
                : 'text-stone-400 hover:text-stone-200'
            }`}
          >
            <Trophy className="w-4 h-4" />
            <span className="text-[10px] mt-0.5 font-bold">Skills (10)</span>
          </button>

          <button
            onClick={() => setActiveTab('crafting')}
            className={`py-1.5 px-1 rounded-xl flex flex-col items-center justify-center transition cursor-pointer ${
              activeTab === 'crafting'
                ? 'bg-amber-500 text-stone-950 font-bold shadow-md shadow-amber-950/50'
                : 'text-stone-400 hover:text-stone-200'
            }`}
          >
            <Hammer className="w-4 h-4" />
            <span className="text-[10px] mt-0.5 font-bold">Forja/Craft</span>
          </button>

          <button
            onClick={() => setActiveTab('inventory')}
            className={`py-1.5 px-1 rounded-xl flex flex-col items-center justify-center transition cursor-pointer ${
              activeTab === 'inventory'
                ? 'bg-amber-500 text-stone-950 font-bold shadow-md shadow-amber-950/50'
                : 'text-stone-400 hover:text-stone-200'
            }`}
          >
            <Package className="w-4 h-4" />
            <span className="text-[10px] mt-0.5 font-bold">Mochila</span>
          </button>

          <button
            onClick={() => setActiveTab('market')}
            className={`py-1.5 px-1 rounded-xl flex flex-col items-center justify-center transition cursor-pointer ${
              activeTab === 'market'
                ? 'bg-amber-500 text-stone-950 font-bold shadow-md shadow-amber-950/50'
                : 'text-stone-400 hover:text-stone-200'
            }`}
          >
            <Coins className="w-4 h-4" />
            <span className="text-[10px] mt-0.5 font-bold">Mercado</span>
          </button>
        </div>
      </nav>
    </>
  );
};
