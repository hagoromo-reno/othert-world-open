import React from 'react';
import {
  Package,
  Heart,
  ArrowDownToLine,
  Settings2,
  AlertTriangle,
  Sparkles,
  Footprints,
  Pickaxe,
  Pause,
  Shield,
} from 'lucide-react';
import { TamedCompanion } from '../../types/dinosaur';
import { ARK_ISLAND_DINOSAURS } from '../../data/arkDinosaurDatabase';

interface CompanionQuickHUDProps {
  companion: TamedCompanion | null;
  onOpenCompanionModal: () => void;
  onQuickUnload: () => void;
}

export const CompanionQuickHUD: React.FC<CompanionQuickHUDProps> = ({
  companion,
  onOpenCompanionModal,
  onQuickUnload,
}) => {
  if (!companion || !companion.isSummoned) return null;

  const config = ARK_ISLAND_DINOSAURS[companion.speciesId] || ARK_ISLAND_DINOSAURS.parasaur;
  const isEncumbered = companion.currentWeight >= companion.maxWeight;
  const weightRatio = Math.min(1, companion.currentWeight / (companion.maxWeight || 300));
  const hpRatio = Math.max(0, Math.min(1, companion.hp / (companion.maxHp || 100)));

  return (
    <div className="absolute top-14 left-2 sm:left-4 z-20 pointer-events-auto max-w-[280px] sm:max-w-xs animate-in fade-in slide-in-from-left-4">
      <div
        className={`p-2.5 sm:p-3 rounded-2xl backdrop-blur-md border shadow-2xl transition-all duration-300 ${
          isEncumbered
            ? 'bg-rose-950/90 border-rose-500 ring-2 ring-rose-500/50'
            : 'bg-stone-950/85 border-amber-500/60 shadow-amber-950/40'
        }`}
      >
        {/* Top Header */}
        <div className="flex items-center justify-between gap-2 mb-1.5">
          <div className="flex items-center gap-2 min-w-0">
            <button
              onClick={onOpenCompanionModal}
              className="w-8 h-8 rounded-xl flex items-center justify-center text-sm border shadow shrink-0 cursor-pointer transition hover:scale-105 active:scale-95"
              style={{
                backgroundColor: companion.primaryColor,
                borderColor: isEncumbered ? '#ef4444' : '#f59e0b',
              }}
              title="Abrir Painel do Companheiro"
            >
              <span>{config.diet === 'carnivore' ? '🦖' : '🦕'}</span>
            </button>

            <div className="min-w-0">
              <div className="flex items-center gap-1.5 truncate">
                <span className="text-xs font-black text-amber-300 truncate">
                  {companion.customName || config.name}
                </span>
                <span className="text-[9px] font-bold bg-amber-500/20 text-amber-300 px-1 py-0.2 rounded border border-amber-500/40 shrink-0">
                  Nv.{companion.level}
                </span>
              </div>

              {/* Specialty Badge & Status Badge */}
              <div className="flex flex-wrap items-center gap-1 mt-0.5">
                <span className="text-[8px] font-extrabold px-1.5 py-0.2 rounded-md bg-stone-900 text-stone-300 border border-stone-700/80">
                  {companion.harvestSpecialty === 'foliage_wood' && '🪵 Madeiras & Fibras'}
                  {companion.harvestSpecialty === 'minerals_metal' && '⛏️ Metais & Rochas'}
                  {companion.harvestSpecialty === 'hunting_meat' && '🥩 Carnes & Couro'}
                  {companion.harvestSpecialty === 'scout_aerial' && '🦅 Pesca & Aéreo'}
                </span>

                {isEncumbered ? (
                  <span className="text-[9px] font-black text-rose-300 bg-rose-900/80 px-1.5 py-0.2 rounded-full flex items-center gap-1 animate-pulse border border-rose-500">
                    <AlertTriangle className="w-2.5 h-2.5" /> CHEIO (Descarregar)
                  </span>
                ) : companion.actionState === 'moving_to_target' ? (
                  <span className="text-[9px] font-bold text-amber-300 bg-amber-950 px-1.5 py-0.2 rounded-full flex items-center gap-1 border border-amber-500/50 animate-pulse">
                    <Footprints className="w-2.5 h-2.5 animate-bounce" /> Indo até {companion.targetNodeName || 'Recurso'}
                  </span>
                ) : companion.actionState === 'gathering' ? (
                  <span className="text-[9px] font-bold text-emerald-300 bg-emerald-950 px-1.5 py-0.2 rounded-full flex items-center gap-1 border border-emerald-500/50">
                    <Pickaxe className="w-2.5 h-2.5 animate-spin" /> Coletando ({companion.actionProgress || 0}%)
                  </span>
                ) : companion.actionState === 'returning_to_player' ? (
                  <span className="text-[9px] font-bold text-cyan-300 bg-cyan-950 px-1.5 py-0.2 rounded-full flex items-center gap-1 border border-cyan-500/50">
                    <Footprints className="w-2.5 h-2.5" /> Retornando c/ Carga
                  </span>
                ) : companion.command === 'harvest' ? (
                  <span className="text-[9px] font-bold text-emerald-300 bg-emerald-950 px-1.5 py-0.2 rounded-full flex items-center gap-1 border border-emerald-500/40">
                    <Pickaxe className="w-2.5 h-2.5" /> {companion.targetNodeName || 'Pronto p/ Colher'}
                  </span>
                ) : companion.command === 'guard' ? (
                  <span className="text-[9px] font-bold text-blue-300 bg-blue-950 px-1.5 py-0.2 rounded-full flex items-center gap-1 border border-blue-500/40">
                    <Shield className="w-2.5 h-2.5" /> Protegendo
                  </span>
                ) : companion.command === 'stay' ? (
                  <span className="text-[9px] font-bold text-stone-300 bg-stone-900 px-1.5 py-0.2 rounded-full flex items-center gap-1 border border-stone-700">
                    <Pause className="w-2.5 h-2.5" /> Parado
                  </span>
                ) : (
                  <span className="text-[9px] font-bold text-amber-300 bg-amber-950 px-1.5 py-0.2 rounded-full flex items-center gap-1 border border-amber-500/40">
                    <Footprints className="w-2.5 h-2.5" /> Seguindo
                  </span>
                )}
              </div>
            </div>
          </div>

          <button
            onClick={onOpenCompanionModal}
            className="p-1 rounded-lg bg-stone-900 hover:bg-stone-800 border border-stone-700 text-stone-300 hover:text-amber-400 transition cursor-pointer"
            title="Opções do Companheiro"
          >
            <Settings2 className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Weight Bar */}
        <div className="space-y-1 my-1.5">
          <div className="flex justify-between text-[10px] font-mono font-bold">
            <span className="text-stone-400 flex items-center gap-1">
              <Package className="w-2.5 h-2.5 text-amber-400" /> Carga
            </span>
            <span className={isEncumbered ? 'text-rose-400' : 'text-amber-300'}>
              {companion.currentWeight} / {companion.maxWeight} kg ({Math.round(weightRatio * 100)}%)
            </span>
          </div>
          <div className="w-full h-1.5 bg-stone-900 rounded-full overflow-hidden border border-stone-800">
            <div
              className={`h-full transition-all duration-300 ${
                isEncumbered
                  ? 'bg-rose-500'
                  : weightRatio > 0.75
                  ? 'bg-amber-500'
                  : 'bg-emerald-500'
              }`}
              style={{ width: `${Math.min(100, weightRatio * 100)}%` }}
            />
          </div>
        </div>

        {/* Quick Action Button */}
        {companion.inventory.length > 0 && (
          <button
            onClick={onQuickUnload}
            className="w-full mt-1.5 py-1.5 px-2 rounded-xl bg-amber-500 hover:bg-amber-400 active:bg-amber-600 text-stone-950 font-black text-[11px] transition flex items-center justify-center gap-1.5 shadow cursor-pointer"
          >
            <ArrowDownToLine className="w-3.5 h-3.5" />
            <span>Descarregar ({companion.currentWeight}kg)</span>
          </button>
        )}
      </div>
    </div>
  );
};
