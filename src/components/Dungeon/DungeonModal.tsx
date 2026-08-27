import React from 'react';
import {
  Flame,
  Shield,
  Sword,
  Zap,
  Heart,
  FlaskConical,
  LogOut,
  Sparkles,
  Trophy,
  AlertTriangle,
} from 'lucide-react';
import { useGame } from '../../context/GameContext';
import { DUNGEONS_DATABASE, ITEMS_DATABASE } from '../../data/gameData';

export const DungeonModal: React.FC = () => {
  const {
    user,
    activeDungeon,
    activeDungeonTurn,
    dungeonCombatLog,
    dungeonAction,
    exitDungeon,
  } = useGame();

  if (!activeDungeon || !user) return null;

  const boss = activeDungeon.boss;
  const bossHpPercent = Math.max(0, Math.min(100, Math.floor((boss.hp / boss.maxHp) * 100)));
  const playerHpPercent = Math.max(0, Math.min(100, Math.floor((user.hp / user.maxHp) * 100)));
  const playerStaminaPercent = Math.max(0, Math.min(100, Math.floor((user.stamina / user.maxStamina) * 100)));

  const healingPotionCount = user.inventory.find((s) => s.item.id === 'potion_healing')?.quantity || 0;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 backdrop-blur-md p-3 sm:p-6 overflow-y-auto">
      {/* Red ambient combat glow */}
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,_var(--tw-gradient-stops))] from-rose-950/40 via-stone-950/90 to-stone-950 pointer-events-none" />

      <div className="relative w-full max-w-2xl bg-stone-900/95 border-2 border-red-700/80 rounded-3xl shadow-2xl overflow-hidden text-stone-100 flex flex-col max-h-[92vh]">
        {/* Top Arena Header */}
        <div className="p-4 bg-gradient-to-r from-red-950/90 via-stone-900 to-red-950/90 border-b border-red-800/60 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-red-900/50 border border-red-500/50 text-red-400">
              <Flame className="w-5 h-5 animate-pulse" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-extrabold font-medieval text-red-400">
                {activeDungeon.name}
              </h2>
              <span className="text-[11px] text-stone-400">Turno de Batalha: #{activeDungeonTurn}</span>
            </div>
          </div>

          <button
            onClick={() => dungeonAction('flee')}
            className="px-3 py-1.5 rounded-xl bg-stone-800 hover:bg-stone-700 border border-stone-700 text-xs font-bold text-stone-300 flex items-center gap-1 cursor-pointer transition"
          >
            <LogOut className="w-3.5 h-3.5" /> Fugir
          </button>
        </div>

        {/* Boss Display Arena */}
        <div className="p-4 sm:p-6 bg-gradient-to-b from-stone-950 to-stone-900/60 flex flex-col items-center justify-center relative">
          <div className="relative mb-3 animate-gather-shake">
            <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-3xl bg-red-950/80 border-4 border-red-600 shadow-2xl shadow-red-900/80 flex flex-col items-center justify-center text-4xl">
              🦖
            </div>
            <span className="absolute -bottom-2 -right-2 px-2 py-0.5 rounded-full bg-red-600 text-stone-950 font-black text-[10px] uppercase font-mono shadow">
              Nvl {boss.level}
            </span>
          </div>

          <h3 className="text-base sm:text-xl font-black font-medieval text-red-300 text-center">
            {boss.name}
          </h3>
          <span className="text-xs text-amber-400/80 font-medium mb-3">{boss.title}</span>

          {/* Boss HP Bar */}
          <div className="w-full max-w-md space-y-1">
            <div className="flex justify-between text-xs font-mono font-bold">
              <span className="text-red-400 flex items-center gap-1">
                <Heart className="w-3.5 h-3.5 fill-red-500" /> Vida do Guardião
              </span>
              <span className="text-stone-300">
                {boss.hp} / {boss.maxHp} HP ({bossHpPercent}%)
              </span>
            </div>
            <div className="w-full bg-stone-950 h-3.5 rounded-full overflow-hidden border border-red-900 shadow-inner">
              <div
                className="bg-gradient-to-r from-red-600 via-rose-500 to-amber-500 h-full transition-all duration-300"
                style={{ width: `${bossHpPercent}%` }}
              />
            </div>
          </div>
        </div>

        {/* Combat Log Console */}
        <div className="px-4 sm:px-6 py-2 flex-1 min-h-[140px] max-h-[180px] overflow-y-auto bg-stone-950/80 border-y border-stone-800/80 space-y-1 text-xs font-mono">
          {dungeonCombatLog.map((log, index) => (
            <div
              key={index}
              className={`p-1.5 rounded ${
                index === 0
                  ? 'text-amber-300 bg-amber-950/30 font-bold'
                  : 'text-stone-400'
              }`}
            >
              {log}
            </div>
          ))}
        </div>

        {/* Player Status & Command Panel */}
        <div className="p-4 sm:p-6 bg-stone-900/95 space-y-4">
          {/* Player Vitals */}
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <div className="flex justify-between text-xs font-mono font-bold">
                <span className="text-rose-400 flex items-center gap-1">
                  <Heart className="w-3 h-3 fill-rose-500" /> Sua Vida:
                </span>
                <span className="text-stone-200">
                  {user.hp}/{user.maxHp}
                </span>
              </div>
              <div className="w-full bg-stone-950 h-2.5 rounded-full overflow-hidden border border-stone-800">
                <div
                  className="bg-rose-500 h-full transition-all duration-200"
                  style={{ width: `${playerHpPercent}%` }}
                />
              </div>
            </div>

            <div className="space-y-1">
              <div className="flex justify-between text-xs font-mono font-bold">
                <span className="text-amber-400 flex items-center gap-1">
                  <Zap className="w-3 h-3 fill-amber-500" /> Stamina:
                </span>
                <span className="text-stone-200">
                  {user.stamina}/{user.maxStamina}
                </span>
              </div>
              <div className="w-full bg-stone-950 h-2.5 rounded-full overflow-hidden border border-stone-800">
                <div
                  className="bg-amber-500 h-full transition-all duration-200"
                  style={{ width: `${playerStaminaPercent}%` }}
                />
              </div>
            </div>
          </div>

          {/* Action Buttons Matrix */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <button
              onClick={() => dungeonAction('attack')}
              className="py-3 px-2 rounded-xl bg-gradient-to-r from-red-600 to-rose-700 hover:from-red-500 hover:to-rose-600 text-stone-100 font-extrabold text-xs flex flex-col items-center justify-center gap-1 shadow-lg shadow-red-950/60 transition transform active:scale-95 cursor-pointer"
            >
              <Sword className="w-4 h-4" />
              <span>Atacar Normal</span>
            </button>

            <button
              disabled={user.stamina < 25}
              onClick={() => dungeonAction('special')}
              className={`py-3 px-2 rounded-xl font-extrabold text-xs flex flex-col items-center justify-center gap-1 shadow-lg transition transform active:scale-95 cursor-pointer ${
                user.stamina >= 25
                  ? 'bg-gradient-to-r from-amber-500 to-yellow-600 text-stone-950 hover:from-amber-400 hover:to-yellow-500'
                  : 'bg-stone-800 text-stone-500 cursor-not-allowed border border-stone-700'
              }`}
            >
              <Zap className="w-4 h-4" />
              <span>Golpe Especial (-25)</span>
            </button>

            <button
              onClick={() => dungeonAction('defend')}
              className="py-3 px-2 rounded-xl bg-stone-800 hover:bg-stone-700 border border-stone-700 text-stone-200 font-extrabold text-xs flex flex-col items-center justify-center gap-1 transition transform active:scale-95 cursor-pointer"
            >
              <Shield className="w-4 h-4 text-blue-400" />
              <span>Defender (+Def)</span>
            </button>

            <button
              disabled={healingPotionCount === 0}
              onClick={() => dungeonAction('potion')}
              className={`py-3 px-2 rounded-xl font-extrabold text-xs flex flex-col items-center justify-center gap-1 transition transform active:scale-95 cursor-pointer ${
                healingPotionCount > 0
                  ? 'bg-emerald-700 hover:bg-emerald-600 text-white shadow-lg'
                  : 'bg-stone-800 text-stone-500 cursor-not-allowed border border-stone-700'
              }`}
            >
              <FlaskConical className="w-4 h-4 text-emerald-300" />
              <span>Poção ({healingPotionCount}x)</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
