import React, { useState } from 'react';
import { motion } from 'motion/react';
import { Shield, Sparkles, MapPin, Award, Compass, Swords, Trees, Axe, ChevronRight } from 'lucide-react';
import { useGame } from '../../context/GameContext';

export const GoogleLoginScreen: React.FC = () => {
  const { loginWithGoogle } = useGame();
  const [characterName, setCharacterName] = useState('Valdorion');
  const [selectedClass, setSelectedClass] = useState<'berserker' | 'ranger' | 'alchemist'>('ranger');

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    loginWithGoogle(`${characterName.toLowerCase().replace(/\s+/g, '')}@gmail.com`, characterName);
  };

  const handleGoogleOneTap = () => {
    loginWithGoogle('kiryuu.reno@gmail.com', 'Reno Kiryuu');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/95 backdrop-blur-md p-4 overflow-y-auto">
      {/* Background fantasy ambient glow */}
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-amber-900/25 via-stone-950 to-stone-950 pointer-events-none" />

      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.4 }}
        className="relative w-full max-w-lg bg-stone-900/90 border-2 border-amber-700/60 rounded-2xl shadow-2xl overflow-hidden text-stone-100"
      >
        {/* Banner Header */}
        <div className="relative p-6 text-center border-b border-amber-900/50 bg-gradient-to-b from-amber-950/70 to-stone-900">
          <div className="inline-flex items-center gap-2 px-3 py-1 mb-3 rounded-full bg-amber-500/10 border border-amber-500/30 text-amber-400 text-xs font-semibold tracking-wider uppercase">
            <Compass className="w-3.5 h-3.5 animate-spin" style={{ animationDuration: '8s' }} />
            MMORPG de Localização GPS & Biomas
          </div>
          
          <h1 className="text-3xl sm:text-4xl font-extrabold font-medieval text-amber-400 tracking-wide gold-glow">
            AETHELGARD
          </h1>
          <p className="text-sm text-stone-300 mt-1 max-w-sm mx-auto">
            Explore biomas primitivos no mundo real, treine 10 habilidades estilo OSRS, enfrente dungeons e negocie no mercado global.
          </p>
        </div>

        {/* Feature Badges */}
        <div className="grid grid-cols-3 gap-2 px-6 pt-4 text-center">
          <div className="p-2.5 rounded-lg bg-stone-950/60 border border-stone-800 flex flex-col items-center">
            <MapPin className="w-5 h-5 text-emerald-400 mb-1" />
            <span className="text-xs font-bold text-stone-200">GPS Real</span>
            <span className="text-[10px] text-stone-400">Nós no mapa</span>
          </div>
          <div className="p-2.5 rounded-lg bg-stone-950/60 border border-stone-800 flex flex-col items-center">
            <Axe className="w-5 h-5 text-amber-400 mb-1" />
            <span className="text-xs font-bold text-stone-200">10 Skills</span>
            <span className="text-[10px] text-stone-400">Nível 1 a 99</span>
          </div>
          <div className="p-2.5 rounded-lg bg-stone-950/60 border border-stone-800 flex flex-col items-center">
            <Swords className="w-5 h-5 text-rose-400 mb-1" />
            <span className="text-xs font-bold text-stone-200">Dungeons</span>
            <span className="text-[10px] text-stone-400">Bosses & Loot</span>
          </div>
        </div>

        {/* Login Form */}
        <form onSubmit={handleLogin} className="p-6 space-y-4">
          <div>
            <label className="block text-xs font-bold text-amber-300 uppercase tracking-wider mb-1.5">
              Nome do Personagem
            </label>
            <input
              type="text"
              required
              value={characterName}
              onChange={(e) => setCharacterName(e.target.value)}
              placeholder="Digite o nome do herói..."
              className="w-full px-4 py-2.5 bg-stone-950 border border-stone-700 rounded-lg text-stone-100 placeholder-stone-500 focus:outline-none focus:border-amber-500 focus:ring-1 focus:ring-amber-500 text-sm font-medium transition"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-amber-300 uppercase tracking-wider mb-1.5">
              Especialização Inicial
            </label>
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => setSelectedClass('ranger')}
                className={`p-2 rounded-lg border text-left transition flex flex-col ${
                  selectedClass === 'ranger'
                    ? 'bg-amber-950/60 border-amber-500 text-amber-200'
                    : 'bg-stone-950/50 border-stone-800 text-stone-400 hover:border-stone-700'
                }`}
              >
                <Trees className="w-4 h-4 text-emerald-400 mb-1" />
                <span className="text-xs font-bold">Explorador</span>
                <span className="text-[10px] text-stone-400">Coleta & Pesca</span>
              </button>

              <button
                type="button"
                onClick={() => setSelectedClass('berserker')}
                className={`p-2 rounded-lg border text-left transition flex flex-col ${
                  selectedClass === 'berserker'
                    ? 'bg-amber-950/60 border-amber-500 text-amber-200'
                    : 'bg-stone-950/50 border-stone-800 text-stone-400 hover:border-stone-700'
                }`}
              >
                <Shield className="w-4 h-4 text-rose-400 mb-1" />
                <span className="text-xs font-bold">Guerreiro</span>
                <span className="text-[10px] text-stone-400">Forja & Combate</span>
              </button>

              <button
                type="button"
                onClick={() => setSelectedClass('alchemist')}
                className={`p-2 rounded-lg border text-left transition flex flex-col ${
                  selectedClass === 'alchemist'
                    ? 'bg-amber-950/60 border-amber-500 text-amber-200'
                    : 'bg-stone-950/50 border-stone-800 text-stone-400 hover:border-stone-700'
                }`}
              >
                <Sparkles className="w-4 h-4 text-cyan-400 mb-1" />
                <span className="text-xs font-bold">Místico</span>
                <span className="text-[10px] text-stone-400">Alquimia & Ervas</span>
              </button>
            </div>
          </div>

          {/* Google Sign In Direct Button */}
          <button
            type="button"
            onClick={handleGoogleOneTap}
            className="w-full flex items-center justify-center gap-3 py-3 px-4 rounded-xl bg-white hover:bg-stone-100 text-stone-900 font-bold text-sm shadow-md transition transform active:scale-[0.98] border border-stone-200 cursor-pointer"
          >
            <svg className="w-5 h-5" viewBox="0 0 24 24">
              <path
                fill="#4285F4"
                d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.66-5.17 3.66-9.17z"
              />
              <path
                fill="#34A853"
                d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.1-6.72-4.93H1.25v3.15C3.26 21.36 7.35 24 12 24z"
              />
              <path
                fill="#FBBC05"
                d="M5.28 14.27c-.25-.72-.38-1.49-.38-2.27s.13-1.55.38-2.27V6.58H1.25C.45 8.18 0 9.99 0 12s.45 3.82 1.25 5.42l4.03-3.15z"
              />
              <path
                fill="#EA4335"
                d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.35 0 3.26 2.64 1.25 6.58l4.03 3.15c.95-2.83 3.6-4.98 6.72-4.98z"
              />
            </svg>
            Entrar com Conta Google
          </button>

          <div className="relative flex items-center justify-center my-2">
            <div className="border-t border-stone-800 w-full" />
            <span className="bg-stone-900 px-3 text-[11px] font-semibold text-stone-500 uppercase tracking-wider">
              ou criar herói personalizado
            </span>
            <div className="border-t border-stone-800 w-full" />
          </div>

          <button
            type="submit"
            className="w-full flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-gradient-to-r from-amber-600 to-amber-700 hover:from-amber-500 hover:to-amber-600 text-amber-950 font-extrabold text-sm shadow-lg shadow-amber-900/30 transition transform active:scale-[0.98] cursor-pointer"
          >
            <Award className="w-4 h-4" />
            Iniciar Jornada em Aethelgard
            <ChevronRight className="w-4 h-4" />
          </button>
        </form>

        {/* Footer info */}
        <div className="px-6 py-3 bg-stone-950/80 border-t border-stone-800/80 text-center text-[11px] text-stone-400">
          🔒 Sincronização em nuvem e persistência automática de progresso ativada.
        </div>
      </motion.div>
    </div>
  );
};
