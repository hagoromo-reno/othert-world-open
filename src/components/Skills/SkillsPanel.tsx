import React, { useState } from 'react';
import {
  Axe,
  Pickaxe,
  Fish,
  Flower2,
  Footprints,
  Hammer,
  Scissors,
  UtensilsCrossed,
  FlaskConical,
  Swords,
  Trophy,
  Award,
  ChevronRight,
  Sparkles,
  EyeOff,
} from 'lucide-react';
import { useGame } from '../../context/GameContext';
import { SKILLS_CONFIG } from '../../data/gameData';
import { calculateCombatLevel, calculateTotalLevel, getLevelProgress, getXpForLevel } from '../../utils/gameMath';
import { SkillType } from '../../types/game';

const SKILL_ICONS: Record<SkillType, React.ReactNode> = {
  woodcutting: <Axe className="w-5 h-5 text-emerald-400" />,
  mining: <Pickaxe className="w-5 h-5 text-amber-400" />,
  fishing: <Fish className="w-5 h-5 text-sky-400" />,
  foraging: <Flower2 className="w-5 h-5 text-lime-400" />,
  hunting: <Footprints className="w-5 h-5 text-orange-400" />,
  smithing: <Hammer className="w-5 h-5 text-yellow-400" />,
  crafting: <Scissors className="w-5 h-5 text-purple-400" />,
  cooking: <UtensilsCrossed className="w-5 h-5 text-amber-500" />,
  alchemy: <FlaskConical className="w-5 h-5 text-cyan-400" />,
  combat: <Swords className="w-5 h-5 text-rose-400" />,
  stealth: <EyeOff className="w-5 h-5 text-violet-400" />,
};

const SKILL_UNLOCKS: Record<SkillType, Array<{ level: number; description: string }>> = {
  woodcutting: [
    { level: 1, description: 'Derrubar Carvalho Comum com Machado de Bronze.' },
    { level: 15, description: 'Derrubar Secóia Ancestral nos Bosques Titânicos.' },
    { level: 35, description: 'Coletar Madeira Rúnica em Ruínas Místicas.' },
    { level: 70, description: 'Derrubar Árvores Celestiais do Fim do Mundo.' },
    { level: 99, description: 'Capa da Maestria em Corte de Madeira (Bonus +100% Drops).' },
  ],
  mining: [
    { level: 1, description: 'Extrair Minério de Cobre em veios superficiais.' },
    { level: 12, description: 'Minerar Ferro Puro em montanhas e cavernas.' },
    { level: 25, description: 'Extrair Obsidiana Vulcânica em áreas de calor extremo.' },
    { level: 40, description: 'Minerar Mithril Glacial nos Picos da Tundra.' },
    { level: 99, description: 'Capa da Maestria da Mineração (Chance de Dobrar Minérios).' },
  ],
  fishing: [
    { level: 1, description: 'Pescar Truta Primitiva em rios e lagos.' },
    { level: 18, description: 'Pescar Peixe-Leão nos Recifes Costeiros.' },
    { level: 35, description: 'Pescar Tubarão Abissal e extrair Pérolas Negras.' },
    { level: 99, description: 'Capa da Maestria de Pesca (Sem falhas na isca).' },
  ],
  foraging: [
    { level: 1, description: 'Colher Calêndula Selvagem e Fibras Primitivas.' },
    { level: 10, description: 'Colher Cogumelos Esporos Tóxicos nos Pântanos.' },
    { level: 30, description: 'Colher Lótus Celestial e Essências Rúnicas.' },
    { level: 99, description: 'Capa da Maestria em Botânica & Forrageamento.' },
  ],
  hunting: [
    { level: 1, description: 'Rastrear Cervos Selvagens e extrair Couro Primitivo.' },
    { level: 14, description: 'Caçar Artrópodes Gigantes e colher Placas de Quitina.' },
    { level: 28, description: 'Rastrear Mamutes Primordiais nas neves da Tundra.' },
    { level: 99, description: 'Capa da Maestria da Caça Selvagem.' },
  ],
  smithing: [
    { level: 1, description: 'Fundir Barras de Bronze e forjar Picareta Inicial.' },
    { level: 12, description: 'Forjar Barras de Ferro e Espada Larga.' },
    { level: 25, description: 'Forjar Cimitarra de Obsidiana e Broquel de Magma.' },
    { level: 40, description: 'Forjar Armaduras de Mithril Glacial.' },
    { level: 99, description: 'Capa da Forja Divina (Sem custo de combustível).' },
  ],
  crafting: [
    { level: 1, description: 'Costurar Túnicas e Botas de Couro Simples.' },
    { level: 15, description: 'Criar Bolsas de Viagem Expandidas (Mais slots).' },
    { level: 28, description: 'Confeccionar Peitoral de Quitina Reforçada.' },
    { level: 99, description: 'Capa do Artífice Mestre.' },
  ],
  cooking: [
    { level: 1, description: 'Grelhar Truta Primitiva na Fogueira (+45 HP).' },
    { level: 10, description: 'Assar Costela de Fera Selvagem (+80 HP, +40 Stamina).' },
    { level: 30, description: 'Banquete dos Titãs (+250 HP, +100 Stamina).' },
    { level: 99, description: 'Capa do Chef Lendário (Comidas nunca queimam).' },
  ],
  alchemy: [
    { level: 1, description: 'Destilar Poção de Cura Básica (+60 HP).' },
    { level: 15, description: 'Criar Elixir do Vigor Primitivo (+100% Stamina).' },
    { level: 35, description: 'Poção de Fúria Berserker (+50% Dano de Ataque).' },
    { level: 99, description: 'Capa do Alquimista Supremo (Dobro de poções criadas).' },
  ],
  combat: [
    { level: 1, description: 'Treinamento de Ataque, Defesa e Golpes Especiais.' },
    { level: 15, description: 'Habilidade [Golpe Esmagador] em Dungeons.' },
    { level: 30, description: 'Habilidade [Postura Impenetrável] (Redução de 50% dano).' },
    { level: 50, description: 'Acesso a Dungeons de Nível Supremo dos Deuses Antigos.' },
    { level: 99, description: 'Capa da Maestria em Combate (Nível de Combate 126 Máximo).' },
  ],
  stealth: [
    { level: 1, description: 'Camuflagem Inicial (Reduz o raio de detecção de predadores em 40%).' },
    { level: 15, description: 'Passo Silencioso (Reduz o raio de aggro em 60% e reduz consumo de estamina).' },
    { level: 35, description: 'Manto da Selva (Reduz detecção em 85% e permite esgueirar-se entre manadas).' },
    { level: 60, description: 'Mestre da Invisibilidade (Predadores só atacam se tocados a 2 metros).' },
    { level: 99, description: 'Capa da Furtividade Primordial (Invisibilidade quase total contra todas as feras).' },
  ],
};

