import React from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Swords, ShieldAlert, Check, X, Hourglass } from 'lucide-react';
import { useGame } from '../../context/GameContext';

export const DuelPromptModal: React.FC = () => {
  const { duelSession, respondToDuel, forfeitDuel } = useGame();

  if (!duelSession) return null;

  // Incoming Challenge Prompt Modal
  if (duelSession.status === 'pending_incoming') {
    return (
      <AnimatePresence>
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs select-none">
          <motion.div
            initial={{ opacity: 0, scale: 0.9, y: 15 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.9, y: 15 }}
            className="w-full max-w-sm bg-stone-950/98 border-2 border-red-600/80 rounded-3xl shadow-2xl overflow-hidden text-stone-100 p-5 text-center animate-in zoom-in-95"
          >
            <div className="w-16 h-16 rounded-2xl bg-red-600/20 border-2 border-red-500/50 mx-auto flex items-center justify-center text-red-400 mb-3 shadow-lg shadow-red-950/50">
              <Swords className="w-8 h-8 animate-pulse" />
            </div>

            <span className="text-[11px] font-black uppercase tracking-widest text-red-400">
              Desafio de Duelo PvP
            </span>
            <h3 className="text-lg font-black font-medieval text-stone-100 mt-1">
              {duelSession.targetUsername}
            </h3>
            <p className="text-xs text-stone-400 mt-1.5 leading-relaxed">
              Você foi formalmente desafiado para um duelo 1v1 em tempo real!
            </p>

            <div className="flex gap-2.5 mt-5">
              <button
                onClick={() => respondToDuel(true)}
                className="flex-1 py-3 rounded-2xl bg-gradient-to-r from-emerald-600 to-green-500 hover:from-emerald-500 hover:to-green-400 text-stone-950 font-black text-xs shadow-lg transition active:scale-95 cursor-pointer flex items-center justify-center gap-1.5"
              >
                <Check className="w-4 h-4" /> Aceitar Duelo
              </button>
              <button
                onClick={() => respondToDuel(false)}
                className="flex-1 py-3 rounded-2xl bg-stone-900 border border-stone-800 hover:bg-stone-850 text-stone-300 font-bold text-xs transition cursor-pointer flex items-center justify-center gap-1.5"
              >
                <X className="w-4 h-4" /> Recusar
              </button>
            </div>
          </motion.div>
        </div>
      </AnimatePresence>
    );
  }

  // Outgoing Challenge Waiting Pill
  if (duelSession.status === 'pending_outgoing') {
    return (
      <div className="fixed top-20 left-1/2 -translate-x-1/2 z-40 select-none pointer-events-auto">
        <div className="flex items-center gap-2.5 px-4 py-2 rounded-full bg-stone-950/90 border border-amber-500/60 text-stone-100 shadow-2xl backdrop-blur-md text-xs font-semibold">
          <Hourglass className="w-4 h-4 text-amber-400 animate-spin" />
          <span>Aguardando <strong className="text-amber-300">{duelSession.targetUsername}</strong> aceitar o duelo...</span>
          <button
            onClick={forfeitDuel}
            className="ml-1 px-2 py-0.5 rounded-full bg-stone-800 hover:bg-stone-700 text-[10px] text-stone-400 hover:text-stone-200 transition cursor-pointer"
          >
            Cancelar
          </button>
        </div>
      </div>
    );
  }

  return null;
};
