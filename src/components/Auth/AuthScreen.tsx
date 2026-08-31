import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Compass,
  MapPin,
  Axe,
  Swords,
  Eye,
  EyeOff,
  UserPlus,
  LogIn,
  AlertCircle,
  Shield,
  Trees,
  Check,
  Sparkles,
  Users,
} from 'lucide-react';
import { useGame } from '../../context/GameContext';
import { sound } from '../../utils/audioSynth';

export const AuthScreen: React.FC = () => {
  const { registerAccount, loginAccount } = useGame();

  const [mode, setMode] = useState<'login' | 'register'>('register');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [repeatPassword, setRepeatPassword] = useState('');
  const [selectedClass, setSelectedClass] = useState<'ranger' | 'berserker' | 'alchemist'>('ranger');

  const [showPassword, setShowPassword] = useState(false);
  const [showRepeatPassword, setShowRepeatPassword] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleModeSwitch = (newMode: 'login' | 'register') => {
    setMode(newMode);
    setErrorMessage(null);
    sound.playClick();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (mode === 'register') {
      if (!username.trim() || username.trim().length < 3) {
        setErrorMessage('O nome de usuário deve ter no mínimo 3 caracteres.');
        return;
      }
      if (!email.trim() || !email.includes('@') || !email.includes('.')) {
        setErrorMessage('Informe um endereço de e-mail válido.');
        return;
      }
      if (password.length < 6) {
        setErrorMessage('A senha deve conter no mínimo 6 caracteres.');
        return;
      }
      if (password !== repeatPassword) {
        setErrorMessage('As senhas não coincidem. Digite novamente.');
        return;
      }

      setIsSubmitting(true);
      try {
        const res = await registerAccount({
          username: username.trim(),
          email: email.trim().toLowerCase(),
          password,
          repeatPassword,
          selectedClass,
        });
        if (!res.success) {
          setErrorMessage(res.error || 'Erro ao registrar conta.');
        }
      } catch (err: any) {
        setErrorMessage(err.message || 'Falha de conexão com o servidor.');
      } finally {
        setIsSubmitting(false);
      }
    } else {
      if (!username.trim()) {
        setErrorMessage('Digite seu usuário ou email.');
        return;
      }
      if (!password) {
        setErrorMessage('Digite sua senha.');
        return;
      }

      setIsSubmitting(true);
      try {
        const res = await loginAccount(username.trim(), password);
        if (!res.success) {
          setErrorMessage(res.error || 'Credenciais inválidas.');
        }
      } catch (err: any) {
        setErrorMessage(err.message || 'Falha ao conectar com o servidor.');
      } finally {
        setIsSubmitting(false);
      }
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/95 backdrop-blur-md p-4 overflow-y-auto">
      {/* Background fantasy ambient glow */}
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-amber-900/25 via-stone-950 to-stone-950 pointer-events-none" />

      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.35 }}
        className="relative w-full max-w-lg bg-stone-900/95 border-2 border-amber-700/60 rounded-2xl shadow-2xl overflow-hidden text-stone-100 my-auto"
      >
        {/* Header Banner */}
        <div className="relative p-6 text-center border-b border-amber-900/50 bg-gradient-to-b from-amber-950/70 to-stone-900">
          <div className="inline-flex items-center gap-2 px-3 py-1 mb-2.5 rounded-full bg-amber-500/10 border border-amber-500/30 text-amber-400 text-xs font-semibold tracking-wider uppercase">
            <Compass className="w-3.5 h-3.5 animate-spin" style={{ animationDuration: '10s' }} />
            MMO de Localização GPS & Dinossauros Online
          </div>

          <h1 className="text-3xl sm:text-4xl font-extrabold font-medieval text-amber-400 tracking-wide gold-glow">
            AETHELGARD
          </h1>
          <p className="text-xs text-stone-300 mt-1 max-w-sm mx-auto">
            Mundo persistente em tempo real. Jogadores se encontram no mapa e caçam dinossauros nas mesmas coordenadas!
          </p>

          {/* Mode Switch Tabs */}
          <div className="grid grid-cols-2 gap-1.5 p-1 mt-4 bg-stone-950/80 border border-stone-800 rounded-xl max-w-xs mx-auto">
            <button
              type="button"
              onClick={() => handleModeSwitch('register')}
              className={`py-1.5 px-3 rounded-lg text-xs font-bold transition flex items-center justify-center gap-1.5 cursor-pointer ${
                mode === 'register'
                  ? 'bg-amber-600 text-stone-950 shadow-md'
                  : 'text-stone-400 hover:text-stone-200'
              }`}
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>Criar Conta</span>
            </button>

            <button
              type="button"
              onClick={() => handleModeSwitch('login')}
              className={`py-1.5 px-3 rounded-lg text-xs font-bold transition flex items-center justify-center gap-1.5 cursor-pointer ${
                mode === 'login'
                  ? 'bg-amber-600 text-stone-950 shadow-md'
                  : 'text-stone-400 hover:text-stone-200'
              }`}
            >
              <LogIn className="w-3.5 h-3.5" />
              <span>Entrar</span>
            </button>
          </div>
        </div>

        {/* Feature Badges */}
        <div className="grid grid-cols-3 gap-2 px-6 pt-4 text-center">
          <div className="p-2 rounded-lg bg-stone-950/60 border border-stone-800 flex flex-col items-center">
            <Users className="w-4 h-4 text-sky-400 mb-1" />
            <span className="text-[11px] font-bold text-stone-200">Multiplayer</span>
            <span className="text-[9px] text-stone-400">Jogadores no mapa</span>
          </div>
          <div className="p-2 rounded-lg bg-stone-950/60 border border-stone-800 flex flex-col items-center">
            <MapPin className="w-4 h-4 text-emerald-400 mb-1" />
            <span className="text-[11px] font-bold text-stone-200">GPS & IP</span>
            <span className="text-[9px] text-stone-400">Mundo Real S2</span>
          </div>
          <div className="p-2 rounded-lg bg-stone-950/60 border border-stone-800 flex flex-col items-center">
            <Swords className="w-4 h-4 text-amber-400 mb-1" />
            <span className="text-[11px] font-bold text-stone-200">Dinossauros</span>
            <span className="text-[9px] text-stone-400">Domesticação & Caça</span>
          </div>
        </div>

        {/* Error message alert */}
        {errorMessage && (
          <motion.div
            initial={{ opacity: 0, y: -5 }}
            animate={{ opacity: 1, y: 0 }}
            className="mx-6 mt-3 p-3 rounded-lg bg-rose-950/70 border border-rose-600/60 text-rose-300 text-xs flex items-center gap-2"
          >
            <AlertCircle className="w-4 h-4 shrink-0 text-rose-400" />
            <span>{errorMessage}</span>
          </motion.div>
        )}

        {/* Auth Form */}
        <form onSubmit={handleSubmit} className="p-6 space-y-3.5">
          <div>
            <label className="block text-[11px] font-bold text-amber-300 uppercase tracking-wider mb-1">
              {mode === 'register' ? 'Nome de Usuário / Personagem' : 'Usuário ou E-mail'}
            </label>
            <input
              type="text"
              required
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder={mode === 'register' ? 'Ex: Valdorion' : 'Seu usuário ou email...'}
              className="w-full px-3.5 py-2 bg-stone-950 border border-stone-700 rounded-lg text-stone-100 placeholder-stone-500 focus:outline-none focus:border-amber-500 focus:ring-1 focus:ring-amber-500 text-sm transition"
            />
          </div>

          {mode === 'register' && (
            <div>
              <label className="block text-[11px] font-bold text-amber-300 uppercase tracking-wider mb-1">
                E-mail
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="seu.email@exemplo.com"
                className="w-full px-3.5 py-2 bg-stone-950 border border-stone-700 rounded-lg text-stone-100 placeholder-stone-500 focus:outline-none focus:border-amber-500 focus:ring-1 focus:ring-amber-500 text-sm transition"
              />
            </div>
          )}

          <div>
            <label className="block text-[11px] font-bold text-amber-300 uppercase tracking-wider mb-1">
              Senha
            </label>
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Mínimo 6 caracteres"
                className="w-full px-3.5 py-2 bg-stone-950 border border-stone-700 rounded-lg text-stone-100 placeholder-stone-500 focus:outline-none focus:border-amber-500 focus:ring-1 focus:ring-amber-500 text-sm transition pr-10"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-200 cursor-pointer"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {mode === 'register' && (
            <div>
              <label className="block text-[11px] font-bold text-amber-300 uppercase tracking-wider mb-1">
                Repetir Senha
              </label>
              <div className="relative">
                <input
                  type={showRepeatPassword ? 'text' : 'password'}
                  required
                  value={repeatPassword}
                  onChange={(e) => setRepeatPassword(e.target.value)}
                  placeholder="Repita sua senha"
                  className={`w-full px-3.5 py-2 bg-stone-950 border rounded-lg text-stone-100 placeholder-stone-500 focus:outline-none text-sm transition pr-10 ${
                    repeatPassword && repeatPassword === password
                      ? 'border-emerald-500 focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500'
                      : repeatPassword && repeatPassword !== password
                      ? 'border-rose-500 focus:border-rose-500 focus:ring-1 focus:ring-rose-500'
                      : 'border-stone-700 focus:border-amber-500'
                  }`}
                />
                <button
                  type="button"
                  onClick={() => setShowRepeatPassword(!showRepeatPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-200 cursor-pointer"
                >
                  {showRepeatPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              {repeatPassword && repeatPassword === password && (
                <div className="text-[10px] text-emerald-400 mt-1 flex items-center gap-1 font-medium">
                  <Check className="w-3 h-3" /> Senhas conferem!
                </div>
              )}
            </div>
          )}

          {mode === 'register' && (
            <div>
              <label className="block text-[11px] font-bold text-amber-300 uppercase tracking-wider mb-1">
                Especialização Inicial
              </label>
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedClass('ranger')}
                  className={`p-2 rounded-lg border text-left transition flex flex-col cursor-pointer ${
                    selectedClass === 'ranger'
                      ? 'bg-amber-950/60 border-amber-500 text-amber-200'
                      : 'bg-stone-950/50 border-stone-800 text-stone-400 hover:border-stone-700'
                  }`}
                >
                  <Trees className="w-4 h-4 text-emerald-400 mb-1" />
                  <span className="text-xs font-bold">Explorador</span>
                  <span className="text-[9px] text-stone-400">Coleta & Pesca</span>
                </button>

                <button
                  type="button"
                  onClick={() => setSelectedClass('berserker')}
                  className={`p-2 rounded-lg border text-left transition flex flex-col cursor-pointer ${
                    selectedClass === 'berserker'
                      ? 'bg-amber-950/60 border-amber-500 text-amber-200'
                      : 'bg-stone-950/50 border-stone-800 text-stone-400 hover:border-stone-700'
                  }`}
                >
                  <Shield className="w-4 h-4 text-rose-400 mb-1" />
                  <span className="text-xs font-bold">Guerreiro</span>
                  <span className="text-[9px] text-stone-400">Forja & Combate</span>
                </button>

                <button
                  type="button"
                  onClick={() => setSelectedClass('alchemist')}
                  className={`p-2 rounded-lg border text-left transition flex flex-col cursor-pointer ${
                    selectedClass === 'alchemist'
                      ? 'bg-amber-950/60 border-amber-500 text-amber-200'
                      : 'bg-stone-950/50 border-stone-800 text-stone-400 hover:border-stone-700'
                  }`}
                >
                  <Sparkles className="w-4 h-4 text-sky-400 mb-1" />
                  <span className="text-xs font-bold">Alquimista</span>
                  <span className="text-[9px] text-stone-400">Poções & Éter</span>
                </button>
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full py-3 px-4 rounded-xl bg-gradient-to-r from-amber-600 via-amber-500 to-amber-600 hover:from-amber-500 hover:to-amber-400 text-stone-950 font-bold text-sm tracking-wide shadow-lg shadow-amber-950/40 flex items-center justify-center gap-2 transition transform active:scale-98 disabled:opacity-50 mt-4 cursor-pointer"
          >
            {isSubmitting ? (
              <span>Processando...</span>
            ) : mode === 'register' ? (
              <>
                <UserPlus className="w-4 h-4" />
                <span>Criar Conta e Conectar ao Mundo</span>
              </>
            ) : (
              <>
                <LogIn className="w-4 h-4" />
                <span>Entrar no Mundo Real</span>
              </>
            )}
          </button>
        </form>
      </motion.div>
    </div>
  );
};
