import React, { useState } from 'react';
import {
  Swords,
  Heart,
  Zap,
  Shield,
  Footprints,
  BookOpen,
  X,
  Sparkles,
  Flame,
  Crosshair,
  Award,
  AlertTriangle,
  PackageCheck,
  Skull,
} from 'lucide-react';
import { ARK_ISLAND_DINOSAURS } from '../../data/arkDinosaurDatabase';
import { LiveDinosaur } from '../../types/dinosaur';

interface DinoInteractionModalProps {
  dino: LiveDinosaur | null;
  onClose: () => void;
  onAttack: (dinoId: string) => void;
  onTranquilize: (dinoId: string) => void;
  onTame: (dinoId: string) => void;
  onHarvest: (dinoId: string) => void;
  onOpenDossier: (speciesId: string) => void;
  playerHp: number;
}

export const DinoInteractionModal: React.FC<DinoInteractionModalProps> = ({
  dino,
  onClose,
  onAttack,
  onTranquilize,
  onTame,
  onHarvest,
  onOpenDossier,
  playerHp,
}) => {
  if (!dino) return null;

  const config = ARK_ISLAND_DINOSAURS[dino.speciesId] || ARK_ISLAND_DINOSAURS.parasaur;

  const isDead = dino.isDead || dino.state === 'dead' || dino.hp <= 0;
  const isSleeping =
    dino.isUnconscious ||
    dino.state === 'sleeping' ||
    dino.torpor >= (dino.maxTorpor || 100) * 0.75;

  const hpRatio = Math.max(0, Math.min(1, dino.hp / dino.maxHp));
  const torporRatio = Math.max(0, Math.min(1, dino.torpor / (dino.maxTorpor || 100)));

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-black/80 backdrop-blur-sm animate-in fade-in">
      <div className="relative w-full max-w-lg bg-stone-900 border-2 border-stone-700 rounded-2xl shadow-2xl overflow-hidden font-sans">
        {/* Header */}
        <div
          className="p-4 border-b border-stone-800 flex items-center justify-between"
          style={{
            backgroundColor: isDead
              ? 'rgba(127, 29, 29, 0.4)'
              : isSleeping
              ? 'rgba(88, 28, 135, 0.4)'
              : `${config.primaryColor}22`,
          }}
        >
          <div className="flex items-center gap-3">
            <div
              className="w-12 h-12 rounded-xl flex items-center justify-center text-xl shadow-lg border"
              style={{
                backgroundColor: isDead ? '#450a0a' : isSleeping ? '#3b0764' : config.primaryColor,
                borderColor: isDead ? '#ef4444' : isSleeping ? '#c084fc' : config.secondaryColor,
              }}
            >
              <span>{isDead ? '☠️' : isSleeping ? '💤' : config.diet === 'carnivore' ? '🥩' : config.diet === 'herbivore' ? '🌿' : '🐟'}</span>
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base font-black text-stone-100">
                  {isDead ? `Carcaça: ${config.name}` : isSleeping ? `${config.name} (Dormindo)` : config.name}
                </h3>
                <span className="text-xs font-extrabold bg-amber-500/20 text-amber-300 px-2 py-0.5 rounded-full border border-amber-500/40">
                  Nv. {dino.level}
                </span>
              </div>
              <p className="text-xs text-stone-400 italic font-serif">{config.scientificName}</p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="w-8 h-8 rounded-xl bg-stone-800 hover:bg-stone-700 text-stone-400 flex items-center justify-center border border-stone-700 transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Dino Live Stats & Status */}
        <div className="p-4 sm:p-5 space-y-4">
          {/* Status Alert Banner */}
          {isDead ? (
            <div className="p-3 rounded-xl bg-red-950/90 border border-red-500/60 flex items-center gap-2.5 text-red-200 text-xs font-bold">
              <Skull className="w-5 h-5 text-red-400 shrink-0" />
              <div>
                <p className="font-black text-red-300">Carcaça disponível para Coleta!</p>
                <p className="text-[11px] text-red-300/80 font-normal">
                  Extraia Carne Crua, Couro Resistente, Ossos e Troféus da criatura antes que se decomponha.
                </p>
              </div>
            </div>
          ) : isSleeping ? (
            <div className="p-3 rounded-xl bg-purple-950/90 border border-purple-500/60 flex items-center gap-2.5 text-purple-200 text-xs font-bold">
              <Zap className="w-5 h-5 text-purple-400 animate-pulse shrink-0" />
              <div>
                <p className="font-black text-purple-300">Espécime Inconsciente (Torpor &gt; 75%)</p>
                <p className="text-[11px] text-purple-300/80 font-normal">
                  O animal está deitado no chão. Alimente-o para domesticá-lo e transferi-lo diretamente para a sua mochila em uma Criocápsula!
                </p>
              </div>
            </div>
          ) : dino.state === 'hunting' || dino.state === 'attacking' ? (
            <div className="p-2.5 rounded-xl bg-red-950/80 border border-red-500/50 flex items-center gap-2 text-red-200 text-xs font-bold">
              <AlertTriangle className="w-4 h-4 text-red-400 animate-bounce shrink-0" />
              <span>Ameaça Ativa! O dinossauro está hostil e em combate.</span>
            </div>
          ) : (
            <div className="p-2.5 rounded-xl bg-stone-800/80 border border-stone-700 flex items-center gap-2 text-stone-300 text-xs">
              <Footprints className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>
                {dino.herdId
                  ? dino.isHerdLeader
                    ? 'Líder de Bando patrulhando o bioma.'
                    : 'Membro da manada seguindo o alfa.'
                  : 'Espécime selvagem em seu hábitat natural.'}
              </span>
            </div>
          )}

          {/* Health & Torpor Bars */}
          {!isDead && (
            <>
              {/* Health Bar */}
              <div className="space-y-1">
                <div className="flex justify-between text-xs font-bold">
                  <span className="text-emerald-400 flex items-center gap-1">
                    <Heart className="w-3.5 h-3.5" /> Vida Selvagem
                  </span>
                  <span className="text-stone-300">
                    {dino.hp} / {dino.maxHp} HP
                  </span>
                </div>
                <div className="w-full h-3 bg-stone-800 rounded-full overflow-hidden border border-stone-700">
                  <div
                    className="h-full bg-gradient-to-r from-emerald-600 to-emerald-400 transition-all duration-300"
                    style={{ width: `${hpRatio * 100}%` }}
                  />
                </div>
              </div>

              {/* Torpor Bar */}
              <div className="space-y-1">
                <div className="flex justify-between text-xs font-bold">
                  <span className="text-purple-400 flex items-center gap-1">
                    <Zap className="w-3.5 h-3.5" /> Torpor ({Math.round(torporRatio * 100)}%)
                  </span>
                  <span className="text-stone-300">
                    {Math.round(dino.torpor)} / {dino.maxTorpor}
                  </span>
                </div>
                <div className="w-full h-2.5 bg-stone-800 rounded-full overflow-hidden border border-stone-700">
                  <div
                    className="h-full bg-gradient-to-r from-purple-600 to-fuchsia-400 transition-all duration-300"
                    style={{ width: `${torporRatio * 100}%` }}
                  />
                </div>
              </div>
            </>
          )}

          {/* Action Buttons */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2">
            {isDead ? (
              <button
                onClick={() => onHarvest(dino.id)}
                className="col-span-1 sm:col-span-2 py-3 px-4 rounded-xl bg-gradient-to-r from-red-600 to-amber-600 hover:from-red-500 hover:to-amber-500 active:scale-[0.98] text-white font-black text-sm transition flex items-center justify-center gap-2.5 shadow-xl cursor-pointer"
              >
                <span>🥩</span>
                <span>Coletar Recursos da Carcaça (Carne, Couro, Ossos)</span>
              </button>
            ) : isSleeping ? (
              <button
                onClick={() => onTame(dino.id)}
                className="col-span-1 sm:col-span-2 py-3.5 px-4 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-400 hover:from-emerald-400 hover:to-teal-300 active:scale-[0.98] text-stone-950 font-black text-sm transition flex items-center justify-center gap-2.5 shadow-xl cursor-pointer"
              >
                <Sparkles className="w-5 h-5 text-stone-950 animate-spin" />
                <span>Domesticar & Transferir para a Mochila (Criocápsula)</span>
              </button>
            ) : (
              <>
                <button
                  onClick={() => onAttack(dino.id)}
                  className="py-2.5 px-3 rounded-xl bg-red-600 hover:bg-red-500 active:bg-red-700 text-white font-extrabold text-xs transition flex items-center justify-center gap-2 shadow-lg cursor-pointer"
                >
                  <Swords className="w-4 h-4" />
                  <span>Caçar / Atacar</span>
                </button>

                <button
                  onClick={() => onTranquilize(dino.id)}
                  className="py-2.5 px-3 rounded-xl bg-purple-600 hover:bg-purple-500 active:bg-purple-700 text-white font-extrabold text-xs transition flex items-center justify-center gap-2 shadow-lg cursor-pointer"
                >
                  <Zap className="w-4 h-4" />
                  <span>Disparar Dardo Sedativo</span>
                </button>
              </>
            )}

            <button
              onClick={() => onOpenDossier(dino.speciesId)}
              className="col-span-1 sm:col-span-2 py-2 px-3 rounded-xl bg-stone-800 hover:bg-stone-700 text-amber-300 font-bold text-xs border border-amber-900/50 transition flex items-center justify-center gap-2 cursor-pointer"
            >
              <BookOpen className="w-4 h-4" />
              <span>Consultar Dossiê de Helena</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
