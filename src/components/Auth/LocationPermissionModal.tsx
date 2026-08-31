import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { MapPin, Globe, Compass, ShieldAlert, CheckCircle2, Loader2, Sparkles, Navigation } from 'lucide-react';
import { sound } from '../../utils/audioSynth';

interface LocationPermissionModalProps {
  isOpen: boolean;
  onLocationResolved: (coords: { lat: number; lng: number; source: 'gps' | 'ip' }) => void;
}

export const LocationPermissionModal: React.FC<LocationPermissionModalProps> = ({
  isOpen,
  onLocationResolved,
}) => {
  const [isResolvingGps, setIsResolvingGps] = useState(false);
  const [isResolvingIp, setIsResolvingIp] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [statusType, setStatusType] = useState<'info' | 'success' | 'warning'>('info');

  if (!isOpen) return null;

  const handleRequestGps = () => {
    setIsResolvingGps(true);
    setStatusMessage('Solicitando permissão de GPS ao seu navegador...');
    setStatusType('info');
    sound.playClick();

    if (!navigator.geolocation) {
      handleFallbackIp('Seu navegador não suporta geolocalização nativa.');
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (position) => {
        setIsResolvingGps(false);
        setStatusMessage('GPS sintonizado com sucesso!');
        setStatusType('success');
        sound.playLevelUp();
        setTimeout(() => {
          onLocationResolved({
            lat: position.coords.latitude,
            lng: position.coords.longitude,
            source: 'gps',
          });
        }, 700);
      },
      (error) => {
        console.warn('[LocationModal] GPS error:', error.message);
        handleFallbackIp('Permissão de GPS não concedida. Buscando localização por IP...');
      },
      {
        enableHighAccuracy: true,
        timeout: 7000,
        maximumAge: 0,
      }
    );
  };

  const handleFallbackIp = async (reason?: string) => {
    setIsResolvingGps(false);
    setIsResolvingIp(true);
    if (reason) setStatusMessage(reason);
    setStatusType('warning');

    try {
      const res = await fetch('/api/geo/ip');
      if (res.ok) {
        const data = await res.json();
        if (Number.isFinite(data.lat) && Number.isFinite(data.lng)) {
          setStatusMessage(`Localizado via IP: ${data.city || 'Região'} (${data.country || 'Global'})!`);
          setStatusType('success');
          sound.playFish();
          setTimeout(() => {
            onLocationResolved({
              lat: data.lat,
              lng: data.lng,
              source: 'ip',
            });
          }, 800);
          return;
        }
      }
    } catch (err) {
      console.warn('[LocationModal] IP geo fallback error:', err);
    }

    // Default safe fallback coordinate (São Paulo / Ibirapuera hub)
    setStatusMessage('Ativando coordenadas padrão seguras de exploração...');
    setStatusType('info');
    setTimeout(() => {
      onLocationResolved({
        lat: -23.5874,
        lng: -46.6576,
        source: 'ip',
      });
    }, 700);
  };

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-stone-950/85 backdrop-blur-md">
        <motion.div
          initial={{ opacity: 0, scale: 0.92, y: 15 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95 }}
          className="relative w-full max-w-md bg-stone-900/95 border-2 border-amber-600/70 rounded-2xl shadow-2xl overflow-hidden text-stone-100"
        >
          {/* Header Glow */}
          <div className="relative p-6 text-center border-b border-amber-900/40 bg-gradient-to-b from-amber-950/60 to-stone-900">
            <div className="inline-flex items-center justify-center w-14 h-14 rounded-full bg-amber-500/10 border border-amber-500/30 text-amber-400 mb-3 shadow-inner">
              <Compass className="w-8 h-8 animate-spin" style={{ animationDuration: '16s' }} />
            </div>

            <h2 className="text-2xl font-black font-medieval text-amber-400 tracking-wide gold-glow">
              Sintonização de Mundo Real
            </h2>
            <p className="text-xs text-stone-300 mt-1 max-w-xs mx-auto">
              Assim como em jogos de exploração GPS, o mundo pré-histórico de Aethelgard é gerado nas coordenadas reais ao seu redor.
            </p>
          </div>

          {/* Content Body */}
          <div className="p-6 space-y-4">
            <div className="bg-stone-950/70 border border-stone-800 rounded-xl p-3.5 space-y-2">
              <div className="flex items-start gap-3">
                <MapPin className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
                <div className="text-xs">
                  <div className="font-bold text-stone-200">Permissão de Localização (GPS)</div>
                  <div className="text-stone-400 text-[11px] mt-0.5">
                    Permite sincronizar com precisão o terreno, dinossauros selvagens e árvores antigas ao seu redor.
                  </div>
                </div>
              </div>

              <div className="flex items-start gap-3 pt-2 border-t border-stone-800/80">
                <Globe className="w-5 h-5 text-sky-400 shrink-0 mt-0.5" />
                <div className="text-xs">
                  <div className="font-bold text-stone-200">Fallback Automático por IP</div>
                  <div className="text-stone-400 text-[11px] mt-0.5">
                    Caso não autorize o GPS ou jogue no desktop, o jogo determinará sua cidade automaticamente pelo IP.
                  </div>
                </div>
              </div>
            </div>

            {/* Status notification */}
            {statusMessage && (
              <motion.div
                initial={{ opacity: 0, y: 5 }}
                animate={{ opacity: 1, y: 0 }}
                className={`p-3 rounded-lg border text-xs flex items-center gap-2 ${
                  statusType === 'success'
                    ? 'bg-emerald-950/60 border-emerald-500/50 text-emerald-300'
                    : statusType === 'warning'
                    ? 'bg-amber-950/60 border-amber-500/50 text-amber-300'
                    : 'bg-sky-950/60 border-sky-500/50 text-sky-300'
                }`}
              >
                {statusType === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                ) : (
                  <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                )}
                <span>{statusMessage}</span>
              </motion.div>
            )}

            {/* Action Buttons */}
            <div className="space-y-2.5 pt-2">
              <button
                type="button"
                onClick={handleRequestGps}
                disabled={isResolvingGps || isResolvingIp}
                className="w-full py-3 px-4 rounded-xl bg-gradient-to-r from-amber-600 to-amber-500 hover:from-amber-500 hover:to-amber-400 text-stone-950 font-bold text-sm tracking-wide shadow-lg shadow-amber-950/40 flex items-center justify-center gap-2 transition transform active:scale-98 disabled:opacity-50 cursor-pointer"
              >
                {isResolvingGps ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Conectando aos Satélites GPS...</span>
                  </>
                ) : (
                  <>
                    <Navigation className="w-4 h-4" />
                    <span>Permitir Localização GPS (Recomendado)</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => handleFallbackIp()}
                disabled={isResolvingGps || isResolvingIp}
                className="w-full py-2.5 px-4 rounded-xl bg-stone-950 border border-stone-700 hover:border-stone-500 text-stone-300 hover:text-stone-100 text-xs font-semibold flex items-center justify-center gap-2 transition disabled:opacity-50 cursor-pointer"
              >
                <Globe className="w-3.5 h-3.5 text-sky-400" />
                <span>Usar Localização por IP (Sem GPS)</span>
              </button>
            </div>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