export const SkillsPanel: React.FC = () => {
  const { user } = useGame();
  const [selectedSkill, setSelectedSkill] = useState<SkillType | null>('woodcutting');

  if (!user) return null;

  const totalLevel = calculateTotalLevel(user.skills);
  const combatLevel = calculateCombatLevel(user.skills);
  const totalXp = (Object.values(user.skills) as { xp: number; level: number }[]).reduce(
    (acc, curr) => acc + curr.xp,
    0
  );

  const activeSkillConfig = selectedSkill ? SKILLS_CONFIG[selectedSkill] : null;
  const activeSkillData = selectedSkill ? user.skills[selectedSkill] : null;
  const activeProgress = activeSkillData ? getLevelProgress(activeSkillData.xp) : null;
  const activeUnlocks = selectedSkill ? SKILL_UNLOCKS[selectedSkill] : [];

  return (
    <div className="flex flex-col h-full max-w-4xl mx-auto p-4 space-y-4 text-stone-100 overflow-y-auto">
      {/* Top Header Card (Total Level & Combat Level) */}
      <div className="bg-gradient-to-r from-amber-950/80 via-stone-900 to-stone-900 border-2 border-amber-700/60 rounded-2xl p-4 shadow-xl flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-xl bg-amber-500/20 border border-amber-500/40 flex items-center justify-center text-amber-400">
            <Trophy className="w-7 h-7" />
          </div>
          <div>
            <h2 className="text-lg font-extrabold font-medieval text-amber-300">Quadro de Habilidades</h2>
            <p className="text-xs text-stone-400">Progressão clássica de níveis 1 a 99 (Estilo OSRS)</p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div className="px-3 py-1.5 rounded-xl bg-stone-950 border border-amber-800/80 flex flex-col items-center">
            <span className="text-[10px] uppercase tracking-wider text-stone-400 font-bold">Nível Total</span>
            <span className="text-base font-extrabold font-mono text-amber-400">{totalLevel} / 990</span>
          </div>

          <div className="px-3 py-1.5 rounded-xl bg-stone-950 border border-rose-800/80 flex flex-col items-center">
            <span className="text-[10px] uppercase tracking-wider text-rose-300 font-bold">Nível Combate</span>
            <span className="text-base font-extrabold font-mono text-rose-400">{combatLevel}</span>
          </div>

          <div className="hidden sm:flex px-3 py-1.5 rounded-xl bg-stone-950 border border-stone-800 flex-col items-center">
            <span className="text-[10px] uppercase tracking-wider text-stone-400 font-bold">XP Total</span>
            <span className="text-base font-extrabold font-mono text-stone-200">{totalXp.toLocaleString()}</span>
          </div>
        </div>
      </div>

      {/* Main Content Layout: Skill Grid + Detail Viewer */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-4 flex-1">
        {/* Left: OSRS Skill Grid */}
        <div className="md:col-span-7 grid grid-cols-2 gap-2.5">
          {(Object.keys(SKILLS_CONFIG) as SkillType[]).map((skillKey) => {
            const cfg = SKILLS_CONFIG[skillKey];
            const skillData = user.skills[skillKey] || { level: 1, xp: 0 };
            const progress = getLevelProgress(skillData.xp);
            const isSelected = selectedSkill === skillKey;

            return (
              <button
                key={skillKey}
                onClick={() => setSelectedSkill(skillKey)}
                className={`p-3 rounded-xl border text-left transition-all duration-200 flex flex-col justify-between cursor-pointer relative overflow-hidden ${
                  isSelected
                    ? 'bg-amber-950/70 border-amber-500 shadow-lg shadow-amber-950/50'
                    : 'bg-stone-900/80 hover:bg-stone-800/90 border-stone-800'
                }`}
              >
                {/* Background progress tint */}
                <div
                  className="absolute bottom-0 left-0 top-0 bg-amber-500/5 transition-all pointer-events-none"
                  style={{ width: `${progress.percentage}%` }}
                />

                <div className="flex items-center justify-between w-full relative z-10">
                  <div className="flex items-center gap-2">
                    <div className="p-1.5 rounded-lg bg-stone-950 border border-stone-800">
                      {SKILL_ICONS[skillKey]}
                    </div>
                    <div>
                      <span className="text-xs font-bold text-stone-200 block truncate">{cfg.namePt}</span>
                      <span className="text-[10px] text-stone-400 font-mono">{skillData.xp.toLocaleString()} XP</span>
                    </div>
                  </div>

                  <div className="text-right">
                    <span className="text-lg font-black font-mono text-amber-400">{skillData.level}</span>
                    <span className="text-[10px] text-stone-500 block">/ 99</span>
                  </div>
                </div>

                {/* Progress bar */}
                <div className="w-full bg-stone-950 h-1.5 rounded-full overflow-hidden mt-2 border border-stone-800 relative z-10">
                  <div
                    className="h-full transition-all duration-300 rounded-full"
                    style={{
                      width: `${progress.percentage}%`,
                      backgroundColor: cfg.color,
                    }}
                  />
                </div>
              </button>
            );
          })}
        </div>

        {/* Right: Selected Skill Detail Panel */}
        <div className="md:col-span-5 bg-stone-900/90 border border-amber-800/50 rounded-2xl p-4 shadow-xl flex flex-col justify-between">
          {activeSkillConfig && activeSkillData && activeProgress ? (
            <div className="space-y-4">
              {/* Header */}
              <div className="flex items-center gap-3 pb-3 border-b border-stone-800">
                <div
                  className="w-12 h-12 rounded-xl flex items-center justify-center border shadow-md"
                  style={{
                    backgroundColor: activeSkillConfig.color + '20',
                    borderColor: activeSkillConfig.color,
                  }}
                >
                  {SKILL_ICONS[selectedSkill!]}
                </div>
                <div>
                  <h3 className="text-base font-extrabold font-medieval text-amber-300">
                    {activeSkillConfig.namePt}
                  </h3>
                  <p className="text-xs text-stone-400">{activeSkillConfig.description}</p>
                </div>
              </div>

              {/* Progress Card */}
              <div className="p-3 rounded-xl bg-stone-950/80 border border-stone-800 space-y-2">
                <div className="flex justify-between items-center text-xs">
                  <span className="text-stone-400">Progresso para Nível {activeProgress.nextLevel}:</span>
                  <span className="font-mono font-bold text-amber-400">{activeProgress.percentage}%</span>
                </div>

                <div className="w-full bg-stone-900 h-2.5 rounded-full overflow-hidden border border-stone-800">
                  <div
                    className="h-full transition-all duration-300"
                    style={{
                      width: `${activeProgress.percentage}%`,
                      backgroundColor: activeSkillConfig.color,
                    }}
                  />
                </div>

                <div className="grid grid-cols-2 gap-2 pt-1 text-[11px] font-mono text-stone-400">
                  <div>
                    XP Atual: <span className="text-stone-200">{activeSkillData.xp.toLocaleString()}</span>
                  </div>
                  <div className="text-right">
                    Faltam: <span className="text-amber-400">{activeProgress.neededXpForNext.toLocaleString()} XP</span>
                  </div>
                </div>
              </div>

              {/* Unlock Roadmap */}
              <div>
                <h4 className="text-xs font-bold text-amber-400 uppercase tracking-wider mb-2 flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-amber-400" /> Desbloqueios por Nível
                </h4>
                <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                  {activeUnlocks.map((unlock) => {
                    const isUnlocked = activeSkillData.level >= unlock.level;
                    return (
                      <div
                        key={unlock.level}
                        className={`p-2 rounded-lg border text-xs flex items-start gap-2 ${
                          isUnlocked
                            ? 'bg-emerald-950/30 border-emerald-800/60 text-emerald-200'
                            : 'bg-stone-950/50 border-stone-800 text-stone-400'
                        }`}
                      >
                        <span
                          className={`font-mono font-bold px-1.5 py-0.5 rounded text-[10px] flex-shrink-0 ${
                            isUnlocked ? 'bg-emerald-500/20 text-emerald-300' : 'bg-stone-800 text-stone-400'
                          }`}
                        >
                          Nvl {unlock.level}
                        </span>
                        <span className="text-[11px] leading-tight">{unlock.description}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          ) : (
            <div className="flex items-center justify-center h-full text-stone-500 text-sm">
              Selecione uma habilidade ao lado para ver os detalhes.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
