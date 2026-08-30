import React, { useState } from 'react';
import { MessageSquare, ChevronUp, ChevronDown, Trash2, Globe, Shield, Sparkles, Send } from 'lucide-react';
import { useGame } from '../../context/GameContext';

export const OSRSGameChatBox: React.FC = () => {
  const { chatLogs, addChatMessage, user } = useGame();
  const [isOpen, setIsOpen] = useState(true);
  const [filter, setFilter] = useState<'all' | 'game' | 'combat' | 'taming'>('all');
  const [inputMsg, setInputMsg] = useState('');

  const filteredLogs = chatLogs.filter((log) => {
    if (filter === 'all') return true;
    return log.category === filter;
  });

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    if (inputMsg.trim()) {
      addChatMessage({
        sender: user?.displayName || 'Você',
        text: inputMsg.trim(),
        category: 'player',
      });
      setInputMsg('');
    }
  };

  const getCategoryColor = (category: string) => {
    switch (category) {
      case 'level_up':
        return 'text-amber-400 font-bold';
      case 'combat':
        return 'text-red-400';
      case 'taming':
        return 'text-emerald-400 font-bold';
      case 'loot':
        return 'text-cyan-400';
      case 'companion':
        return 'text-purple-300';
      case 'player':
        return 'text-yellow-200';
      default:
        return 'text-stone-300';
    }
  };

  return (
    <div className="fixed bottom-2 left-2 z-30 max-w-sm sm:max-w-md w-[92vw] sm:w-[420px] select-none pointer-events-auto font-sans">
      <div className="bg-stone-950/92 border border-stone-800 rounded-2xl shadow-2xl backdrop-blur-md overflow-hidden flex flex-col">
        {/* Chat Header / Filter Bar */}
        <div className="px-3 py-1.5 bg-stone-900/90 border-b border-stone-800/80 flex items-center justify-between gap-1 text-[11px]">
          <div className="flex items-center gap-1">
            <button
              onClick={() => setIsOpen(!isOpen)}
              className="p-1 text-stone-400 hover:text-amber-400 transition cursor-pointer"
              title={isOpen ? 'Minimizar Chat' : 'Expandir Chat'}
            >
              {isOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
            </button>
            <span className="font-medieval font-bold text-amber-400 flex items-center gap-1">
              <MessageSquare className="w-3 h-3 text-amber-400" /> Registro OSRS
            </span>
          </div>

          <div className="flex items-center gap-1">
            {(['all', 'game', 'combat', 'taming'] as const).map((tab) => (
              <button
                key={tab}
                onClick={() => setFilter(tab)}
                className={`px-2 py-0.5 rounded-full text-[10px] font-bold capitalize transition cursor-pointer ${
                  filter === tab
                    ? 'bg-amber-500 text-stone-950 shadow-sm'
                    : 'text-stone-400 hover:text-stone-200 hover:bg-stone-800'
                }`}
              >
                {tab === 'all' ? 'Todos' : tab === 'game' ? 'Geral' : tab === 'combat' ? 'Combate' : 'Taming'}
              </button>
            ))}
          </div>
        </div>

        {/* Chat Logs Window */}
        {isOpen && (
          <>
            <div className="p-2.5 h-36 sm:h-44 overflow-y-auto space-y-1 text-xs font-mono scrollbar-thin scrollbar-thumb-stone-800 scrollbar-track-transparent">
              {filteredLogs.length === 0 ? (
                <div className="text-stone-600 italic text-[11px] py-4 text-center">
                  Nenhum evento registrado ainda neste canal...
                </div>
              ) : (
                filteredLogs.slice(-40).map((log) => (
                  <div key={log.id} className="leading-tight break-words animate-in fade-in">
                    <span className="text-[10px] text-stone-500 mr-1.5 font-sans">
                      {new Date(log.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                    </span>
                    {log.sender && (
                      <span className="font-bold text-amber-300 mr-1 font-sans">
                        [{log.sender}]:
                      </span>
                    )}
                    <span className={getCategoryColor(log.category)}>{log.text}</span>
                  </div>
                ))
              )}
            </div>

            {/* Quick Player Chat Input */}
            <form onSubmit={handleSend} className="p-1.5 bg-stone-900/60 border-t border-stone-800/80 flex gap-1.5">
              <input
                type="text"
                placeholder="Digitar mensagem no chat local..."
                value={inputMsg}
                onChange={(e) => setInputMsg(e.target.value)}
                className="flex-1 bg-stone-950/80 border border-stone-800 rounded-lg px-2 py-1 text-xs text-stone-200 focus:outline-none focus:border-amber-500/80 font-sans"
              />
              <button
                type="submit"
                disabled={!inputMsg.trim()}
                className="px-2.5 py-1 bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-stone-950 font-bold rounded-lg text-xs transition flex items-center justify-center cursor-pointer"
              >
                <Send className="w-3 h-3" />
              </button>
            </form>
          </>
        )}
      </div>
    </div>
  );
};
