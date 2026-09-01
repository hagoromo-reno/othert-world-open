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
  Plus,
  Utensils,
} from 'lucide-react';
import { ARK_ISLAND_DINOSAURS } from '../../data/arkDinosaurDatabase';
import { LiveDinosaur } from '../../types/dinosaur';
import { useGame } from '../../context/GameContext';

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
  const { user, addFoodToTaming, addNarcoticToTaming } = useGame();

  if (!dino) return null;

  const config = ARK_ISLAND_DINOSAURS[dino.speciesId] || ARK_ISLAND_DINOSAURS.parasaur;

  const isDead = dino.isDead || dino.state === 'dead' || dino.hp <= 0;
  const isSleeping =
    dino.isUnconscious ||
    dino.state === 'sleeping' ||
    dino.torpor >= (dino.maxTorpor || 100) * 0.75;

  const hpRatio = Math.max(0, Math.min(1, dino.hp / dino.maxHp));
  const torporRatio = Math.max(0, Math.min(1, dino.torpor / (dino.maxTorpor || 100)));
  const hungerRatio = Math.max(0, Math.min(1, (dino.hunger || 0) / (dino.maxHunger || 1000)));
  const tameProgress = Math.min(100, Math.max(0, dino.tameProgress || 0));
  const isTameReady = tameProgress >= 100 || dino.isTamed;

  // Available food & narcotics in user inventory
  const availableFoods = user?.inventory.filter((slot) => {
    const id = slot.item.id;
    return (
      id === 'raw_prime_meat' ||
      id === 'raw_meat' ||
      id === 'raw_trout' ||
      id === 'raw_lionfish' ||
      id === 'mejoberry' ||
      id === 'herb_marigold'
    );
  }) || [];

  const availableNarcotics = user?.inventory.filter((slot) => {
    const id = slot.item.id;
    return id === 'narcotic' || id === 'narcoberry';
  }) || [];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-black/80 backdrop-blur-sm animate-in fade-in">
      <div className="relative w-full max-w-lg bg-stone-900 border-2 border-stone-700 rounded-2xl shadow-2xl overflow-hidden font-sans max-h-[92vh] flex flex-col">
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
                  {isDead ? `Carcaça: ${config.name}` : isSleeping ? `${config.name} (Inconsciente)` : config.name}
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

        {/* Dino Live Stats & Status (Scrollable) */}
        <div className="p-4 sm:p-5 space-y-4 overflow-y-auto">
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
                <p className="font-black text-purple-300">Processo de Domesticação (ARK Style)</p>
                <p className="text-[11px] text-purple-300/80 font-normal">
                  Coloque alimentos na criatura. Conforme ela sente fome, come aos poucos subindo o <strong>Taming</strong> até 100%. Use Narcóticos para manter o <strong>Torpor</strong> alto e evitar que acorde!
                </p>
              </div>
            </div>
          ) : dino.state === 'fleeing' ? (
            <div className="p-2.5 rounded-xl bg-amber-950/80 border border-amber-500/60 flex items-center gap-2 text-amber-200 text-xs font-bold animate-pulse">
              <Footprints className="w-4 h-4 text-amber-400 shrink-0" />
              <span>🏃 Em Fuga Desesperada! A criatura quebrou o combate e está correndo para salvar a vida.</span>
            </div>
          ) : dino.state === 'hunting' || dino.state === 'attacking' ? (
            <div className="p-2.5 rounded-xl bg-red-950/80 border border-red-500/50 flex items-center gap-2 text-red-200 text-xs font-bold">
              <AlertTriangle className="w-4 h-4 text-red-400 animate-bounce shrink-0" />
              <span>⚔️ Predador em Caçada! O dinossauro está perseguindo ativamente uma presa.</span>
            </div>
          ) : dino.state === 'defending_herd' ? (
            <div className="p-2.5 rounded-xl bg-amber-950/80 border border-amber-500/50 flex items-center gap-2 text-amber-200 text-xs font-bold">
              <Shield className="w-4 h-4 text-amber-400 shrink-0" />
              <span>🛡️ Defesa Territorial! O animal está em guarda protegendo seu parceiro ou rebanho.</span>
            </div>
          ) : (
            <div className="p-2.5 rounded-xl bg-stone-800/80 border border-stone-700 space-y-1.5 text-stone-300 text-xs">
              <div className="flex items-center gap-2">
                <Footprints className="w-4 h-4 text-emerald-400 shrink-0" />
                <span className="font-bold text-stone-200">
                  {dino.partnerId
                    ? `💕 Casal de Dinossauros (${dino.gender === 'male' ? 'Macho' : 'Fêmea'})`
                    : dino.herdId
                    ? config.diet === 'carnivore'
                      ? `🐾 Alcatéia (${dino.isHerdLeader ? 'Alfa da Matilha' : 'Membro Caçador'})`
                      : `🛡️ Rebanho (${dino.isHerdLeader ? 'Líder Alfa da Manada' : 'Membro da Manada'})`
                    : '🦅 Predador Solitário Territorial'}
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5 pt-0.5 text-[11px]">
                <span className="px-2 py-0.5 rounded-md bg-stone-700/80 border border-stone-600 text-stone-300">
                  {config.diet === 'carnivore' ? '🥩 Carnívoro' : config.diet === 'piscivore' ? '🐟 Piscívoro' : '🌿 Herbívoro'}
                </span>
                <span className="px-2 py-0.5 rounded-md bg-stone-700/80 border border-stone-600 text-stone-300">
                  {config.temperament === 'aggressive'
                    ? '⚔️ Agressivo'
                    : config.temperament === 'pack_hunter'
                    ? '🐾 Caçador em Matilha'
                    : config.temperament === 'defensive'
                    ? '🛡️ Defensivo'
                    : config.temperament === 'territorial'
                    ? '⚠️ Territorial'
                    : '💨 Arisco / Dócil'}
                </span>
                <span className={`px-2 py-0.5 rounded-md border text-[10px] font-bold ${
                  dino.fightsToTheDeath
                    ? 'bg-red-950/80 border-red-500/60 text-red-300'
                    : 'bg-amber-950/80 border-amber-500/60 text-amber-300'
                }`}>
                  {dino.fightsToTheDeath ? '💀 Luta até a morte!' : '🏃 Foge se o HP ficar baixo'}
                </span>
              </div>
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
                <div className="w-full h-2.5 bg-stone-800 rounded-full overflow-hidden border border-stone-700">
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
                    <Zap className="w-3.5 h-3.5" /> Torpor / Sonolência ({Math.round(torporRatio * 100)}%)
                  </span>
                  <span className={dino.torpor < 30 ? 'text-rose-400 font-bold animate-pulse' : 'text-stone-300'}>
                    {Math.round(dino.torpor)} / {dino.maxTorpor} {dino.torpor < 30 && '(Quase Acordando!)'}
                  </span>
                </div>
                <div className="w-full h-2.5 bg-stone-800 rounded-full overflow-hidden border border-stone-700">
                  <div
                    className={`h-full transition-all duration-300 ${
                      dino.torpor < 30 ? 'bg-rose-500' : 'bg-gradient-to-r from-purple-600 to-fuchsia-400'
                    }`}
                    style={{ width: `${torporRatio * 100}%` }}
                  />
                </div>
              </div>

              {/* Taming Progress & Hunger Bars (When Unconscious) */}
              {isSleeping && (
                <div className="p-3 bg-stone-950/80 border border-purple-900/60 rounded-2xl space-y-3">
                  {/* Taming Progress Bar */}
                  <div className="space-y-1">
                    <div className="flex justify-between text-xs font-black">
                      <span className="text-emerald-300 flex items-center gap-1">
                        <Sparkles className="w-3.5 h-3.5 text-emerald-400" /> Progresso da Domesticação
                      </span>
                      <span className="text-emerald-400 font-mono text-sm">
                        {Math.round(tameProgress)}% / 100%
                      </span>
                    </div>
                    <div className="w-full h-3 bg-stone-900 rounded-full overflow-hidden border border-emerald-900/80">
                      <div
                        className="h-full bg-gradient-to-r from-emerald-500 via-teal-400 to-green-400 transition-all duration-300"
                        style={{ width: `${tameProgress}%` }}
                      />
                    </div>
                  </div>

                  {/* Hunger Bar */}
                  <div className="space-y-1">
                    <div className="flex justify-between text-[11px] font-bold">
                      <span className="text-amber-400 flex items-center gap-1">
                        <Utensils className="w-3 h-3 text-amber-400" /> Apetite / Fome
                      </span>
                      <span className="text-stone-400">
                        {Math.round(dino.hunger || 0)} / {dino.maxHunger || 1000} (Come a cada 80 de fome)
                      </span>
                    </div>
                    <div className="w-full h-2 bg-stone-900 rounded-full overflow-hidden border border-amber-950">
                      <div
                        className="h-full bg-amber-500 transition-all duration-300"
                        style={{ width: `${hungerRatio * 100}%` }}
                      />
                    </div>
                  </div>

                  {/* Creature Feeding Inventory */}
                  <div className="pt-1">
                    <span className="text-[11px] font-bold text-stone-300 block mb-1.5">
                      🥩 Alimentos Dentro da Criatura:
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {dino.tamingInventory && dino.tamingInventory.length > 0 ? (
                        dino.tamingInventory.map((f) => (
                          <div
                            key={f.itemId}
                            className="px-2.5 py-1 rounded-xl bg-stone-900 border border-emerald-500/50 text-xs text-stone-200 flex items-center gap-1.5"
                          >
                            <span>{f.icon}</span>
                            <span className="font-bold">{f.itemName}</span>
                            <span className="text-amber-400 font-mono font-bold">x{f.quantity}</span>
                          </div>
                        ))
                      ) : (
                        <div className="text-xs text-amber-400/90 italic bg-amber-950/40 p-2 rounded-xl border border-amber-900/50 w-full text-center">
                          ⚠️ Nenhum alimento na criatura! Ela não domará sem comida.
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Actions: Put Food & Narcotics from Player Inventory */}
                  <div className="pt-2 border-t border-stone-800/80 space-y-2">
                    <span className="text-[11px] font-bold text-amber-300 block">
                      🎒 Adicionar da sua Mochila para a Criatura:
                    </span>

                    {/* Food Items */}
                    <div className="flex flex-wrap gap-1.5">
                      {availableFoods.map((slot) => (
                        <button
                          key={slot.item.id}
                          onClick={() => addFoodToTaming(dino.id, slot.item.id, 1)}
                          className="px-2.5 py-1.5 rounded-xl bg-emerald-950/80 hover:bg-emerald-900 border border-emerald-500/60 text-emerald-200 text-xs font-bold flex items-center gap-1.5 transition active:scale-95 cursor-pointer shadow-md"
                          title={`Adicionar 1x ${slot.item.name}`}
                        >
                          <Plus className="w-3 h-3 text-emerald-400" />
                          <span>{slot.item.name}</span>
                          <span className="text-amber-400">({slot.quantity})</span>
                        </button>
                      ))}
                    </div>

                    {/* Narcotics */}
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {availableNarcotics.map((slot) => (
                        <button
                          key={slot.item.id}
                          onClick={() => addNarcoticToTaming(dino.id, slot.item.id, 1)}
                          className="px-2.5 py-1.5 rounded-xl bg-purple-950/80 hover:bg-purple-900 border border-purple-500/60 text-purple-200 text-xs font-bold flex items-center gap-1.5 transition active:scale-95 cursor-pointer shadow-md"
                          title={`Aplicar 1x ${slot.item.name} para manter o torpor`}
                        >
                          <Zap className="w-3 h-3 text-purple-400" />
                          <span>Aplicar {slot.item.name}</span>
                          <span className="text-amber-400">({slot.quantity})</span>
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}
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
              isTameReady ? (
                <button
                  onClick={() => onTame(dino.id)}
                  className="col-span-1 sm:col-span-2 py-3.5 px-4 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-400 hover:from-emerald-400 hover:to-teal-300 active:scale-[0.98] text-stone-950 font-black text-sm transition flex items-center justify-center gap-2.5 shadow-2xl shadow-emerald-500/40 cursor-pointer animate-pulse"
                >
                  <Sparkles className="w-5 h-5 text-stone-950" />
                  <span>★ DOMESTICADO 100%! Transformar em Criocápsula na Mochila ★</span>
                </button>
              ) : (
                <div className="col-span-1 sm:col-span-2 py-2.5 px-3 rounded-xl bg-stone-950/80 border border-stone-800 text-stone-400 text-center text-xs">
                  ⏳ Aguardando a criatura se alimentar até atingir 100% de Taming...
                </div>
              )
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

