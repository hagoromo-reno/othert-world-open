import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Swords, Shield, Coins, MessageSquare, X, Sparkles, User, MapPin } from 'lucide-react';
import { useGame } from '../../context/GameContext';
import { getDistanceMeters } from '../../utils/gameMath';

export const PlayerInteractionModal: React.FC = () => {
  const {
    user,
    selectedPlayer,
    selectPlayer,
    duelSession,
    startDuelChallenge,
    inviteToParty,
    startTrade,
    sendPlayerEmote,
    showToast,
  } = useGame();

  const [activeTab, setActiveTab] = useState<'actions' | 'emotes'>('actions');

  if (!selectedPlayer || !user) return null;

  const distance = Math.round(
    getDistanceMeters(user.location.lat, user.location.lng, selectedPlayer.lat, selectedPlayer.lng)
  );

  const handleDuelClick = () => {
    startDuelChallenge(selectedPlayer.playerId);
  };

  const handlePartyClick = () => {
    inviteToParty(selectedPlayer.playerId);
  };

  const handleTradeClick = () => {
    startTrade(selectedPlayer.playerId);
  };

  const handleEmoteClick = (emote: string) => {
    sendPlayerEmote(emote);
    showToast(`Você fez o gesto [${emote}] direcionado a ${selectedPlayer.username}!`);
  };

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs select-none">
        <motion.div
          initial={{ opacity: 0, scale: 0.92, y: 12 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.92, y: 12 }}
          className="w-full max-w-sm bg-stone-950/95 border border-amber-500/60 rounded-3xl shadow-2xl overflow-hidden text-stone-100 flex flex-col"
        >
          {/* Header Banner */}
          <div className="relative px-5 pt-6 pb-4 bg-gradient-to-b from-amber-950/50 to-transparent border-b border-stone-800/80">
            <button
              onClick={() => selectPlayer(null)}
              className="absolute top-4 right-4 p-1.5 rounded-full bg-stone-900/80 hover:bg-stone-800 text-stone-400 hover:text-stone-200 transition cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="flex items-center gap-3.5">
              <div className="relative">
                <img
                  src={selectedPlayer.avatarUrl || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=100&auto=format&fit=crop&q=80'}
                  alt={selectedPlayer.username}
                  className="w-14 h-14 rounded-2xl bg-stone-800 border-2 border-amber-400/80 object-cover shadow-lg"
                />
                <span className="absolute -bottom-1.5 -right-1.5 px-1.5 py-0.5 rounded-md bg-amber-500 text-stone-950 text-[10px] font-black font-mono shadow">
                  Nv.{selectedPlayer.combatLevel}
                </span>
              </div>

              <div className="flex-1 min-w-0">
                <div className="text-xs text-amber-400 font-bold uppercase tracking-wider">Jogador Próximo</div>
                <h2 className="text-lg font-black font-medieval text-stone-100 truncate">
                  {selectedPlayer.username}
                </h2>
                <div className="flex items-center gap-2 mt-0.5 text-xs text-stone-400">
                  <span className="flex items-center gap-1 text-emerald-400">
                    <MapPin className="w-3 h-3" />
                    {distance < 5 ? 'Ao seu lado' : `${distance}m de distância`}
                  </span>
                </div>
              </div>
            </div>

            {/* Tab selector */}
            <div className="flex gap-2 mt-4">
              <button
                onClick={() => setActiveTab('actions')}
                className={`flex-1 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                  activeTab === 'actions'
                    ? 'bg-amber-500 text-stone-950 shadow'
                    : 'bg-stone-900 text-stone-400 hover:text-stone-200'
                }`}
              >
                Interações MMORPG
              </button>
              <button
                onClick={() => setActiveTab('emotes')}
                className={`flex-1 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                  activeTab === 'emotes'
                    ? 'bg-amber-500 text-stone-950 shadow'
                    : 'bg-stone-900 text-stone-400 hover:text-stone-200'
                }`}
              >
                Gestos & Emotes
              </button>
            </div>
          </div>

          {/* Tab Content */}
          <div className="p-4 space-y-2.5">
            {activeTab === 'actions' ? (
              <>
                {/* PvP Duel Button */}
                <button
                  onClick={handleDuelClick}
                  disabled={duelSession?.status === 'active'}
                  className="w-full p-3 rounded-2xl bg-gradient-to-r from-red-950/80 to-stone-900 border border-red-500/50 hover:border-red-400 hover:from-red-900/80 transition flex items-center justify-between text-left group cursor-pointer disabled:opacity-50"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-red-600/20 border border-red-500/40 flex items-center justify-center text-red-400 group-hover:scale-110 transition">
                      <Swords className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="text-sm font-bold text-stone-100 flex items-center gap-1.5">
                        <span>Desafiar para Duelo PvP</span>
                        <span className="text-[10px] px-1.5 py-0.2 rounded bg-red-600/30 text-red-300 font-mono">1v1</span>
                      </div>
                      <div className="text-[11px] text-stone-400">Combate honrado em tempo real com barra de HP</div>
                    </div>
                  </div>
                </button>

                {/* Party / Tribe Invite */}
                <button
                  onClick={handlePartyClick}
                  className="w-full p-3 rounded-2xl bg-gradient-to-r from-emerald-950/70 to-stone-900 border border-emerald-500/40 hover:border-emerald-400 hover:from-emerald-900/70 transition flex items-center justify-between text-left group cursor-pointer"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-emerald-600/20 border border-emerald-500/40 flex items-center justify-center text-emerald-400 group-hover:scale-110 transition">
                      <Shield className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="text-sm font-bold text-stone-100">Convidar para Grupo / Tribo</div>
                      <div className="text-[11px] text-stone-400">Compartilhe radar, exploração e proteção mútua</div>
                    </div>
                  </div>
                </button>

                {/* Trade Button */}
                <button
                  onClick={handleTradeClick}
                  className="w-full p-3 rounded-2xl bg-gradient-to-r from-amber-950/70 to-stone-900 border border-amber-500/40 hover:border-amber-400 hover:from-amber-900/70 transition flex items-center justify-between text-left group cursor-pointer"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-amber-600/20 border border-amber-500/40 flex items-center justify-center text-amber-400 group-hover:scale-110 transition">
                      <Coins className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="text-sm font-bold text-stone-100">Negociar / Trocar Itens</div>
                      <div className="text-[11px] text-stone-400">Troca segura de recursos, equipamentos e ouro</div>
                    </div>
                  </div>
                </button>
              </>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                {[
                  { id: 'wave', label: '👋 Acenar', desc: 'Saudação amigável' },
                  { id: 'cheer', label: '🎉 Comemorar', desc: 'Gesto de vitória' },
                  { id: 'dance', label: '💃 Dançar', desc: 'Dança comemorativa' },
                  { id: 'taunt', label: '⚔️ Provocar', desc: 'Desafio para batalha' },
                  { id: 'bow', label: '🙇 Reverência', desc: 'Respeito cavalheiresco' },
                ].map((emote) => (
                  <button
                    key={emote.id}
                    onClick={() => handleEmoteClick(emote.id)}
                    className="p-2.5 rounded-xl bg-stone-900 border border-stone-800 hover:border-amber-500/50 hover:bg-stone-850 text-left transition cursor-pointer group"
                  >
                    <div className="text-xs font-bold text-stone-100 group-hover:text-amber-300 transition">
                      {emote.label}
                    </div>
                    <div className="text-[10px] text-stone-400 mt-0.5">{emote.desc}</div>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Footer */}
          <div className="p-3 bg-stone-900/80 border-t border-stone-800/80 text-center">
            <button
              onClick={() => selectPlayer(null)}
              className="text-xs text-stone-400 hover:text-stone-200 transition font-medium cursor-pointer"
            >
              Fechar Painel
            </button>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
