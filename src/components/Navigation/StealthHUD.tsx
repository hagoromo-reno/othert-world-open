import React from 'react';
import { EyeOff, Eye, ShieldAlert, Sparkles, X, Ghost } from 'lucide-react';
import { useGame } from '../../context/GameContext';

export const StealthHUD: React.FC = () => {
  const {
    user,
    respawnInvisibilityRemaining,
    cancelInvisibility,
    isStealthActive,
    toggleStealth,
    viewMode,
  } = useGame();

  if (!user) return null;

  const stealthLevel = user.skills?.stealth?.level || 1;
  const aggroReductionPercent = Math.min(95, Math.round(40 + stealthLevel * 0.6));

  return (
    <div id="stealth-hud-container" className="fixed top-16 left-1/2 -translate-x-1/2 z-30 flex flex-col items-center gap-2 pointer-events-auto max-w-md w-full px-4">
      {/* 1. Post-Death Invisibility Safety Banner (60s countdown) */}
      {respawnInvisibilityRemaining > 0 && (
        <div
          id="post-death-invisibility-banner"
          className="w-full bg-emerald-950/90 border-2 border-emerald-400/80 rounded-xl p-3 text-emerald-100 shadow-2xl backdrop-blur-md flex items-center justify-between gap-3 animate-pulse"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="p-2 rounded-lg bg-emerald-500/20 text-emerald-300 shrink-0">
              <Ghost className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-emerald-300">
                <span>Invisibilidade Pós-Morte</span>
                <span className="bg-emerald-500/30 text-emerald-200 px-2 py-0.5 rounded-full text-xs font-mono">
                  {respawnInvisibilityRemaining}s
                </span>
              </div>
              <p className="text-[11px] text-emerald-200/90 truncate">
                Você está invisível e imune a todos os predadores.
              </p>
            </div>
          </div>

          <button
            id="cancel-invisibility-btn"
            onClick={cancelInvisibility}
            title="Cancelar proteção e permitir caça"
            className="px-2.5 py-1.5 rounded-lg bg-emerald-900/60 hover:bg-emerald-800 text-emerald-200 text-xs font-bold border border-emerald-600/50 flex items-center gap-1 transition shrink-0 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
            <span>Desativar</span>
          </button>
        </div>
      )}

      {/* 2. Stealth Mode Quick Toggle Bar */}
      <div
        id="stealth-mode-toggle-bar"
        className={`flex items-center gap-2 px-3.5 py-1.5 rounded-full backdrop-blur-md shadow-lg border transition-all ${
          isStealthActive
            ? 'bg-violet-950/90 border-violet-500/80 text-violet-100 shadow-violet-950/60 ring-2 ring-violet-500/40'
            : 'bg-stone-900/80 border-stone-700/60 text-stone-300 hover:bg-stone-800/90'
        }`}
      >
        <button
          id="toggle-stealth-btn"
          onClick={toggleStealth}
          className="flex items-center gap-2 text-xs font-bold transition active:scale-95 cursor-pointer"
        >
          {isStealthActive ? (
            <EyeOff className="w-4 h-4 text-violet-400 animate-spin-slow" />
          ) : (
            <Eye className="w-4 h-4 text-stone-400" />
          )}

          <div className="flex items-center gap-1.5">
            <span>Furtividade:</span>
            <span
              className={`px-1.5 py-0.5 rounded text-[11px] font-black uppercase ${
                isStealthActive
                  ? 'bg-violet-600 text-white shadow-sm'
                  : 'bg-stone-800 text-stone-400'
              }`}
            >
              {isStealthActive ? 'ATIVA' : 'DESATIVADA'}
            </span>
          </div>
        </button>

        {isStealthActive && (
          <div className="flex items-center gap-2 pl-2 border-l border-violet-700/50 text-[11px] text-violet-300">
            <span className="font-semibold">Nv.{stealthLevel}</span>
            <span className="bg-violet-900/60 px-1.5 py-0.5 rounded text-violet-200 font-mono">
              -{aggroReductionPercent}% Detecção
            </span>
          </div>
        )}
      </div>
    </div>
  );
};
