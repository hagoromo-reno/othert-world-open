import React from 'react';
import { Skull, Swords, Shield, Award, MapPin, ChevronRight, X } from 'lucide-react';
import { useGame } from '../../context/GameContext';
import { getDistanceMeters } from '../../utils/gameMath';
import { ITEMS_DATABASE } from '../../data/gameData';

export const DungeonEntryCard: React.FC = () => {
  const { user, selectedDungeon, selectDungeon, enterDungeon } = useGame();

  if (!selectedDungeon || !user) return null;

  const distance = getDistanceMeters(
    user.location.lat,
    user.location.lng,
    selectedDungeon.lat,
    selectedDungeon.lng
  );

  const combatLevel = user.skills.combat?.level || 1;
  const isRecommended = combatLevel >= selectedDungeon.minLevel;

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
      <div className="relative w-full max-w-lg bg-stone-900 border-2 border-red-700/80 rounded-3xl p-5 shadow-2xl text-stone-100 space-y-4 animate-in fade-in zoom-in-95">
        <button
          onClick={() => selectDungeon(null)}
          className="absolute top-4 right-4 text-stone-400 hover:text-stone-200 p-1 rounded-lg bg-stone-800"
        >
          <X className="w-4 h-4" />
        </button>

        {/* Header */}
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-red-950 border border-red-600 flex items-center justify-center text-2xl shadow-lg">
            ⚔️
          </div>
          <div>
            <span className="text-[10px] px-2 py-0.5 rounded bg-red-950 border border-red-800 text-red-300 font-bold uppercase tracking-wider">
              Dungeon Instanciada
            </span>
            <h3 className="text-base sm:text-lg font-extrabold font-medieval text-red-400 mt-0.5">
              {selectedDungeon.name}
            </h3>
          </div>
        </div>

        <p className="text-xs text-stone-300 leading-relaxed">{selectedDungeon.description}</p>

        {/* Boss & Encounter Details */}
        <div className="p-3.5 rounded-2xl bg-stone-950 border border-stone-800 space-y-2.5">
          <div className="flex items-center justify-between text-xs">
            <span className="text-stone-400 flex items-center gap-1">
              <Skull className="w-3.5 h-3.5 text-red-400" /> Guardião Chefe:
            </span>
            <span className="font-bold text-red-400">
              {selectedDungeon.boss.name} (Nvl {selectedDungeon.boss.level})
            </span>
          </div>

          <div className="flex items-center justify-between text-xs">
            <span className="text-stone-400 flex items-center gap-1">
              <Swords className="w-3.5 h-3.5 text-amber-400" /> Nível Recomendado:
            </span>
            <span className={`font-bold font-mono ${isRecommended ? 'text-emerald-400' : 'text-rose-400'}`}>
              Combate {selectedDungeon.minLevel}+ {isRecommended ? '✓ Pronto' : '⚠️ Perigoso'}
            </span>
          </div>

          <div className="flex items-center justify-between text-xs">
            <span className="text-stone-400 flex items-center gap-1">
              <Shield className="w-3.5 h-3.5 text-blue-400" /> Equipamento Ideal:
            </span>
            <span className="text-stone-300 font-medium">{selectedDungeon.recommendedGear}</span>
          </div>

          <div className="flex items-center justify-between text-xs">
            <span className="text-stone-400 flex items-center gap-1">
              <Award className="w-3.5 h-3.5 text-yellow-400" /> Recompensa de XP:
            </span>
            <span className="font-mono font-bold text-yellow-400">+{selectedDungeon.boss.xpReward} Combat XP</span>
          </div>
        </div>

        {/* Drops Preview */}
        <div>
          <span className="text-[11px] font-bold text-amber-400 uppercase tracking-wider block mb-1.5">
            Possíveis Recompensas & Itens Raros:
          </span>
          <div className="flex flex-wrap gap-1.5">
            {selectedDungeon.boss.lootTable.map((loot) => {
              const item = ITEMS_DATABASE[loot.itemId];
              return (
                <span
                  key={loot.itemId}
                  className="px-2 py-1 rounded-lg bg-stone-950 border border-stone-800 text-[11px] text-stone-300 flex items-center gap-1"
                >
                  <span className="text-amber-400">★</span> {item?.name || loot.itemId}
                </span>
              );
            })}
          </div>
        </div>

        {/* Action Button */}
        <div className="flex gap-2 pt-2">
          <button
            onClick={() => selectDungeon(null)}
            className="flex-1 py-2.5 rounded-xl bg-stone-800 text-stone-300 text-xs font-bold cursor-pointer hover:bg-stone-700"
          >
            Voltar ao Mapa
          </button>
          <button
            onClick={() => {
              selectDungeon(null);
              enterDungeon(selectedDungeon);
            }}
            className="flex-1 py-2.5 rounded-xl bg-gradient-to-r from-red-600 to-rose-600 hover:from-red-500 hover:to-rose-500 text-stone-100 text-xs font-extrabold shadow-lg shadow-red-950/50 flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Swords className="w-4 h-4" />
            <span>Adentrar Dungeon</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};
