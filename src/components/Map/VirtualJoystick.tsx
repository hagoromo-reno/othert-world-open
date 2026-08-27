import React, { useState, useRef, useEffect } from 'react';
import { ChevronUp, ChevronDown, ChevronLeft, ChevronRight, Zap, Footprints, ShieldAlert, Compass, Minimize2, Maximize2, Gamepad2 } from 'lucide-react';
import { useGame } from '../../context/GameContext';

export const VirtualJoystick: React.FC = () => {
  const { movePlayerByDelta, isJoystickEnabled } = useGame();
  const [speedMultiplier, setSpeedMultiplier] = useState<number>(1); // 1 = Walk, 2.5 = Sprint
  const [activeDirection, setActiveDirection] = useState<string | null>(null);
  const [isMinimized, setIsMinimized] = useState<boolean>(false);
  const moveIntervalRef = useRef<NodeJS.Timeout | null>(null);

  // Offset per step (0.00015 deg lat ~ 16 meters)
  const baseStep = 0.00015;

  const startMoving = (dir: 'N' | 'S' | 'E' | 'W' | 'NE' | 'NW' | 'SE' | 'SW') => {
    setActiveDirection(dir);
    if (moveIntervalRef.current) clearInterval(moveIntervalRef.current);

    const step = baseStep * speedMultiplier;
    let dLat = 0;
    let dLng = 0;

    if (dir.includes('N')) dLat += step;
    if (dir.includes('S')) dLat -= step;
    if (dir.includes('E')) dLng += step;
    if (dir.includes('W')) dLng -= step;

    // Immediate initial step
    movePlayerByDelta(dLat, dLng);

    // Continuous walking interval
    moveIntervalRef.current = setInterval(() => {
      movePlayerByDelta(dLat, dLng);
    }, 280);
  };

  const stopMoving = () => {
    setActiveDirection(null);
    if (moveIntervalRef.current) {
      clearInterval(moveIntervalRef.current);
      moveIntervalRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      if (moveIntervalRef.current) clearInterval(moveIntervalRef.current);
    };
  }, []);

  if (!isJoystickEnabled) return null;

  // Minimized floating trigger button
  if (isMinimized) {
    return (
      <div className="fixed bottom-20 left-3 z-20 select-none">
        <button
          onClick={() => setIsMinimized(false)}
          className="p-3 rounded-2xl bg-stone-900/90 hover:bg-stone-800 border border-amber-500/70 text-amber-400 shadow-2xl backdrop-blur-md flex items-center gap-1.5 transition active:scale-95 cursor-pointer"
          title="Abrir Controles do Jogador"
        >
          <Gamepad2 className="w-5 h-5 text-amber-400" />
          <span className="text-[11px] font-bold">D-Pad</span>
        </button>
      </div>
    );
  }

  return (
    <div className="fixed bottom-20 left-3 z-20 select-none touch-none animate-in fade-in zoom-in-95">
      <div className="bg-stone-900/90 backdrop-blur-md border border-amber-800/60 rounded-2xl p-2.5 shadow-2xl flex flex-col items-center">
        {/* Header & Speed toggle */}
        <div className="flex items-center justify-between w-full mb-2 gap-2 px-0.5">
          <div className="flex items-center gap-1">
            <span className="text-[10px] font-bold text-amber-400 uppercase tracking-wider flex items-center gap-1">
              <Compass className="w-3 h-3 text-amber-400" /> D-Pad
            </span>
            <button
              onClick={() => setIsMinimized(true)}
              className="p-1 rounded-lg text-stone-400 hover:text-stone-200 hover:bg-stone-800 transition cursor-pointer"
              title="Minimizar D-Pad"
            >
              <Minimize2 className="w-3 h-3" />
            </button>
          </div>

          <button
            onClick={() => setSpeedMultiplier((prev) => (prev === 1 ? 2.5 : 1))}
            className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold flex items-center gap-1 transition cursor-pointer ${
              speedMultiplier > 1
                ? 'bg-amber-500 text-stone-950 shadow-sm'
                : 'bg-stone-800 text-stone-300 border border-stone-700'
            }`}
          >
            <Zap className="w-2.5 h-2.5" />
            {speedMultiplier > 1 ? 'Correr (2.5x)' : 'Andar (1x)'}
          </button>
        </div>

        {/* 4-Way D-Pad Matrix */}
        <div className="relative w-28 h-28 grid grid-cols-3 grid-rows-3 gap-1 p-1 bg-stone-950/80 rounded-xl border border-stone-800">
          {/* North */}
          <button
            onMouseDown={() => startMoving('N')}
            onMouseUp={stopMoving}
            onTouchStart={() => startMoving('N')}
            onTouchEnd={stopMoving}
            className={`col-start-2 row-start-1 rounded-lg flex items-center justify-center transition border cursor-pointer ${
              activeDirection === 'N'
                ? 'bg-amber-500 text-stone-950 border-amber-300'
                : 'bg-stone-800/90 text-amber-300 border-stone-700 active:bg-amber-600'
            }`}
          >
            <ChevronUp className="w-5 h-5" />
          </button>

          {/* West */}
          <button
            onMouseDown={() => startMoving('W')}
            onMouseUp={stopMoving}
            onTouchStart={() => startMoving('W')}
            onTouchEnd={stopMoving}
            className={`col-start-1 row-start-2 rounded-lg flex items-center justify-center transition border cursor-pointer ${
              activeDirection === 'W'
                ? 'bg-amber-500 text-stone-950 border-amber-300'
                : 'bg-stone-800/90 text-amber-300 border-stone-700 active:bg-amber-600'
            }`}
          >
            <ChevronLeft className="w-5 h-5" />
          </button>

          {/* Center Hub */}
          <div className="col-start-2 row-start-2 rounded-lg bg-stone-900 border border-stone-700 flex items-center justify-center">
            <Footprints className="w-3.5 h-3.5 text-stone-400" />
          </div>

          {/* East */}
          <button
            onMouseDown={() => startMoving('E')}
            onMouseUp={stopMoving}
            onTouchStart={() => startMoving('E')}
            onTouchEnd={stopMoving}
            className={`col-start-3 row-start-2 rounded-lg flex items-center justify-center transition border cursor-pointer ${
              activeDirection === 'E'
                ? 'bg-amber-500 text-stone-950 border-amber-300'
                : 'bg-stone-800/90 text-amber-300 border-stone-700 active:bg-amber-600'
            }`}
          >
            <ChevronRight className="w-5 h-5" />
          </button>

          {/* South */}
          <button
            onMouseDown={() => startMoving('S')}
            onMouseUp={stopMoving}
            onTouchStart={() => startMoving('S')}
            onTouchEnd={stopMoving}
            className={`col-start-2 row-start-3 rounded-lg flex items-center justify-center transition border cursor-pointer ${
              activeDirection === 'S'
                ? 'bg-amber-500 text-stone-950 border-amber-300'
                : 'bg-stone-800/90 text-amber-300 border-stone-700 active:bg-amber-600'
            }`}
          >
            <ChevronDown className="w-5 h-5" />
          </button>
        </div>
      </div>
    </div>
  );
};

