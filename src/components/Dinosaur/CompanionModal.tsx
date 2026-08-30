import React, { useState } from 'react';
import {
  X,
  Heart,
  Zap,
  Package,
  ArrowDownToLine,
  Play,
  Pause,
  Shield,
  Pickaxe,
  Footprints,
  Sparkles,
  Award,
  AlertTriangle,
  Radio,
  Trash2,
  Box,
  Compass,
  Beef,
  Flame,
} from 'lucide-react';
import { TamedCompanion, CompanionCommand, CompanionStance } from '../../types/dinosaur';
import { ARK_ISLAND_DINOSAURS } from '../../data/arkDinosaurDatabase';
import { ITEMS_DATABASE } from '../../data/gameData';
import { formatGold } from '../../utils/gameMath';

interface CompanionModalProps {
  companion: TamedCompanion | null;
  isOpen: boolean;
  onClose: () => void;
  onSetCommand: (command: CompanionCommand) => void;
  onSetStance: (stance: CompanionStance) => void;
  onUnloadInventory: () => void;
  onRecallToCryopod: () => void;
  onFeedCompanion: () => void;
  onRenameCompanion: (newName: string) => void;
  onMountCompanion?: () => void;
  onDismountCompanion?: () => void;
}

export const CompanionModal: React.FC<CompanionModalProps> = ({
  companion,
  isOpen,
  onClose,
  onSetCommand,
  onSetStance,
  onUnloadInventory,
  onRecallToCryopod,
  onFeedCompanion,
  onRenameCompanion,
  onMountCompanion,
  onDismountCompanion,
}) => {
  const [isEditingName, setIsEditingName] = useState(false);
  const [nameInput, setNameInput] = useState('');

  if (!isOpen || !companion) return null;

  const config = ARK_ISLAND_DINOSAURS[companion.speciesId] || ARK_ISLAND_DINOSAURS.parasaur;
  const weightRatio = Math.min(1, companion.currentWeight / (companion.maxWeight || 300));
  const hpRatio = Math.max(0, Math.min(1, companion.hp / (companion.maxHp || 100)));
  const isEncumbered = companion.currentWeight >= companion.maxWeight;

  const handleStartRename = () => {
    setNameInput(companion.customName || config.name);
    setIsEditingName(true);
  };

  const handleSaveRename = () => {
    if (nameInput.trim()) {
      onRenameCompanion(nameInput.trim());
    }
    setIsEditingName(false);
  };

  const specialtyLabels: Record<string, { label: string; icon: string; desc: string }> = {
    foliage_wood: {
      label: 'Farma Madeira, Fibras e Frutas',
      icon: '🪵',
      desc: 'Herbívoros gigantes colhem grandes volumes de troncos, palha e bagas curativas.',
    },
    minerals_metal: {
      label: 'Garimpa Minérios, Ferro e Pedras',
      icon: '⛏️',
      desc: 'Armaduras pesadas e caudas maciças estilhaçam rochas de ferro, cobre e obsidiana.',
    },
    hunting_meat: {
      label: 'Caça, Coleta Carnes e Couro',
      icon: '🥩',
      desc: 'Predadores ágeis estraçalham carcaças para obter carne nobre, couro rígido e ossos.',
    },
    scout_aerial: {
      label: 'Exploração Aérea & Pesca',
      icon: '🦅',
      desc: 'Voa sobre os biomas, pescando peixes frescos e coletando ervas raras de penhascos.',
    },
  };

  const specInfo = specialtyLabels[companion.harvestSpecialty] || specialtyLabels.foliage_wood;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/85 backdrop-blur-md animate-in fade-in">
      <div className="bg-stone-900/95 border-2 border-amber-500/80 rounded-3xl max-w-lg w-full max-h-[90vh] overflow-y-auto shadow-2xl flex flex-col text-stone-100">
        {/* Header with Dino Colors & Aura */}
        <div
          className="p-4 sm:p-5 border-b border-amber-600/40 relative flex items-center justify-between"
          style={{
            background: `linear-gradient(135deg, ${companion.primaryColor}44 0%, rgba(12, 10, 9, 0.95) 100%)`,
          }}
        >
          <div className="flex items-center gap-3.5">
            <div
              className="w-13 h-13 rounded-2xl flex items-center justify-center text-2xl border-2 shadow-lg relative shrink-0"
              style={{
                backgroundColor: companion.primaryColor,
                borderColor: '#f59e0b',
              }}
            >
              <span>{specInfo.icon}</span>
              <span className="absolute -bottom-1 -right-1 bg-amber-500 text-stone-950 text-[9px] font-black px-1.5 py-0.2 rounded-full border border-stone-900 shadow">
                Nv.{companion.level}
              </span>
            </div>

            <div className="min-w-0">
              <div className="flex items-center gap-2">
                {isEditingName ? (
                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      value={nameInput}
                      onChange={(e) => setNameInput(e.target.value)}
                      className="bg-stone-950 px-2 py-0.5 rounded border border-amber-500 text-xs font-bold text-amber-300 w-36"
                      autoFocus
                    />
                    <button
                      onClick={handleSaveRename}
                      className="text-[10px] bg-amber-500 text-stone-950 px-2 py-0.5 rounded font-black cursor-pointer"
                    >
                      Salvar
                    </button>
                  </div>
                ) : (
                  <button
                    onClick={handleStartRename}
                    className="text-base font-black font-medieval text-amber-300 flex items-center gap-1.5 hover:underline cursor-pointer truncate"
                    title="Clique para renomear"
                  >
                    <span>{companion.customName || config.name}</span>
                    <span className="text-[10px] text-amber-400/70 font-normal">✎</span>
                  </button>
                )}
                <span className="text-[10px] bg-amber-500/20 text-amber-300 px-2 py-0.5 rounded-full font-bold border border-amber-500/40 shrink-0">
                  🐾 Companheiro Ativo
                </span>
              </div>

              <p className="text-[11px] text-stone-400 truncate">
                {config.name} • {companion.gender === 'male' ? 'Macho ♂' : 'Fêmea ♀'}
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 rounded-xl bg-stone-800/80 hover:bg-stone-700 text-stone-400 hover:text-white transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content Body */}
        <div className="p-4 sm:p-5 space-y-4">
          {/* Health & Weight Vitals */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {/* Health */}
            <div className="bg-stone-950/80 border border-stone-800 p-3 rounded-2xl space-y-1.5">
              <div className="flex justify-between text-xs font-bold">
                <span className="text-emerald-400 flex items-center gap-1">
                  <Heart className="w-3.5 h-3.5 fill-emerald-500" /> Vida
                </span>
                <span className="text-stone-300 font-mono text-[11px]">
                  {companion.hp} / {companion.maxHp} HP
                </span>
              </div>
              <div className="w-full h-2.5 bg-stone-800 rounded-full overflow-hidden border border-stone-700">
                <div
                  className="h-full bg-gradient-to-r from-emerald-600 to-emerald-400 transition-all duration-300"
                  style={{ width: `${hpRatio * 100}%` }}
                />
              </div>
            </div>

            {/* Weight / Carga */}
            <div className="bg-stone-950/80 border border-stone-800 p-3 rounded-2xl space-y-1.5">
              <div className="flex justify-between text-xs font-bold">
                <span className="text-amber-400 flex items-center gap-1">
                  <Package className="w-3.5 h-3.5" /> Capacidade de Carga
                </span>
                <span
                  className={`font-mono text-[11px] font-bold ${
                    isEncumbered ? 'text-rose-400 animate-pulse' : 'text-stone-300'
                  }`}
                >
                  {companion.currentWeight} / {companion.maxWeight} kg
                </span>
              </div>
              <div className="w-full h-2.5 bg-stone-800 rounded-full overflow-hidden border border-stone-700">
                <div
                  className={`h-full transition-all duration-300 ${
                    isEncumbered
                      ? 'bg-rose-500 animate-pulse'
                      : weightRatio > 0.75
                      ? 'bg-amber-500'
                      : 'bg-emerald-500'
                  }`}
                  style={{ width: `${Math.min(100, weightRatio * 100)}%` }}
                />
              </div>
            </div>
          </div>

          {/* Encumbered Warning Banner */}
          {isEncumbered && (
            <div className="p-3 rounded-2xl bg-rose-950/90 border-2 border-rose-500 flex items-center justify-between gap-2 text-rose-200 text-xs font-bold animate-bounce">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-5 h-5 text-rose-400 shrink-0" />
                <div>
                  <p className="font-black text-rose-300">Carga Máxima Atingida (100%)!</p>
                  <p className="text-[10px] text-rose-300/80 font-normal">
                    O animal está pesado e retornou ao jogador. Descarregue os materiais para que ele volte ao trabalho!
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* MOUNT / DISMOUNT ACTION BUTTON */}
          {companion.isRideable && (
            <button
              onClick={() => {
                if (companion.isMounted) {
                  onDismountCompanion?.();
                } else {
                  onMountCompanion?.();
                  onClose();
                }
              }}
              className={`w-full py-3 px-4 rounded-2xl font-black text-sm transition flex items-center justify-center gap-2 shadow-lg cursor-pointer ${
                companion.isMounted
                  ? 'bg-red-950 hover:bg-red-900 border border-red-500 text-red-200'
                  : 'bg-gradient-to-r from-emerald-600 to-teal-500 hover:from-emerald-500 hover:to-teal-400 text-stone-950 border border-emerald-300'
              }`}
            >
              <span>{companion.isMounted ? '🦶' : '🏇'}</span>
              <span>
                {companion.isMounted
                  ? `Desmontar de ${companion.customName}`
                  : `Montar em ${companion.customName} (Velocidade ${companion.rideSpeedMultiplier || 1.8}x)`}
              </span>
            </button>
          )}

          {/* UNLOAD ALL RESOURCES BUTTON (DESTAQUE COM DISTÂNCIA) */}
          <button
            onClick={onUnloadInventory}
            disabled={companion.inventory.length === 0}
            className={`w-full py-3 px-4 rounded-2xl font-black text-sm transition flex items-center justify-center gap-2.5 shadow-xl cursor-pointer ${
              companion.inventory.length > 0
                ? 'bg-gradient-to-r from-amber-500 via-yellow-400 to-amber-500 hover:from-amber-400 hover:to-yellow-300 active:scale-[0.98] text-stone-950 border-2 border-yellow-200 ring-4 ring-amber-500/30'
                : 'bg-stone-800 text-stone-500 border border-stone-700 cursor-not-allowed'
            }`}
          >
            <ArrowDownToLine className="w-5 h-5" />
            <span>
              {companion.inventory.length > 0
                ? `Descarregar Tudo (${companion.inventory.reduce(
                    (s, i) => s + i.quantity,
                    0
                  )} itens - ${companion.currentWeight}kg)`
                : 'Alforje do Dinossauro Vazio (0kg)'}
            </span>
          </button>

          {/* Specialty Info Card */}
          <div className="p-3 rounded-2xl bg-stone-950/90 border border-stone-800 flex items-center gap-3">
            <span className="text-2xl">{specInfo.icon}</span>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h4 className="text-xs font-black text-amber-300">{specInfo.label}</h4>
              </div>
              <p className="text-[11px] text-stone-400 leading-tight mt-0.5">{specInfo.desc}</p>
            </div>
          </div>

          {/* Tactical Commands Selector */}
          <div className="space-y-2">
            <label className="text-xs font-bold text-amber-400 uppercase tracking-wider block">
              Comando de Ação
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <button
                onClick={() => onSetCommand('follow')}
                className={`py-2.5 px-2 rounded-xl text-xs font-extrabold flex flex-col items-center gap-1 border transition cursor-pointer ${
                  companion.command === 'follow'
                    ? 'bg-amber-500 text-stone-950 border-amber-300 shadow-md scale-[1.02]'
                    : 'bg-stone-950 hover:bg-stone-800 border-stone-700 text-stone-300'
                }`}
              >
                <Footprints className="w-4 h-4" />
                <span>🏃 Seguir</span>
              </button>

              <button
                onClick={() => onSetCommand('harvest')}
                className={`py-2.5 px-2 rounded-xl text-xs font-extrabold flex flex-col items-center gap-1 border transition cursor-pointer ${
                  companion.command === 'harvest'
                    ? 'bg-emerald-500 text-stone-950 border-emerald-300 shadow-md scale-[1.02]'
                    : 'bg-stone-950 hover:bg-stone-800 border-stone-700 text-stone-300'
                }`}
              >
                <Pickaxe className="w-4 h-4" />
                <span>⛏️ Garimpar</span>
              </button>

              <button
                onClick={() => onSetCommand('guard')}
                className={`py-2.5 px-2 rounded-xl text-xs font-extrabold flex flex-col items-center gap-1 border transition cursor-pointer ${
                  companion.command === 'guard'
                    ? 'bg-blue-500 text-stone-950 border-blue-300 shadow-md scale-[1.02]'
                    : 'bg-stone-950 hover:bg-stone-800 border-stone-700 text-stone-300'
                }`}
              >
                <Shield className="w-4 h-4" />
                <span>🛡️ Proteger</span>
              </button>

              <button
                onClick={() => onSetCommand('stay')}
                className={`py-2.5 px-2 rounded-xl text-xs font-extrabold flex flex-col items-center gap-1 border transition cursor-pointer ${
                  companion.command === 'stay'
                    ? 'bg-rose-500 text-white border-rose-300 shadow-md scale-[1.02]'
                    : 'bg-stone-950 hover:bg-stone-800 border-stone-700 text-stone-300'
                }`}
              >
                <Pause className="w-4 h-4" />
                <span>🛑 Ficar Aqui</span>
              </button>
            </div>
          </div>

          {/* Stance Selector */}
          <div className="space-y-2">
            <label className="text-xs font-bold text-amber-400 uppercase tracking-wider block">
              Postura de Combate
            </label>
            <div className="grid grid-cols-3 gap-2">
              <button
                onClick={() => onSetStance('passive')}
                className={`py-2 px-2 rounded-xl text-xs font-bold border transition cursor-pointer ${
                  companion.stance === 'passive'
                    ? 'bg-stone-800 border-stone-400 text-stone-100 ring-2 ring-stone-400/40'
                    : 'bg-stone-950 hover:bg-stone-850 border-stone-800 text-stone-400'
                }`}
              >
                🟢 Passivo
              </button>
              <button
                onClick={() => onSetStance('neutral')}
                className={`py-2 px-2 rounded-xl text-xs font-bold border transition cursor-pointer ${
                  companion.stance === 'neutral'
                    ? 'bg-amber-950 border-amber-500 text-amber-300 ring-2 ring-amber-500/40'
                    : 'bg-stone-950 hover:bg-stone-850 border-stone-800 text-stone-400'
                }`}
              >
                🟡 Neutro (Defende)
              </button>
              <button
                onClick={() => onSetStance('aggressive')}
                className={`py-2 px-2 rounded-xl text-xs font-bold border transition cursor-pointer ${
                  companion.stance === 'aggressive'
                    ? 'bg-red-950 border-red-500 text-red-300 ring-2 ring-red-500/40'
                    : 'bg-stone-950 hover:bg-stone-850 border-stone-800 text-stone-400'
                }`}
              >
                🔴 Agressivo
              </button>
            </div>
          </div>

          {/* Saddlebag / Inventory Grid */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-stone-300 flex items-center gap-1.5">
                <Box className="w-4 h-4 text-amber-400" />
                <span>Alforje do Dinossauro ({companion.inventory.length} tipos de itens)</span>
              </label>
              <span className="text-[10px] text-stone-400 font-mono font-bold">
                {companion.currentWeight}kg / {companion.maxWeight}kg
              </span>
            </div>

            <div className="p-3 bg-stone-950 rounded-2xl border border-stone-800 max-h-40 overflow-y-auto space-y-2">
              {companion.inventory.length === 0 ? (
                <div className="py-6 text-center text-stone-500 text-xs">
                  O alforje está vazio. Coloque o dinossauro no modo <strong>⛏️ Garimpar</strong> para coletar recursos automaticamente nas proximidades!
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {companion.inventory.map((slot, idx) => (
                    <div
                      key={idx}
                      className="p-2 rounded-xl bg-stone-900 border border-stone-700 flex items-center gap-2 text-xs"
                    >
                      <div className="text-lg">{slot.itemIcon || '📦'}</div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-1">
                          <span className="font-bold text-stone-200 truncate">{slot.itemName}</span>
                          <span className="text-[10px] font-mono font-black text-amber-400 bg-stone-950 px-1 rounded">
                            x{slot.quantity}
                          </span>
                        </div>
                        <span className="text-[9px] text-stone-400">
                          {Math.round(slot.unitWeight * slot.quantity * 10) / 10}kg
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Action Footer (Feed, Recall) */}
          <div className="grid grid-cols-2 gap-2 pt-2 border-t border-stone-800">
            <button
              onClick={onFeedCompanion}
              className="py-2.5 px-3 rounded-xl bg-stone-800 hover:bg-stone-750 border border-stone-700 text-stone-200 text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer"
            >
              <Beef className="w-4 h-4 text-rose-400" />
              <span>Alimentar / Curar</span>
            </button>

            <button
              onClick={onRecallToCryopod}
              className="py-2.5 px-3 rounded-xl bg-purple-950/80 hover:bg-purple-900 border border-purple-600/70 text-purple-200 text-xs font-black flex items-center justify-center gap-1.5 transition cursor-pointer"
            >
              <Sparkles className="w-4 h-4 text-purple-400" />
              <span>Guardar na Criocápsula</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
