import React, { useState } from 'react';
import {
  MessageSquare,
  Users,
  MapPin,
  Flame,
  ShieldAlert,
  Swords,
  Send,
  PlusCircle,
  Clock,
  Sparkles,
  Trophy,
} from 'lucide-react';
import { useGame } from '../context/GameContext';

export const CommunityPanel: React.FC = () => {
  const {
    user,
    dungeons,
    communityDiscoveries,
    boardMessages,
    activeRaids,
    shareDiscovery,
    postBoardMessage,
    startRaid,
    joinRaid,
    showToast,
  } = useGame();

  const [activeSubTab, setActiveSubTab] = useState<'board' | 'raids' | 'discoveries'>('board');
  const [newMsgText, setNewMsgText] = useState('');
  const [selectedDungeonId, setSelectedDungeonId] = useState('');
  const [newDiscName, setNewDiscName] = useState('');
  const [newDiscType, setNewDiscType] = useState('mining');

  if (!user) return null;

  const handlePostMessage = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMsgText.trim()) return;
    postBoardMessage(newMsgText.trim());
    setNewMsgText('');
  };

  const handleCreateRaid = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedDungeonId) {
      showToast('Selecione uma Masmorra para iniciar a Raid!');
      return;
    }
    const targetDung = dungeons.find((d) => d.id === selectedDungeonId);
    if (!targetDung) return;

    startRaid(targetDung.id, targetDung.name, targetDung.lat, targetDung.lng);
    setSelectedDungeonId('');
  };

  const handlePostDiscovery = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDiscName.trim()) {
      showToast('Insira um nome válido para o recurso!');
      return;
    }
    shareDiscovery(newDiscName.trim(), newDiscType);
    setNewDiscName('');
  };

  return (
    <div className="w-full max-w-4xl mx-auto h-[calc(100vh-8rem)] sm:h-[calc(100vh-10rem)] bg-stone-900/90 text-stone-100 flex flex-col rounded-3xl border border-amber-900/40 overflow-hidden shadow-2xl backdrop-blur-xl">
      {/* Immersive Guild Header */}
      <div className="bg-gradient-to-r from-amber-950/90 to-stone-950/95 p-4 sm:p-6 border-b border-amber-900/50 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <Users className="w-5 h-5 text-amber-400" />
            <h2 className="text-lg sm:text-xl font-extrabold text-amber-300 uppercase tracking-wide">
              Mural dos Clãs de Aethelgard
            </h2>
          </div>
          <p className="text-xs text-stone-400 max-w-xl">
            Sincronização cooperativa em tempo real com o servidor do reino. Compartilhe recursos raros encontrados, junte-se a grupos de ataque ativos e pinte avisos geográficos!
          </p>
        </div>
        <div className="bg-stone-900/90 border border-amber-500/30 px-3 py-1.5 rounded-2xl flex items-center gap-2">
          <div className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
          <span className="text-[10px] font-mono font-bold text-emerald-400 uppercase tracking-wider">
            Reino Conectado
          </span>
        </div>
      </div>

      {/* Sub-Tabs Selector */}
      <div className="flex border-b border-stone-800 bg-stone-950/40 p-1.5 gap-1">
        <button
          onClick={() => setActiveSubTab('board')}
          className={`flex-1 py-2 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5 ${
            activeSubTab === 'board'
              ? 'bg-amber-500 text-stone-950 shadow-md font-black'
              : 'text-stone-400 hover:text-stone-200 hover:bg-stone-850'
          }`}
        >
          <MessageSquare className="w-4 h-4" />
          Mural de Avisos
        </button>

        <button
          onClick={() => setActiveSubTab('raids')}
          className={`flex-1 py-2 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5 ${
            activeSubTab === 'raids'
              ? 'bg-amber-500 text-stone-950 shadow-md font-black'
              : 'text-stone-400 hover:text-stone-200 hover:bg-stone-850'
          }`}
        >
          <Swords className="w-4 h-4" />
          Ataques Cooperativos
          {activeRaids.length > 0 && (
            <span className="bg-rose-600 text-white text-[9px] font-black px-1.5 py-0.2 rounded-full animate-bounce">
              {activeRaids.length}
            </span>
          )}
        </button>

        <button
          onClick={() => setActiveSubTab('discoveries')}
          className={`flex-1 py-2 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5 ${
            activeSubTab === 'discoveries'
              ? 'bg-amber-500 text-stone-950 shadow-md font-black'
              : 'text-stone-400 hover:text-stone-200 hover:bg-stone-850'
          }`}
        >
          <MapPin className="w-4 h-4" />
          Descobertas Ativas
        </button>
      </div>

      {/* Main Inner Content Scrollable Container */}
      <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6 pb-24">
        {/* SUBTAB 1: MURAL DE AVISOS */}
        {activeSubTab === 'board' && (
          <div className="space-y-6">
            {/* Quick Post Note Form */}
            <form onSubmit={handlePostMessage} className="bg-stone-950/60 p-4 rounded-2xl border border-stone-800 space-y-3">
              <h3 className="text-xs font-bold text-amber-400 uppercase tracking-wider flex items-center gap-1.5">
                <PlusCircle className="w-4 h-4" />
                Fixar nova dica no Mural do Reino
              </h3>
              <div className="flex gap-2">
                <input
                  type="text"
                  placeholder="Escreva dicas ou avisos para outros exploradores (ex: Alerta de Elite à Leste!)"
                  value={newMsgText}
                  onChange={(e) => setNewMsgText(e.target.value)}
                  className="flex-1 bg-stone-900 border border-stone-800 rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-amber-500/80"
                  maxLength={140}
                />
                <button
                  type="submit"
                  className="bg-amber-600 hover:bg-amber-500 text-stone-950 px-4 py-2 rounded-xl font-bold text-xs flex items-center gap-1.5 transition active:scale-95"
                >
                  <Send className="w-3.5 h-3.5" />
                  Fixar
                </button>
              </div>
            </form>

            {/* List of Messages */}
            <div className="space-y-3">
              <h3 className="text-xs font-extrabold text-stone-400 uppercase tracking-widest">
                Notas Ativas no Quadrante Local
              </h3>
              {boardMessages.length === 0 ? (
                <div className="text-center py-10 bg-stone-950/20 rounded-2xl border border-stone-800/40 text-stone-500 text-xs">
                  Nenhuma nota local encontrada. Seja o primeiro a fixar uma nota!
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {boardMessages.map((msg) => (
                    <div
                      key={msg.id}
                      className="bg-stone-900/60 p-4 rounded-2xl border border-stone-800/80 flex flex-col justify-between hover:border-amber-900/50 transition shadow"
                    >
                      <div className="space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-extrabold text-amber-400 flex items-center gap-1">
                            ⚔️ {msg.name}
                          </span>
                          <span className="text-[9px] text-stone-500 flex items-center gap-1 font-mono">
                            <Clock className="w-3 h-3" />
                            {new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          </span>
                        </div>
                        <p className="text-xs text-stone-200 italic">
                          &ldquo;{msg.message}&rdquo;
                        </p>
                      </div>
                      <div className="mt-3 pt-2.5 border-t border-stone-800 flex items-center justify-between text-[10px] text-stone-400 font-mono">
                        <span className="flex items-center gap-1">
                          <MapPin className="w-3.5 h-3.5 text-stone-500" />
                          Lat: {msg.lat.toFixed(4)}, Lng: {msg.lng.toFixed(4)}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* SUBTAB 2: COOPERATIVE DUNGEON RAIDS */}
        {activeSubTab === 'raids' && (
          <div className="space-y-6">
            {/* Create Raid Form */}
            <form onSubmit={handleCreateRaid} className="bg-stone-950/60 p-4 rounded-2xl border border-stone-800 space-y-4">
              <div>
                <h3 className="text-xs font-bold text-amber-400 uppercase tracking-wider flex items-center gap-1.5 mb-1">
                  <PlusCircle className="w-4 h-4" />
                  Iniciar Convocação de Raid Cooperativa
                </h3>
                <p className="text-[11px] text-stone-400">
                  Tem dificuldade em derrotar uma masmorra? Inicie um chamado de Rally! Cada jogador participante concede um **bônus passivo de +10% de força de combate cooperativa** a todos no grupo!
                </p>
              </div>

              <div className="flex flex-col sm:flex-row gap-2">
                <select
                  value={selectedDungeonId}
                  onChange={(e) => setSelectedDungeonId(e.target.value)}
                  className="flex-1 bg-stone-900 border border-stone-800 rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-amber-500/80"
                >
                  <option value="">-- Selecione uma Masmorra Próxima --</option>
                  {dungeons.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name} (Recom. Lv.{d.minLevel})
                    </option>
                  ))}
                </select>
                <button
                  type="submit"
                  className="bg-rose-600 hover:bg-rose-500 text-white px-5 py-2 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 transition active:scale-95"
                >
                  <Flame className="w-3.5 h-3.5 animate-pulse" />
                  Iniciar Rally!
                </button>
              </div>
            </form>

            {/* Active Raid list */}
            <div className="space-y-3">
              <h3 className="text-xs font-extrabold text-stone-400 uppercase tracking-widest flex items-center gap-1.5">
                <Swords className="w-4 h-4 text-rose-500" />
                Rallies da Guilda Ativos no Reino
              </h3>
              {activeRaids.length === 0 ? (
                <div className="text-center py-10 bg-stone-950/20 rounded-2xl border border-stone-800/40 text-stone-500 text-xs">
                  Nenhuma convocação de raid ativa no momento. Inicie uma convocação de masmorra se precisar de reforços!
                </div>
              ) : (
                <div className="space-y-3">
                  {activeRaids.map((raid) => {
                    const powerBonus = (raid.participantsCount || 1) * 10;
                    return (
                      <div
                        key={raid.id}
                        className="bg-stone-950 p-4 rounded-2xl border border-rose-900/30 flex flex-col md:flex-row justify-between items-start md:items-center gap-4 hover:border-rose-500/40 transition"
                      >
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <span className="bg-rose-500 text-stone-950 text-[9px] font-extrabold px-2 py-0.5 rounded-full uppercase">
                              Active Raid
                            </span>
                            <span className="text-xs font-black text-amber-300">
                              {raid.dungeonName}
                            </span>
                          </div>
                          <p className="text-xs text-stone-400">
                            Convocado por <strong className="text-stone-200">{raid.creator}</strong>. Junte-se para acumular poder cooperativo!
                          </p>
                          <div className="flex gap-3 text-[10px] text-stone-400 font-mono pt-1">
                            <span>Participantes: <strong className="text-rose-400 font-bold">{raid.participantsCount}</strong></span>
                            <span className="text-emerald-400 font-bold">Bônus Combate: +{powerBonus}%</span>
                          </div>
                        </div>

                        <button
                          onClick={() => joinRaid(raid.id)}
                          className="w-full md:w-auto bg-stone-900 hover:bg-rose-900/20 border border-rose-500 text-rose-400 hover:text-rose-300 px-4 py-2 rounded-xl text-xs font-extrabold transition flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <Users className="w-3.5 h-3.5" />
                          Unir-se ao Ataque
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {/* SUBTAB 3: GEOGRAPHIC DISCOVERIES */}
        {activeSubTab === 'discoveries' && (
          <div className="space-y-6">
            {/* Share Discovery Form */}
            <form onSubmit={handlePostDiscovery} className="bg-stone-950/60 p-4 rounded-2xl border border-stone-800 space-y-4">
              <div>
                <h3 className="text-xs font-bold text-amber-400 uppercase tracking-wider flex items-center gap-1.5 mb-1">
                  <PlusCircle className="w-4 h-4" />
                  Sinalizar Recurso / Objeto Encontrado
                </h3>
                <p className="text-[11px] text-stone-400">
                  Encontrou um veio rico de Mithril, uma área densa de árvores raras ou um mercador interessante? Compartilhe a posição exata com o reino para registrar no mapa coletivo!
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <input
                  type="text"
                  placeholder="Nome do Recurso (ex: Veio Raro de Mithril)"
                  value={newDiscName}
                  onChange={(e) => setNewDiscName(e.target.value)}
                  className="bg-stone-900 border border-stone-800 rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-amber-500/80 sm:col-span-2"
                />
                <select
                  value={newDiscType}
                  onChange={(e) => setNewDiscType(e.target.value)}
                  className="bg-stone-900 border border-stone-800 rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-amber-500/80"
                >
                  <option value="mining">Mineração ⛏️</option>
                  <option value="woodcutting">Silvicultura 🪓</option>
                  <option value="foraging">Coleta 🌿</option>
                  <option value="hunting">Caça 👣</option>
                  <option value="merchant">Comerciante 💰</option>
                </select>
              </div>
              <button
                type="submit"
                className="bg-amber-600 hover:bg-amber-500 text-stone-950 px-4 py-2 rounded-xl font-bold text-xs flex items-center gap-1.5 transition active:scale-95 ml-auto"
              >
                <MapPin className="w-3.5 h-3.5" />
                Registrar no Servidor do Reino
              </button>
            </form>

            {/* Discovery List */}
            <div className="space-y-3">
              <h3 className="text-xs font-extrabold text-stone-400 uppercase tracking-widest">
                Descobertas Ativas Recentes no Reino
              </h3>
              {communityDiscoveries.length === 0 ? (
                <div className="text-center py-10 bg-stone-950/20 rounded-2xl border border-stone-800/40 text-stone-500 text-xs">
                  Nenhuma descoberta cadastrada neste quadrante. Explore e relate uma nova área!
                </div>
              ) : (
                <div className="space-y-2">
                  {communityDiscoveries.map((disc) => (
                    <div
                      key={disc.id}
                      className="bg-stone-900/40 p-3.5 rounded-2xl border border-stone-800/80 flex justify-between items-center hover:border-amber-500/35 transition"
                    >
                      <div className="flex items-center gap-3">
                        <div className="w-9 h-9 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-amber-400 shrink-0">
                          {disc.type === 'mining' ? '⛏️' : disc.type === 'woodcutting' ? '🪓' : disc.type === 'foraging' ? '🌿' : disc.type === 'hunting' ? '👣' : '💰'}
                        </div>
                        <div>
                          <h4 className="text-xs font-extrabold text-stone-100 leading-tight">
                            {disc.name}
                          </h4>
                          <span className="text-[9.5px] text-stone-400 flex items-center gap-1">
                            Relatado por <strong className="text-amber-400/80">{disc.reporter}</strong>
                          </span>
                        </div>
                      </div>

                      <div className="text-right">
                        <span className="text-[10px] text-stone-400 font-mono bg-stone-950 px-2 py-1 rounded-lg border border-stone-850">
                          Lat: {disc.lat.toFixed(5)} / Lng: {disc.lng.toFixed(5)}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
