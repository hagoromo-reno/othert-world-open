import React, { useState, useRef, useEffect } from 'react';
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
  Settings,
  X,
  Users,
  MessageSquare,
  LocateFixed,
} from 'lucide-react';
import { useGame } from '../../context/GameContext';
import { calculateCombatLevel, calculateTotalLevel, formatGold } from '../../utils/gameMath';

export type GameTab = 'map' | 'skills' | 'crafting' | 'inventory' | 'market' | 'community';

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
    openDossier,
    returnToGps,
    hasMovedVirtually,
  } = useGame();

  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  // Close menu on outside click
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setIsMenuOpen(false);
      }
    };
    if (isMenuOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isMenuOpen]);

  if (!user) return null;

  const totalLevel = calculateTotalLevel(user.skills);
  const combatLevel = calculateCombatLevel(user.skills);

  return (
    <>
      {/* Top Main Bar - Mobile-First Minimalist Glass HUD */}
      <header className="h-12 sm:h-14 bg-stone-950/90 backdrop-blur-md border-b border-amber-900/40 px-3 sm:px-6 flex items-center justify-between z-30 flex-shrink-0 relative">
        {/* Left: Player Avatar & Level Pill */}
        <div className="flex items-center gap-2">
          <button
            onClick={() => setIsCustomizerOpen(true)}
            className="flex items-center gap-2 group cursor-pointer text-left active:scale-95 transition"
            title="Personalizar Personagem 3D"
          >
            <div className="relative">
              <img
                src={user.avatarUrl}
                alt={user.displayName}
                className="w-8 h-8 sm:w-9 sm:h-9 rounded-full border-1.5 border-amber-500/80 bg-stone-900 object-cover shadow-md"
              />
              <span className="absolute -bottom-0.5 -right-0.5 px-1 py-0.2 rounded-full bg-amber-500 text-stone-950 text-[8px] font-black leading-tight shadow">
                Lv.{combatLevel}
              </span>
            </div>
            <div className="hidden sm:block">
              <h1 className="text-xs font-extrabold text-amber-300 leading-none truncate max-w-[120px]">
                {user.displayName}
              </h1>
              <span className="text-[10px] text-stone-400 font-mono">
                Total: {totalLevel}
              </span>
            </div>
          </button>
        </div>

        {/* Center: Clean Vital Bars (HP & Stamina) */}
        <div className="flex items-center gap-1.5 sm:gap-3 bg-stone-900/80 px-2.5 py-1 rounded-full border border-stone-800/80 text-[11px] font-mono shadow-inner">
          <div className="flex items-center gap-1 text-rose-400">
            <Heart className="w-3 h-3 fill-rose-500 text-rose-500" />
            <span className="font-bold">{user.hp}</span>
            <span className="text-stone-500 text-[9px] hidden xs:inline">/{user.maxHp}</span>
          </div>
          <div className="w-px h-3 bg-stone-700/60" />
          <div className="flex items-center gap-1 text-amber-400">
            <Zap className="w-3 h-3 fill-amber-500 text-amber-500" />
            <span className="font-bold">{user.stamina}</span>
            <span className="text-stone-500 text-[9px] hidden xs:inline">/{user.maxStamina}</span>
          </div>
          <div className="w-px h-3 bg-stone-700/60 hidden sm:block" />
          <div className="hidden sm:flex items-center gap-1 text-yellow-400 font-bold">
            <Coins className="w-3 h-3" />
            <span>{formatGold(user.gold)}</span>
          </div>
        </div>

        {/* Right: Quick View Switcher & Settings Menu */}
        <div className="flex items-center gap-1.5">
          {/* 3D / 2D Quick Switcher */}
          {activeTab === 'map' && (
            <button
              onClick={() => setViewMode(viewMode === '3d' ? 'map' : '3d')}
              className={`px-2 py-1 rounded-lg text-xs font-bold transition border flex items-center gap-1 cursor-pointer active:scale-95 ${
                viewMode === '3d'
                  ? 'bg-amber-500/20 border-amber-500/70 text-amber-300'
                  : 'bg-stone-900 border-stone-800 text-stone-400 hover:text-stone-200'
              }`}
              title={viewMode === '3d' ? 'Mudar para Mapa 2D' : 'Mudar para Mundo 3D'}
            >
              {viewMode === '3d' ? (
                <>
                  <Sparkles className="w-3 h-3 text-amber-400" />
                  <span className="text-[10px] font-black">3D</span>
                </>
              ) : (
                <>
                  <Layers className="w-3 h-3 text-stone-400" />
                  <span className="text-[10px]">2D</span>
                </>
              )}
            </button>
          )}

          {/* Settings & Extras Menu Button */}
          <div className="relative" ref={menuRef}>
            <button
              onClick={() => setIsMenuOpen(!isMenuOpen)}
              className={`p-1.5 sm:p-2 rounded-lg border transition cursor-pointer active:scale-95 ${
                isMenuOpen
                  ? 'bg-amber-500 text-stone-950 border-amber-400'
                  : 'bg-stone-900/90 border-stone-800 text-stone-300 hover:text-amber-400'
              }`}
              title="Menu e Opções"
            >
              <Settings className="w-4 h-4" />
            </button>

            {/* Quick Menu Dropdown */}
            {isMenuOpen && (
              <div className="absolute right-0 top-full mt-2 w-56 bg-stone-900/95 backdrop-blur-xl border border-amber-800/60 rounded-2xl p-2 shadow-2xl z-50 animate-in fade-in slide-in-from-top-2 text-stone-200">
                <div className="flex items-center justify-between px-2 py-1 border-b border-stone-800 pb-1.5 mb-1">
                  <span className="text-[11px] font-extrabold text-amber-400 uppercase tracking-wider">
                    Opções Rápidas
                  </span>
                  <button
                    onClick={() => setIsMenuOpen(false)}
                    className="p-1 rounded text-stone-400 hover:text-stone-200"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="space-y-1">
                  {/* Return to Real GPS */}
                  <button
                    onClick={() => {
                      returnToGps();
                      setIsMenuOpen(false);
                    }}
                    className={`w-full px-2.5 py-2 rounded-xl text-left text-xs font-bold border flex items-center justify-between transition cursor-pointer ${
                      hasMovedVirtually
                        ? 'bg-cyan-950/80 border-cyan-500/70 text-cyan-300 shadow-sm'
                        : 'hover:bg-stone-800 border-stone-800 text-stone-300'
                    }`}
                  >
                    <span className="flex items-center gap-2">
                      <LocateFixed className="w-4 h-4 text-cyan-400" />
                      Retornar ao GPS Real
                    </span>
                    <span
                      className={`text-[9px] font-mono px-1.5 py-0.5 rounded font-bold ${
                        hasMovedVirtually ? 'bg-cyan-500 text-stone-950 animate-pulse' : 'bg-stone-800 text-stone-400'
                      }`}
                    >
                      {hasMovedVirtually ? 'ATIVO' : 'GPS'}
                    </span>
                  </button>

                  {/* Ark Dinosaur Dossier */}
                  <button
                    onClick={() => {
                      openDossier();
                      setIsMenuOpen(false);
                    }}
                    className="w-full px-2.5 py-2 rounded-xl text-left text-xs font-bold hover:bg-emerald-950/60 border border-emerald-800/40 flex items-center justify-between text-emerald-300 transition"
                  >
                    <span className="flex items-center gap-2">
                      <span className="text-sm">🦖</span>
                      Dossiê de Espécies (ARK)
                    </span>
                    <span className="text-[9px] bg-emerald-500/20 text-emerald-300 px-1.5 py-0.5 rounded font-mono">
                      Guia
                    </span>
                  </button>

                  {/* Customizer */}
                  <button
                    onClick={() => {
                      setIsCustomizerOpen(true);
                      setIsMenuOpen(false);
                    }}
                    className="w-full px-2.5 py-2 rounded-xl text-left text-xs font-semibold hover:bg-stone-800 flex items-center justify-between text-amber-300 transition"
                  >
                    <span className="flex items-center gap-2">
                      <User className="w-4 h-4 text-amber-400" />
                      Aparência do Avatar 3D
                    </span>
                  </button>

                  {/* D-Pad Toggle */}
                  <button
                    onClick={toggleJoystick}
                    className="w-full px-2.5 py-2 rounded-xl text-left text-xs font-semibold hover:bg-stone-800 flex items-center justify-between transition"
                  >
                    <span className="flex items-center gap-2">
                      <Compass className="w-4 h-4 text-amber-400" />
                      Controle Virtual (D-Pad)
                    </span>
                    <span
                      className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                        isJoystickEnabled
                          ? 'bg-emerald-950 text-emerald-400 border border-emerald-600/50'
                          : 'bg-stone-800 text-stone-400'
                      }`}
                    >
                      {isJoystickEnabled ? 'ON' : 'OFF'}
                    </span>
                  </button>

                  {/* Sound Mute */}
                  <button
                    onClick={toggleMute}
                    className="w-full px-2.5 py-2 rounded-xl text-left text-xs font-semibold hover:bg-stone-800 flex items-center justify-between transition"
                  >
                    <span className="flex items-center gap-2">
                      {isMuted ? (
                        <VolumeX className="w-4 h-4 text-stone-400" />
                      ) : (
                        <Volume2 className="w-4 h-4 text-amber-400" />
                      )}
                      Efeitos Sonoros
                    </span>
                    <span
                      className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                        !isMuted
                          ? 'bg-emerald-950 text-emerald-400 border border-emerald-600/50'
                          : 'bg-stone-800 text-stone-400'
                      }`}
                    >
                      {!isMuted ? 'ON' : 'OFF'}
                    </span>
                  </button>

                  {/* Gold Info on Mobile */}
                  <div className="px-2.5 py-1.5 rounded-xl bg-stone-950/60 border border-stone-800/80 flex items-center justify-between text-xs sm:hidden">
                    <span className="text-stone-400 flex items-center gap-1.5">
                      <Coins className="w-3.5 h-3.5 text-yellow-400" />
                      Ouro (GP):
                    </span>
                    <span className="font-bold text-yellow-400 font-mono">
                      {formatGold(user.gold)}
                    </span>
                  </div>

                  <div className="border-t border-stone-800 pt-1 mt-1">
                    <button
                      onClick={logout}
                      className="w-full px-2.5 py-1.5 rounded-xl text-left text-xs font-bold text-rose-400 hover:bg-rose-950/40 flex items-center gap-2 transition"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      Sair da Conta
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Bottom Floating Navigation Tabs Bar */}
      <nav className="fixed bottom-0 left-0 right-0 z-30 bg-stone-950/95 border-t border-amber-900/50 backdrop-blur-lg px-2 py-1 shadow-2xl">
        <div className="max-w-md mx-auto grid grid-cols-6 gap-0.5 text-center">
          <button
            onClick={() => setActiveTab('map')}
            className={`py-1.5 px-0.5 rounded-xl flex flex-col items-center justify-center transition cursor-pointer ${
              activeTab === 'map'
                ? 'bg-amber-500 text-stone-950 font-black shadow-md'
                : 'text-stone-400 hover:text-stone-200'
            }`}
          >
            <Map className="w-3.5 h-3.5" />
            <span className="text-[8.5px] mt-0.5 font-bold tracking-tight">Mundo</span>
          </button>

          <button
            onClick={() => setActiveTab('skills')}
            className={`py-1.5 px-0.5 rounded-xl flex flex-col items-center justify-center transition cursor-pointer ${
              activeTab === 'skills'
                ? 'bg-amber-500 text-stone-950 font-black shadow-md'
                : 'text-stone-400 hover:text-stone-200'
            }`}
          >
            <Trophy className="w-3.5 h-3.5" />
            <span className="text-[8.5px] mt-0.5 font-bold tracking-tight">Skills</span>
          </button>

          <button
            onClick={() => setActiveTab('crafting')}
            className={`py-1.5 px-0.5 rounded-xl flex flex-col items-center justify-center transition cursor-pointer ${
              activeTab === 'crafting'
                ? 'bg-amber-500 text-stone-950 font-black shadow-md'
                : 'text-stone-400 hover:text-stone-200'
            }`}
          >
            <Hammer className="w-3.5 h-3.5" />
            <span className="text-[8.5px] mt-0.5 font-bold tracking-tight">Forja</span>
          </button>

          <button
            onClick={() => setActiveTab('inventory')}
            className={`py-1.5 px-0.5 rounded-xl flex flex-col items-center justify-center transition cursor-pointer ${
              activeTab === 'inventory'
                ? 'bg-amber-500 text-stone-950 font-black shadow-md'
                : 'text-stone-400 hover:text-stone-200'
            }`}
          >
            <Package className="w-3.5 h-3.5" />
            <span className="text-[8.5px] mt-0.5 font-bold tracking-tight">Mochila</span>
          </button>

          <button
            onClick={() => setActiveTab('market')}
            className={`py-1.5 px-0.5 rounded-xl flex flex-col items-center justify-center transition cursor-pointer ${
              activeTab === 'market'
                ? 'bg-amber-500 text-stone-950 font-black shadow-md'
                : 'text-stone-400 hover:text-stone-200'
            }`}
          >
            <Coins className="w-3.5 h-3.5" />
            <span className="text-[8.5px] mt-0.5 font-bold tracking-tight">Mercado</span>
          </button>

          <button
            onClick={() => setActiveTab('community')}
            className={`py-1.5 px-0.5 rounded-xl flex flex-col items-center justify-center transition cursor-pointer ${
              activeTab === 'community'
                ? 'bg-amber-500 text-stone-950 font-black shadow-md'
                : 'text-stone-400 hover:text-stone-200'
            }`}
          >
            <MessageSquare className="w-3.5 h-3.5" />
            <span className="text-[8.5px] mt-0.5 font-bold tracking-tight">Mural</span>
          </button>
        </div>
      </nav>
    </>
  );
};
