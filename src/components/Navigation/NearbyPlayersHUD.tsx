import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Users, ChevronDown, ChevronUp, MapPin, Shield } from 'lucide-react';
import { useGame } from '../../context/GameContext';
import { getDistanceMeters } from '../../utils/gameMath';

export const NearbyPlayersHUD: React.FC = () => {
  const { user, nearbyPlayers, selectPlayer } = useGame();
  const [isExpanded, setIsExpanded] = useState(false);

  if (!user) return null;

  const currentLat = user.location.lat;
  const currentLng = user.location.lng;

  const count = nearbyPlayers.length;

  return (
    <div className="fixed top-16 left-4 z-30 select-none">
      {/* Pill Header */}
      <motion.button
        onClick={() => setIsExpanded(!isExpanded)}
        className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-stone-900/90 border border-amber-500/40 text-stone-200 shadow-lg backdrop-blur-md hover:bg-stone-850 hover:border-amber-400 transition cursor-pointer text-xs font-semibold"
        whileTap={{ scale: 0.97 }}
      >
        <span className="relative flex h-2.5 w-2.5">
          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
          <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500"></span>
        </span>
        <Users className="w-3.5 h-3.5 text-amber-400" />
        <span className="font-bold text-amber-300">{count}</span>
        <span className="text-[11px] text-stone-300">
          {count === 1 ? 'Jogador próximo' : 'Jogadores próximos'}
        </span>
        {isExpanded ? (
          <ChevronUp className="w-3.5 h-3.5 text-stone-400 ml-0.5" />
        ) : (
          <ChevronDown className="w-3.5 h-3.5 text-stone-400 ml-0.5" />
        )}
      </motion.button>

      {/* Expanded List Panel */}
      <AnimatePresence>
        {isExpanded && (
          <motion.div
            initial={{ opacity: 0, y: -8, scale: 0.95 }}
            animate={{ opacity: 1, y: 4, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.95 }}
            className="w-68 mt-1 bg-stone-900/95 border border-amber-600/50 rounded-2xl shadow-2xl p-2.5 backdrop-blur-md text-stone-100 max-h-64 overflow-y-auto space-y-1.5"
          >
            <div className="text-[10px] font-bold uppercase tracking-wider text-amber-400 px-1 border-b border-stone-800 pb-1 flex justify-between">
              <span>Jogadores na Região</span>
              <span className="text-stone-400">Clique para Interagir</span>
            </div>

            {count === 0 ? (
              <div className="text-center py-3 text-stone-400 text-xs">
                Nenhum jogador nas redondezas agora.
              </div>
            ) : (
              nearbyPlayers.map((player) => {
                const dist = Math.round(
                  getDistanceMeters(currentLat, currentLng, player.lat, player.lng)
                );
                return (
                  <button
                    key={player.playerId}
                    onClick={() => {
                      selectPlayer(player);
                      setIsExpanded(false);
                    }}
                    className="w-full flex items-center gap-2.5 p-2 rounded-xl bg-stone-950/70 border border-stone-800/80 hover:border-amber-500/60 hover:bg-stone-850/80 transition text-left cursor-pointer group"
                  >
                    <img
                      src={player.avatarUrl}
                      alt={player.username}
                      className="w-8 h-8 rounded-full bg-stone-800 border border-amber-400/50 object-cover shrink-0 group-hover:scale-105 transition"
                    />
                    <div className="flex-1 min-w-0">
                      <div className="text-xs font-bold text-stone-100 truncate flex items-center justify-between">
                        <span className="group-hover:text-amber-300 transition truncate">{player.username}</span>
                        <span className="text-[9px] px-1 py-0.2 rounded bg-amber-500/20 border border-amber-500/40 text-amber-300 font-mono ml-1 shrink-0">
                          Nv.{player.combatLevel}
                        </span>
                      </div>
                      <div className="text-[10px] text-stone-400 flex items-center justify-between mt-0.5">
                        <span className="flex items-center gap-1">
                          <MapPin className="w-2.5 h-2.5 text-emerald-400" />
                          <span>{dist < 10 ? 'Ao seu lado' : `${dist}m de você`}</span>
                        </span>
                        <span className="text-[9px] text-amber-400/80 group-hover:text-amber-300 font-semibold">
                          Interagir ⚔️
                        </span>
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
