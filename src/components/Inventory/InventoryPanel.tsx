import React, { useState } from 'react';
import {
  Shield,
  Sword,
  Shirt,
  Pickaxe,
  CircleDot,
  Coins,
  Heart,
  Zap,
  Trash2,
  Tag,
  Sparkles,
  Package,
} from 'lucide-react';
import { useGame } from '../../context/GameContext';
import { GameItem, InventorySlot, Equipment } from '../../types/game';
import { formatGold } from '../../utils/gameMath';

export const InventoryPanel: React.FC = () => {
  const {
    user,
    equipItem,
    unequipSlot,
    useConsumable,
    discardItem,
    createMarketListing,
    summonCompanion,
    activeCompanion,
    setIsCompanionModalOpen,
  } = useGame();


  const [selectedSlot, setSelectedSlot] = useState<InventorySlot | null>(null);
  const [showSellModal, setShowSellModal] = useState(false);
  const [sellPrice, setSellPrice] = useState<number>(10);
  const [sellQuantity, setSellQuantity] = useState<number>(1);

  if (!user) return null;

  // Calculate dynamic gear attributes
  let totalAtk = 10 + (user.skills.combat?.level || 1) * 3;
  let totalDef = 5;
  let totalGatherBonus = 0;

  (Object.values(user.equipment) as (GameItem | undefined)[]).forEach((eq) => {
    if (eq?.stats?.attack) totalAtk += eq.stats.attack;
    if (eq?.stats?.defense) totalDef += eq.stats.defense;
    if (eq?.stats?.gatheringBonus) totalGatherBonus += eq.stats.gatheringBonus;
  });

  const handleOpenSell = (slot: InventorySlot) => {
    setSelectedSlot(slot);
    setSellPrice(slot.item.value || 10);
    setSellQuantity(Math.min(1, slot.quantity));
    setShowSellModal(true);
  };

  const handleConfirmSell = () => {
    if (!selectedSlot) return;
    createMarketListing(selectedSlot.item.id, sellQuantity, sellPrice);
    setShowSellModal(false);
    setSelectedSlot(null);
  };

  return (
    <div className="flex flex-col h-full max-w-4xl mx-auto p-4 space-y-4 text-stone-100 overflow-y-auto">
      {/* Top Status & Currency Bar */}
      <div className="bg-stone-900/90 border-2 border-amber-800/60 rounded-2xl p-4 shadow-xl flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <img
            src={user.avatarUrl}
            alt={user.displayName}
            className="w-12 h-12 rounded-xl border-2 border-amber-500 bg-stone-950 object-cover shadow"
          />
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-base font-extrabold font-medieval text-amber-300">{user.displayName}</h2>
              <span className="text-[10px] px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 font-bold border border-amber-500/40">
                {user.title}
              </span>
            </div>
            <div className="flex items-center gap-3 mt-1 text-xs font-mono">
              <span className="flex items-center gap-1 text-rose-400">
                <Heart className="w-3.5 h-3.5 fill-rose-500" /> {user.hp} / {user.maxHp} HP
              </span>
              <span className="flex items-center gap-1 text-amber-400">
                <Zap className="w-3.5 h-3.5 fill-amber-500" /> {user.stamina} / {user.maxStamina} Stamina
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3 bg-stone-950 px-4 py-2 rounded-xl border border-amber-500/40 shadow-inner">
          <Coins className="w-5 h-5 text-yellow-400 animate-pulse" />
          <div>
            <span className="text-[10px] text-stone-400 uppercase tracking-wider block font-bold">Ouro (GP)</span>
            <span className="text-base font-extrabold font-mono text-yellow-400">{formatGold(user.gold)} GP</span>
          </div>
        </div>
      </div>

      {/* Main Grid: Equipment Paperdoll + 28-Slot Inventory */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-4 flex-1">
        {/* Equipment Paperdoll */}
        <div className="md:col-span-5 bg-stone-900/90 border border-amber-800/50 rounded-2xl p-4 shadow-xl flex flex-col justify-between">
          <div>
            <h3 className="text-xs font-bold text-amber-400 uppercase tracking-wider mb-3 flex items-center gap-1.5">
              <Shield className="w-4 h-4 text-amber-400" /> Equipamento de Batalha
            </h3>

            {/* Paperdoll Layout */}
            <div className="grid grid-cols-3 gap-2.5 max-w-[240px] mx-auto my-2">
              {/* Helmet */}
              <div className="col-start-2">
                <EquipmentSlotCard
                  slotKey="helmet"
                  item={user.equipment.helmet}
                  icon={<Shield className="w-5 h-5 text-stone-600" />}
                  onUnequip={() => unequipSlot('helmet')}
                />
              </div>

              {/* Weapon, Chest, Shield */}
              <div className="col-start-1 row-start-2">
                <EquipmentSlotCard
                  slotKey="weapon"
                  item={user.equipment.weapon}
                  icon={<Sword className="w-5 h-5 text-stone-600" />}
                  onUnequip={() => unequipSlot('weapon')}
                />
              </div>
              <div className="col-start-2 row-start-2">
                <EquipmentSlotCard
                  slotKey="chest"
                  item={user.equipment.chest}
                  icon={<Shirt className="w-5 h-5 text-stone-600" />}
                  onUnequip={() => unequipSlot('chest')}
                />
              </div>
              <div className="col-start-3 row-start-2">
                <EquipmentSlotCard
                  slotKey="shield"
                  item={user.equipment.shield}
                  icon={<Shield className="w-5 h-5 text-stone-600" />}
                  onUnequip={() => unequipSlot('shield')}
                />
              </div>

              {/* Tool & Ring */}
              <div className="col-start-1 row-start-3">
                <EquipmentSlotCard
                  slotKey="tool"
                  item={user.equipment.tool}
                  icon={<Pickaxe className="w-5 h-5 text-stone-600" />}
                  onUnequip={() => unequipSlot('tool')}
                />
              </div>
              <div className="col-start-3 row-start-3">
                <EquipmentSlotCard
                  slotKey="ring"
                  item={user.equipment.ring}
                  icon={<CircleDot className="w-5 h-5 text-stone-600" />}
                  onUnequip={() => unequipSlot('ring')}
                />
              </div>
            </div>
          </div>

          {/* Combat & Gathering Stats Breakdown */}
          <div className="mt-4 pt-3 border-t border-stone-800 grid grid-cols-3 gap-2 text-center text-xs">
            <div className="p-2 rounded-xl bg-rose-950/40 border border-rose-900/50">
              <span className="text-rose-400 font-extrabold font-mono text-sm block">{totalAtk}</span>
              <span className="text-[10px] text-stone-400">Ataque Total</span>
            </div>
            <div className="p-2 rounded-xl bg-blue-950/40 border border-blue-900/50">
              <span className="text-blue-400 font-extrabold font-mono text-sm block">{totalDef}</span>
              <span className="text-[10px] text-stone-400">Defesa Total</span>
            </div>
            <div className="p-2 rounded-xl bg-amber-950/40 border border-amber-900/50">
              <span className="text-amber-400 font-extrabold font-mono text-sm block">+{totalGatherBonus}%</span>
              <span className="text-[10px] text-stone-400">Bônus Coleta</span>
            </div>
          </div>
        </div>

        {/* 28-Slot OSRS Inventory Grid */}
        <div className="md:col-span-7 bg-stone-900/90 border border-amber-800/50 rounded-2xl p-4 shadow-xl flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-xs font-bold text-amber-400 uppercase tracking-wider flex items-center gap-1.5">
                <Package className="w-4 h-4 text-amber-400" /> Mochila de Aventureiro ({user.inventory.length}/28)
              </h3>
              <span className="text-[10px] text-stone-400 font-mono">Clique no item para opções</span>
            </div>

            {/* 4x7 Slot Grid */}
            <div className="grid grid-cols-4 sm:grid-cols-7 gap-2 p-2 bg-stone-950/80 rounded-xl border border-stone-800 min-h-[260px]">
              {Array.from({ length: 28 }).map((_, idx) => {
                const slot = user.inventory[idx];
                const isSelected = selectedSlot?.item.id === slot?.item.id;

                if (!slot) {
                  return (
                    <div
                      key={idx}
                      className="aspect-square rounded-xl bg-stone-900/30 border border-dashed border-stone-800 flex items-center justify-center text-stone-800 text-xs"
                    >
                      •
                    </div>
                  );
                }

                return (
                  <button
                    key={idx}
                    onClick={() => setSelectedSlot(slot)}
                    className={`aspect-square rounded-xl border p-1.5 flex flex-col items-center justify-between relative transition transform active:scale-95 cursor-pointer ${
                      isSelected
                        ? 'bg-amber-950 border-amber-400 ring-2 ring-amber-500/50'
                        : 'bg-stone-900 hover:bg-stone-800 border-stone-700'
                    }`}
                  >
                    <div className="w-full flex justify-end">
                      {slot.quantity > 1 && (
                        <span className="text-[9px] font-extrabold font-mono bg-amber-500/90 text-stone-950 px-1 rounded-sm leading-none">
                          {slot.quantity}
                        </span>
                      )}
                    </div>

                    <div className="text-xl my-auto">
                      {slot.item.category === 'weapon' && '⚔️'}
                      {slot.item.category === 'armor' && '🛡️'}
                      {slot.item.category === 'tool' && '⛏️'}
                      {slot.item.category === 'resource' && '🪵'}
                      {slot.item.category === 'material' && '📦'}
                      {slot.item.category === 'consumable' && '🧪'}
                      {slot.item.category === 'relic' && '✨'}
                    </div>

                    <span className="text-[8px] font-bold text-stone-300 truncate w-full text-center">
                      {slot.item.name}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Selected Item Action Drawer */}
          {selectedSlot && (
            <div className="mt-3 p-3 rounded-xl bg-stone-950 border border-amber-700/60 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 animate-in fade-in">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h4 className="text-xs font-bold text-amber-300 truncate">{selectedSlot.item.name}</h4>
                  <span className="text-[9px] px-1.5 py-0.2 rounded bg-amber-500/20 text-amber-400 font-mono">
                    x{selectedSlot.quantity}
                  </span>
                </div>
                <p className="text-[11px] text-stone-400 truncate max-w-sm">{selectedSlot.item.description}</p>
              </div>

              <div className="flex items-center gap-2 w-full sm:w-auto">
                {(selectedSlot.item.id.startsWith('cryopod_') ||
                  selectedSlot.item.name.toLowerCase().includes('criocápsula')) && (
                  <button
                    onClick={() => {
                      summonCompanion(selectedSlot.item.id);
                      setSelectedSlot(null);
                    }}
                    className="px-3 py-1.5 rounded-lg bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white text-xs font-black transition flex items-center gap-1.5 shadow-lg border border-purple-400 cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>
                      {activeCompanion && activeCompanion.isSummoned
                        ? 'Ver Companheiro'
                        : 'Invocar Companheiro'}
                    </span>
                  </button>
                )}

                {selectedSlot.item.equipSlot && (
                  <button
                    onClick={() => {
                      equipItem(selectedSlot.item);
                      setSelectedSlot(null);
                    }}
                    className="px-2.5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-stone-950 text-xs font-bold transition flex items-center gap-1 cursor-pointer"
                  >
                    <Shield className="w-3.5 h-3.5" /> Equipar
                  </button>
                )}

                {selectedSlot.item.category === 'consumable' &&
                  !selectedSlot.item.id.startsWith('cryopod_') &&
                  !selectedSlot.item.name.toLowerCase().includes('criocápsula') && (
                    <button
                      onClick={() => {
                        useConsumable(selectedSlot.item);
                        setSelectedSlot(null);
                      }}
                      className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition flex items-center gap-1 cursor-pointer"
                    >
                      <Zap className="w-3.5 h-3.5" /> Consumir
                    </button>
                  )}


                <button
                  onClick={() => handleOpenSell(selectedSlot)}
                  className="px-2.5 py-1.5 rounded-lg bg-stone-800 hover:bg-stone-700 border border-stone-700 text-amber-300 text-xs font-bold transition flex items-center gap-1 cursor-pointer"
                >
                  <Tag className="w-3.5 h-3.5" /> Vender
                </button>

                <button
                  onClick={() => {
                    discardItem(selectedSlot.item.id, 1);
                    setSelectedSlot(null);
                  }}
                  className="p-1.5 rounded-lg bg-rose-950/60 hover:bg-rose-900 border border-rose-800 text-rose-300 transition"
                  title="Descartar 1 unidade"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Market Listing Modal */}
      {showSellModal && selectedSlot && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div className="bg-stone-900 border-2 border-amber-600 rounded-2xl p-5 max-w-sm w-full shadow-2xl text-stone-100 space-y-4">
            <h3 className="text-sm font-extrabold font-medieval text-amber-400">
              Anunciar no Mercado Global
            </h3>
            <p className="text-xs text-stone-400">
              Defina o preço em ouro para vender <strong>{selectedSlot.item.name}</strong> para outros jogadores.
            </p>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-stone-300 mb-1">Quantidade</label>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    min={1}
                    max={selectedSlot.quantity}
                    value={sellQuantity}
                    onChange={(e) => setSellQuantity(Number(e.target.value))}
                    className="w-full px-3 py-2 bg-stone-950 border border-stone-700 rounded-lg text-amber-300 font-mono text-sm"
                  />
                  <button
                    onClick={() => setSellQuantity(selectedSlot.quantity)}
                    className="px-2.5 py-2 bg-stone-800 text-xs font-bold text-amber-400 rounded-lg"
                  >
                    Max
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-300 mb-1">Preço por Unidade (GP)</label>
                <input
                  type="number"
                  min={1}
                  value={sellPrice}
                  onChange={(e) => setSellPrice(Number(e.target.value))}
                  className="w-full px-3 py-2 bg-stone-950 border border-stone-700 rounded-lg text-yellow-400 font-mono text-sm"
                />
              </div>

              <div className="p-2.5 rounded-lg bg-stone-950 border border-stone-800 text-xs flex justify-between">
                <span className="text-stone-400">Receita Estimada:</span>
                <span className="font-mono font-bold text-yellow-400">{formatGold(sellQuantity * sellPrice)} GP</span>
              </div>
            </div>

            <div className="flex gap-2 pt-2">
              <button
                onClick={() => setShowSellModal(false)}
                className="flex-1 py-2 rounded-xl bg-stone-800 text-stone-300 text-xs font-bold"
              >
                Cancelar
              </button>
              <button
                onClick={handleConfirmSell}
                className="flex-1 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-stone-950 text-xs font-extrabold"
              >
                Confirmar Oferta
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

const EquipmentSlotCard: React.FC<{
  slotKey: string;
  item?: GameItem;
  icon: React.ReactNode;
  onUnequip: () => void;
}> = ({ slotKey, item, icon, onUnequip }) => {
  return (
    <div
      onClick={() => item && onUnequip()}
      className={`aspect-square rounded-2xl border-2 p-2 flex flex-col items-center justify-center relative group cursor-pointer transition ${
        item
          ? 'bg-amber-950/60 border-amber-500 shadow-md shadow-amber-950/50 hover:border-amber-400'
          : 'bg-stone-950/80 border-stone-800'
      }`}
      title={item ? `${item.name} (Clique para desequipar)` : slotKey}
    >
      {item ? (
        <>
          <span className="text-2xl">
            {item.category === 'weapon' && '⚔️'}
            {item.category === 'armor' && (slotKey === 'helmet' ? '🪖' : slotKey === 'shield' ? '🛡️' : '🥋')}
            {item.category === 'tool' && '⛏️'}
            {slotKey === 'ring' && '💍'}
          </span>
          <span className="text-[8px] font-bold text-amber-200 mt-1 truncate max-w-[50px] text-center">
            {item.name}
          </span>
        </>
      ) : (
        icon
      )}
    </div>
  );
};
