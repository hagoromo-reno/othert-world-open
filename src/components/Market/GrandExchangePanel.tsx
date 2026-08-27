import React, { useState } from 'react';
import {
  Coins,
  TrendingUp,
  Search,
  ShoppingCart,
  Tag,
  Clock,
  ArrowUpRight,
  ShieldCheck,
  CheckCircle,
  XCircle,
  Package,
  Layers,
} from 'lucide-react';
import { useGame } from '../../context/GameContext';
import { ITEMS_DATABASE } from '../../data/gameData';
import { formatGold } from '../../utils/gameMath';
import { MarketListing } from '../../types/game';

export const GrandExchangePanel: React.FC = () => {
  const {
    user,
    marketListings,
    buyMarketListing,
    cancelMarketListing,
  } = useGame();

  const [activeTab, setActiveTab] = useState<'buy' | 'my_sales'>('buy');
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [buyingListing, setBuyingListing] = useState<MarketListing | null>(null);
  const [buyQuantity, setBuyQuantity] = useState<number>(1);

  if (!user) return null;

  const filteredListings = marketListings.filter((listing) => {
    if (listing.status !== 'active') return false;
    const item = ITEMS_DATABASE[listing.itemId];
    if (!item) return false;

    const matchesSearch = item.name.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesCategory = categoryFilter === 'all' ? true : item.category === categoryFilter;

    return matchesSearch && matchesCategory;
  });

  const myListings = marketListings.filter((l) => l.sellerId === user.uid);

  const handleOpenBuy = (listing: MarketListing) => {
    setBuyingListing(listing);
    setBuyQuantity(1);
  };

  const handleConfirmBuy = () => {
    if (!buyingListing) return;
    buyMarketListing(buyingListing.id, buyQuantity);
    setBuyingListing(null);
  };

  return (
    <div className="flex flex-col h-full max-w-4xl mx-auto p-4 space-y-4 text-stone-100 overflow-y-auto">
      {/* Header Banner (Grand Exchange) */}
      <div className="bg-gradient-to-r from-amber-950/90 via-stone-900 to-stone-900 border-2 border-amber-700/70 rounded-2xl p-4 shadow-xl flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-xl bg-amber-500/20 border border-amber-500/40 flex items-center justify-center text-amber-400">
            <Coins className="w-7 h-7" />
          </div>
          <div>
            <h2 className="text-lg font-extrabold font-medieval text-amber-300">Mercado Global (Grand Exchange)</h2>
            <p className="text-xs text-stone-400">Compre e venda recursos, barras e equipamentos com jogadores reais.</p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div className="px-4 py-2 rounded-xl bg-stone-950 border border-amber-500/40 shadow-inner flex items-center gap-2">
            <Coins className="w-4 h-4 text-yellow-400" />
            <div>
              <span className="text-[10px] text-stone-400 uppercase font-bold block">Seu Saldo</span>
              <span className="text-sm font-extrabold font-mono text-yellow-400">{formatGold(user.gold)} GP</span>
            </div>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-2 border-b border-stone-800 pb-2">
        <button
          onClick={() => setActiveTab('buy')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition flex items-center gap-2 cursor-pointer ${
            activeTab === 'buy'
              ? 'bg-amber-500 text-stone-950 shadow-md'
              : 'bg-stone-900 text-stone-400 hover:text-stone-200 border border-stone-800'
          }`}
        >
          <ShoppingCart className="w-3.5 h-3.5" /> Comprar Ofertas ({filteredListings.length})
        </button>
        <button
          onClick={() => setActiveTab('my_sales')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition flex items-center gap-2 cursor-pointer ${
            activeTab === 'my_sales'
              ? 'bg-amber-500 text-stone-950 shadow-md'
              : 'bg-stone-900 text-stone-400 hover:text-stone-200 border border-stone-800'
          }`}
        >
          <Tag className="w-3.5 h-3.5" /> Minhas Ofertas Ativas ({myListings.length})
        </button>
      </div>

      {activeTab === 'buy' ? (
        <div className="space-y-3">
          {/* Search & Category Filter Bar */}
          <div className="flex flex-col sm:flex-row gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 transform -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar item no mercado..."
                className="w-full pl-9 pr-4 py-2 bg-stone-900 border border-stone-800 rounded-xl text-xs text-stone-200 focus:outline-none focus:border-amber-500"
              />
            </div>

            <div className="flex gap-1 overflow-x-auto pb-1 sm:pb-0">
              {['all', 'resource', 'material', 'weapon', 'armor', 'consumable'].map((cat) => (
                <button
                  key={cat}
                  onClick={() => setCategoryFilter(cat)}
                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold whitespace-nowrap transition ${
                    categoryFilter === cat
                      ? 'bg-amber-950 border border-amber-500 text-amber-300'
                      : 'bg-stone-950 border border-stone-800 text-stone-400 hover:border-stone-700'
                  }`}
                >
                  {cat === 'all' && 'Todos'}
                  {cat === 'resource' && 'Recursos'}
                  {cat === 'material' && 'Barras & Forja'}
                  {cat === 'weapon' && 'Armas'}
                  {cat === 'armor' && 'Armaduras'}
                  {cat === 'consumable' && 'Poções & Comida'}
                </button>
              ))}
            </div>
          </div>

          {/* Listings List */}
          <div className="space-y-2 max-h-[500px] overflow-y-auto pr-1">
            {filteredListings.length === 0 ? (
              <div className="p-8 text-center bg-stone-900/60 rounded-2xl border border-stone-800 text-stone-500 text-xs">
                Nenhuma oferta encontrada para este filtro.
              </div>
            ) : (
              filteredListings.map((listing) => {
                const item = ITEMS_DATABASE[listing.itemId];
                if (!item) return null;

                const isSelf = listing.sellerId === user.uid;

                return (
                  <div
                    key={listing.id}
                    className="p-3 rounded-xl bg-stone-900/90 border border-stone-800 hover:border-amber-700/60 transition flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-md"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-11 h-11 rounded-xl bg-stone-950 border border-stone-800 flex items-center justify-center text-xl shadow">
                        {item.category === 'weapon' && '⚔️'}
                        {item.category === 'armor' && '🛡️'}
                        {item.category === 'material' && '📦'}
                        {item.category === 'resource' && '🪵'}
                        {item.category === 'consumable' && '🧪'}
                        {item.category === 'relic' && '✨'}
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <h4 className="text-xs font-bold text-stone-200">{item.name}</h4>
                          <span className="text-[9px] uppercase px-1.5 py-0.2 rounded bg-amber-500/10 text-amber-400 font-bold">
                            {item.rarity}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 text-[11px] text-stone-400 mt-0.5">
                          <span className="flex items-center gap-1">
                            Vendedor: <strong className="text-stone-300">{listing.sellerName}</strong>
                          </span>
                          <span>•</span>
                          <span>Estoque: <strong className="text-amber-300 font-mono">{listing.quantity}x</strong></span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-between sm:justify-end gap-4">
                      <div className="text-right">
                        <div className="flex items-center gap-1 text-sm font-extrabold font-mono text-yellow-400">
                          <Coins className="w-3.5 h-3.5" /> {formatGold(listing.pricePerUnit)} GP
                        </div>
                        <span className="text-[9px] text-stone-500">por unidade</span>
                      </div>

                      {isSelf ? (
                        <span className="px-3 py-1.5 rounded-lg bg-stone-800 border border-stone-700 text-stone-400 text-xs font-bold">
                          Sua Oferta
                        </span>
                      ) : (
                        <button
                          onClick={() => handleOpenBuy(listing)}
                          className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-stone-950 text-xs font-extrabold shadow transition transform active:scale-95 cursor-pointer flex items-center gap-1"
                        >
                          <ShoppingCart className="w-3.5 h-3.5" /> Comprar
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      ) : (
        /* My Listings Tab */
        <div className="space-y-3">
          {myListings.length === 0 ? (
            <div className="p-8 text-center bg-stone-900/60 rounded-2xl border border-stone-800 text-stone-400 text-xs space-y-2">
              <Package className="w-8 h-8 text-stone-600 mx-auto" />
              <p>Você não possui itens anunciados no momento.</p>
              <p className="text-[11px] text-stone-500">
                Abra sua <strong>Mochila</strong>, selecione um recurso ou equipamento e clique em <strong>Vender</strong>.
              </p>
            </div>
          ) : (
            myListings.map((listing) => {
              const item = ITEMS_DATABASE[listing.itemId];
              if (!item) return null;

              return (
                <div
                  key={listing.id}
                  className="p-3 rounded-xl bg-stone-900/90 border border-amber-900/40 flex items-center justify-between gap-3 shadow-md"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-lg bg-stone-950 border border-stone-800 flex items-center justify-center text-lg">
                      📦
                    </div>
                    <div>
                      <h4 className="text-xs font-bold text-stone-200">{item.name}</h4>
                      <p className="text-[11px] text-stone-400">
                        Preço unitário: <strong className="text-yellow-400 font-mono">{listing.pricePerUnit} GP</strong> • Quantidade:{' '}
                        <strong className="text-amber-300 font-mono">{listing.quantity}x</strong>
                      </p>
                    </div>
                  </div>

                  <button
                    onClick={() => cancelMarketListing(listing.id)}
                    className="px-3 py-1.5 rounded-lg bg-rose-950/60 hover:bg-rose-900 border border-rose-800 text-rose-300 text-xs font-bold transition flex items-center gap-1 cursor-pointer"
                  >
                    <XCircle className="w-3.5 h-3.5" /> Cancelar Oferta
                  </button>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* Buy Dialog Modal */}
      {buyingListing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div className="bg-stone-900 border-2 border-amber-600 rounded-2xl p-5 max-w-sm w-full shadow-2xl text-stone-100 space-y-4">
            <h3 className="text-sm font-extrabold font-medieval text-amber-400">
              Confirmar Compra no Mercado
            </h3>
            
            {(() => {
              const item = ITEMS_DATABASE[buyingListing.itemId];
              const totalCost = buyQuantity * buyingListing.pricePerUnit;
              const hasEnoughGold = user.gold >= totalCost;

              return (
                <div className="space-y-3">
                  <div className="p-3 rounded-xl bg-stone-950 border border-stone-800 flex items-center gap-3">
                    <div className="text-2xl">📦</div>
                    <div>
                      <h4 className="text-xs font-bold text-amber-300">{item?.name}</h4>
                      <span className="text-[10px] text-stone-400">Vendedor: {buyingListing.sellerName}</span>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-stone-300 mb-1">
                      Quantidade desejada (Máx: {buyingListing.quantity})
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        type="number"
                        min={1}
                        max={buyingListing.quantity}
                        value={buyQuantity}
                        onChange={(e) => setBuyQuantity(Math.min(buyingListing.quantity, Math.max(1, Number(e.target.value))))}
                        className="w-full px-3 py-2 bg-stone-950 border border-stone-700 rounded-lg text-amber-300 font-mono text-sm"
                      />
                      <button
                        onClick={() => setBuyQuantity(buyingListing.quantity)}
                        className="px-2.5 py-2 bg-stone-800 text-xs font-bold text-amber-400 rounded-lg"
                      >
                        Max
                      </button>
                    </div>
                  </div>

                  <div className="p-3 rounded-xl bg-stone-950 border border-stone-800 space-y-1 text-xs">
                    <div className="flex justify-between text-stone-400">
                      <span>Preço por unidade:</span>
                      <span className="font-mono text-stone-200">{buyingListing.pricePerUnit} GP</span>
                    </div>
                    <div className="flex justify-between font-bold pt-1 border-t border-stone-800 text-amber-300">
                      <span>Custo Total:</span>
                      <span className="font-mono text-yellow-400 text-sm">{formatGold(totalCost)} GP</span>
                    </div>
                  </div>

                  {!hasEnoughGold && (
                    <div className="p-2 rounded-lg bg-rose-950/60 border border-rose-800 text-rose-300 text-xs text-center font-medium">
                      Ouro insuficiente! Você precisa de mais {totalCost - user.gold} GP.
                    </div>
                  )}

                  <div className="flex gap-2 pt-2">
                    <button
                      onClick={() => setBuyingListing(null)}
                      className="flex-1 py-2 rounded-xl bg-stone-800 text-stone-300 text-xs font-bold cursor-pointer"
                    >
                      Cancelar
                    </button>
                    <button
                      disabled={!hasEnoughGold}
                      onClick={handleConfirmBuy}
                      className={`flex-1 py-2 rounded-xl text-xs font-extrabold cursor-pointer ${
                        hasEnoughGold
                          ? 'bg-amber-500 hover:bg-amber-400 text-stone-950'
                          : 'bg-stone-800 text-stone-500 cursor-not-allowed'
                      }`}
                    >
                      Finalizar Compra
                    </button>
                  </div>
                </div>
              );
            })()}
          </div>
        </div>
      )}
    </div>
  );
};
