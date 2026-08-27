import React from 'react';
import { Award, Sparkles, CheckCircle2, ChevronRight, Trophy } from 'lucide-react';
import { useGame } from '../../context/GameContext';
import { SKILLS_CONFIG } from '../../data/gameData';

export const LevelUpModal: React.FC = () => {
  const { levelUpModal, closeLevelUpModal } = useGame();

  if (!levelUpModal) return null;

  const skillInfo = SKILLS_CONFIG[levelUpModal.skill];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 animate-in fade-in">
      <div className="relative w-full max-w-md bg-gradient-to-b from-amber-950/90 via-stone-900 to-stone-950 border-3 border-amber-400 rounded-3xl p-6 shadow-2xl text-stone-100 text-center space-y-4">
        {/* Animated Gold Trophy */}
        <div className="relative mx-auto w-20 h-20 rounded-2xl bg-amber-500/20 border-2 border-amber-400 flex items-center justify-center text-amber-300 gold-glow">
          <Trophy className="w-10 h-10 animate-bounce" />
          <Sparkles className="w-5 h-5 text-yellow-300 absolute -top-2 -right-2" />
        </div>

        {/* Level Up Title Banner */}
        <div className="space-y-1">
          <span className="text-xs font-bold text-amber-400 uppercase tracking-widest">
            ★ PARABÉNS, AVENTUREIRO! ★
          </span>
          <h2 className="text-2xl font-black font-medieval text-amber-300">
            Nível Avançado!
          </h2>
          <p className="text-sm font-semibold text-stone-200">
            Sua habilidade em <strong className="text-amber-400">{skillInfo?.namePt || levelUpModal.skill}</strong> alcançou o nível{' '}
            <strong className="text-2xl font-mono text-amber-400">{levelUpModal.newLevel}</strong>!
          </p>
        </div>

        {/* Unlocked rewards list */}
        <div className="p-4 rounded-2xl bg-stone-950/80 border border-stone-800 text-left space-y-2">
          <h4 className="text-xs font-bold text-amber-400 uppercase tracking-wider">
            Recompensas & Benefícios:
          </h4>
          {levelUpModal.unlockedFeatures.map((feat, idx) => (
            <div key={idx} className="flex items-start gap-2 text-xs text-stone-300">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 flex-shrink-0 mt-0.5" />
              <span>{feat}</span>
            </div>
          ))}
        </div>

        {/* Continue Button */}
        <button
          onClick={closeLevelUpModal}
          className="w-full py-3 px-4 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-stone-950 font-extrabold text-sm shadow-xl shadow-amber-950/50 transition transform active:scale-95 cursor-pointer flex items-center justify-center gap-2"
        >
          <span>Continuar Aventura</span>
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};
