import React from 'react';
import { Skull, Heart, Shield, Sparkles, MapPin, Tent } from 'lucide-react';
import { useGame } from '../../context/GameContext';

export const RespawnModal: React.FC = () => {
  const { isRespawnModalOpen, respawnPlayer } = useGame();

  if (!isRespawnModalOpen) return null;

  return (
    <div
      id="respawn-modal-overlay"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md animate-fade-in"
    >
      <div
        id="respawn-modal-card"
        className="w-full max-w-lg bg-stone-900 border-2 border-red-500/60 rounded-2xl p-6 md:p-8 shadow-2xl text-stone-100 flex flex-col items-center text-center relative overflow-hidden"
      >
        {/* Ambient Top Glow */}
        <div className="absolute -top-24 left-1/2 -translate-x-1/2 w-64 h-64 bg-red-600/20 rounded-full blur-3xl pointer-events-none" />

        {/* Skull Icon */}
        <div className="w-20 h-20 rounded-full bg-red-950/80 border-2 border-red-500 flex items-center justify-center mb-5 shadow-lg shadow-red-900/40">
          <Skull className="w-10 h-10 text-red-400 animate-pulse" />
        </div>

        {/* Header */}
        <h2 className="text-2xl md:text-3xl font-black text-red-400 tracking-wide uppercase mb-2">
          Você Foi Abatido!
        </h2>
        <p className="text-stone-300 text-sm md:text-base max-w-md mb-6 leading-relaxed">
          Os predadores e perigos selvagens da Ilha superaram suas defesas. Você despawnou temporariamente e não atrai mais dinossauros.
        </p>

        {/* Camouflage Bonus Explanation */}
        <div className="w-full bg-stone-950/80 border border-emerald-500/40 rounded-xl p-4 mb-6 text-left flex items-start gap-3">
          <div className="p-2 rounded-lg bg-emerald-950/80 text-emerald-400 shrink-0 mt-0.5">
            <Shield className="w-5 h-5" />
          </div>
          <div>
            <div className="text-emerald-400 font-bold text-sm flex items-center gap-1.5">
              <span>Camuflagem Pós-Morte (60 Segundos)</span>
              <Sparkles className="w-4 h-4 text-emerald-300" />
            </div>
            <p className="text-xs text-stone-300 mt-1 leading-relaxed">
              Ao renascer, você ficará <strong className="text-emerald-200">totalmente invisível e intocável</strong> para todos os dinossauros por 1 minuto. Durante este período você não poderá interagir com feras selvagens até se recompor.
            </p>
          </div>
        </div>

        {/* Respawn Action Buttons */}
        <div className="w-full flex flex-col gap-3">
          <button
            id="respawn-current-btn"
            onClick={() => respawnPlayer('current')}
            className="w-full py-3.5 px-6 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-bold text-base shadow-lg shadow-emerald-950/50 flex items-center justify-center gap-2.5 transition active:scale-98 cursor-pointer"
          >
            <Heart className="w-5 h-5 fill-white" />
            <span>Renascer no Ponto Atual (100% Vida)</span>
          </button>

          <button
            id="respawn-camp-btn"
            onClick={() => respawnPlayer('camp')}
            className="w-full py-3 px-6 rounded-xl bg-stone-800 hover:bg-stone-700 text-stone-200 font-semibold text-sm border border-stone-700 flex items-center justify-center gap-2 transition active:scale-98 cursor-pointer"
          >
            <Tent className="w-4 h-4 text-amber-400" />
            <span>Renascer no Acampamento Seguro</span>
          </button>
        </div>
      </div>
    </div>
  );
};
