import React, { useState, useRef, useEffect, useCallback } from 'react';
import { ChevronUp, ChevronDown, ChevronLeft, ChevronRight, Zap, Footprints, Compass, Minimize2, Gamepad2, Keyboard } from 'lucide-react';
import { useGame } from '../../context/GameContext';

export const VirtualJoystick: React.FC = () => {
  const { movePlayerByDelta, isJoystickEnabled, activeCompanion, dismountCompanion } = useGame();
  const [speedMultiplier, setSpeedMultiplier] = useState<number>(() =>
    localStorage.getItem('aethelgard_movement_speed') === '10' ? 10 : 4
  );
  const [isShiftSprinting, setIsShiftSprinting] = useState(false);
  const [activeDirection, setActiveDirection] = useState<string | null>(null);
  const [isMinimized, setIsMinimized] = useState<boolean>(false);

  const moveIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const keysPressedRef = useRef<Set<string>>(new Set());

  // Natural walking speed math:
  // 1 degree lat ≈ 111,000 meters -> 1 meter ≈ 0.000009009 deg
  // Human walk speed ≈ 1.4 m/s
  // In 50ms tick (20 ticks/sec): 1.4 / 20 = 0.070 meters/tick -> ~0.00000063 deg per tick
  const baseStepPer50ms = 0.00000063;

  const updateContinuousMovement = useCallback(() => {
    let dLat = 0;
    let dLng = 0;
    
    // When mounted on a dinosaur, speed scales according to the dinosaur species speed!
    const mountBonus = (activeCompanion && activeCompanion.isMounted)
      ? (activeCompanion.rideSpeedMultiplier || 1.8)
      : 1.0;

    const mult = (isShiftSprinting ? 10 : speedMultiplier) * mountBonus;
    const step = baseStepPer50ms * mult;

    const keys = keysPressedRef.current;

    if (keys.has('KeyW') || keys.has('ArrowUp') || activeDirection === 'N') {
      dLat += step;
    }
    if (keys.has('KeyS') || keys.has('ArrowDown') || activeDirection === 'S') {
      dLat -= step;
    }
    if (keys.has('KeyD') || keys.has('ArrowRight') || activeDirection === 'E') {
      dLng += step;
    }
    if (keys.has('KeyA') || keys.has('ArrowLeft') || activeDirection === 'W') {
      dLng -= step;
    }

    if (dLat !== 0 || dLng !== 0) {
      // Normalize diagonals
      if (dLat !== 0 && dLng !== 0) {
        dLat *= 0.7071;
        dLng *= 0.7071;
      }
      movePlayerByDelta(dLat, dLng);
    }
  }, [speedMultiplier, isShiftSprinting, activeDirection, activeCompanion?.isMounted, activeCompanion?.rideSpeedMultiplier, movePlayerByDelta]);

  useEffect(() => {
    localStorage.setItem('aethelgard_movement_speed', String(speedMultiplier));
  }, [speedMultiplier]);

  // Tick interval when moving
  useEffect(() => {
    const isAnyActive = activeDirection !== null || keysPressedRef.current.size > 0;
    if (isAnyActive) {
      if (!moveIntervalRef.current) {
        moveIntervalRef.current = setInterval(updateContinuousMovement, 50);
      }
    } else {
      if (moveIntervalRef.current) {
        clearInterval(moveIntervalRef.current);
        moveIntervalRef.current = null;
      }
    }

    return () => {
      if (moveIntervalRef.current) {
        clearInterval(moveIntervalRef.current);
        moveIntervalRef.current = null;
      }
    };
  }, [activeDirection, updateContinuousMovement]);

  // Global Keyboard Controls (WASD / Arrows / Shift for sprint)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (['INPUT', 'TEXTAREA'].includes((e.target as HTMLElement)?.tagName)) return;

      if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
        keysPressedRef.current.add(e.code);
        setActiveDirection(e.code);
      }
      if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') setIsShiftSprinting(true);
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      keysPressedRef.current.delete(e.code);
      if (keysPressedRef.current.size === 0) {
        setActiveDirection(null);
      }
      if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') setIsShiftSprinting(false);
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
    };
  }, []);

  const startMoving = (dir: 'N' | 'S' | 'E' | 'W') => {
    setActiveDirection(dir);
  };

  const stopMoving = () => {
    setActiveDirection(null);
  };

  if (!isJoystickEnabled) return null;

  // Minimized floating trigger button
  if (isMinimized) {
    return (
      <div className="fixed bottom-16 left-3 z-20 select-none">
        <button
          onClick={() => setIsMinimized(false)}
          className="w-10 h-10 rounded-full bg-stone-900/80 hover:bg-stone-800 border border-amber-500/60 text-amber-400 shadow-xl backdrop-blur-md flex items-center justify-center transition active:scale-95 cursor-pointer"
          title="Abrir Controle Virtual"
        >
          <Gamepad2 className="w-5 h-5 text-amber-400" />
        </button>
      </div>
    );
  }

  return (
    <div className="fixed bottom-14 left-2.5 sm:bottom-16 sm:left-4 z-20 select-none touch-none animate-in fade-in zoom-in-95">
      <div className="relative flex flex-col items-center">
        {/* Compact Speed & Minimize Floating Badge */}
        <div className="flex items-center gap-1.5 mb-1 bg-stone-950/70 backdrop-blur-md px-2 py-0.5 rounded-full border border-stone-800/80 shadow-md">
          {activeCompanion && activeCompanion.isMounted ? (
            <button
              onClick={dismountCompanion}
              className="text-[9px] font-black px-2 py-0.5 rounded-full bg-emerald-500 text-stone-950 font-bold flex items-center gap-1 animate-pulse cursor-pointer shadow-md"
              title="Clique para Desmontar"
            >
              <span>🏇</span>
              <span>{activeCompanion.customName} ({activeCompanion.rideSpeedMultiplier}x)</span>
              <span className="text-[8px] underline">Desmontar</span>
            </button>
          ) : (
            <button
              onClick={() => setSpeedMultiplier((prev) => (prev === 4 ? 10 : 4))}
              className={`text-[9px] font-black px-1.5 py-0.2 rounded-full flex items-center gap-0.5 transition cursor-pointer ${
                (isShiftSprinting || speedMultiplier > 4)
                  ? 'bg-amber-500 text-stone-950 font-bold'
                  : 'text-stone-400 hover:text-stone-200'
              }`}
              title="Alternar Velocidade (4x / 10x)"
            >
              <Zap className="w-2.5 h-2.5 text-amber-400" />
              <span>{isShiftSprinting || speedMultiplier > 4 ? '10x' : '4x'}</span>
            </button>
          )}

          <button
            onClick={() => setIsMinimized(true)}
            className="text-stone-400 hover:text-stone-200 p-0.5 cursor-pointer"
            title="Minimizar"
          >
            <Minimize2 className="w-2.5 h-2.5" />
          </button>
        </div>

        {/* Ergonomic Translucent Circular D-Pad */}
        <div className="relative w-24 h-24 sm:w-28 sm:h-28 rounded-full bg-stone-950/45 backdrop-blur-md border border-stone-700/50 p-1 shadow-2xl flex items-center justify-center">
          {/* North */}
          <button
            onPointerDown={() => startMoving('N')}
            onPointerUp={stopMoving}
            onPointerLeave={stopMoving}
            className={`absolute top-1 left-1/2 -translate-x-1/2 w-8 h-8 rounded-full flex items-center justify-center transition cursor-pointer select-none ${
              activeDirection === 'N' || keysPressedRef.current.has('KeyW') || keysPressedRef.current.has('ArrowUp')
                ? 'bg-amber-500 text-stone-950 shadow-lg scale-110'
                : 'bg-stone-900/70 text-amber-300/80 hover:bg-stone-800/80 active:bg-amber-500 active:text-stone-950'
            }`}
          >
            <ChevronUp className="w-5 h-5" />
          </button>

          {/* West */}
          <button
            onPointerDown={() => startMoving('W')}
            onPointerUp={stopMoving}
            onPointerLeave={stopMoving}
            className={`absolute left-1 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full flex items-center justify-center transition cursor-pointer select-none ${
              activeDirection === 'W' || keysPressedRef.current.has('KeyA') || keysPressedRef.current.has('ArrowLeft')
                ? 'bg-amber-500 text-stone-950 shadow-lg scale-110'
                : 'bg-stone-900/70 text-amber-300/80 hover:bg-stone-800/80 active:bg-amber-500 active:text-stone-950'
            }`}
          >
            <ChevronLeft className="w-5 h-5" />
          </button>

          {/* Center Hub */}
          <div className="w-7 h-7 rounded-full bg-stone-900/80 border border-stone-700/70 flex items-center justify-center pointer-events-none shadow-inner">
            <Footprints className="w-3.5 h-3.5 text-stone-400" />
          </div>

          {/* East */}
          <button
            onPointerDown={() => startMoving('E')}
            onPointerUp={stopMoving}
            onPointerLeave={stopMoving}
            className={`absolute right-1 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full flex items-center justify-center transition cursor-pointer select-none ${
              activeDirection === 'E' || keysPressedRef.current.has('KeyD') || keysPressedRef.current.has('ArrowRight')
                ? 'bg-amber-500 text-stone-950 shadow-lg scale-110'
                : 'bg-stone-900/70 text-amber-300/80 hover:bg-stone-800/80 active:bg-amber-500 active:text-stone-950'
            }`}
          >
            <ChevronRight className="w-5 h-5" />
          </button>

          {/* South */}
          <button
            onPointerDown={() => startMoving('S')}
            onPointerUp={stopMoving}
            onPointerLeave={stopMoving}
            className={`absolute bottom-1 left-1/2 -translate-x-1/2 w-8 h-8 rounded-full flex items-center justify-center transition cursor-pointer select-none ${
              activeDirection === 'S' || keysPressedRef.current.has('KeyS') || keysPressedRef.current.has('ArrowDown')
                ? 'bg-amber-500 text-stone-950 shadow-lg scale-110'
                : 'bg-stone-900/70 text-amber-300/80 hover:bg-stone-800/80 active:bg-amber-500 active:text-stone-950'
            }`}
          >
            <ChevronDown className="w-5 h-5" />
          </button>
        </div>
      </div>
    </div>
  );
};

