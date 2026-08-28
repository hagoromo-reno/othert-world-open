import React, { useState } from 'react';
import { GameProvider, useGame } from './context/GameContext';
import { GoogleLoginScreen } from './components/Auth/GoogleLoginScreen';
import { GameNavBar, GameTab } from './components/Navigation/GameNavBar';
import { GameMap } from './components/Map/GameMap';
import { ThreeWorldScene } from './components/ThreeCanvas/ThreeWorldScene';
import { CharacterCustomizerModal } from './components/Customizer/CharacterCustomizerModal';
import { VirtualJoystick } from './components/Map/VirtualJoystick';
import { SkillsPanel } from './components/Skills/SkillsPanel';
import { CraftingPanel } from './components/Crafting/CraftingPanel';
import { InventoryPanel } from './components/Inventory/InventoryPanel';
import { GrandExchangePanel } from './components/Market/GrandExchangePanel';
import { DungeonModal } from './components/Dungeon/DungeonModal';
import { DungeonEntryCard } from './components/Dungeon/DungeonEntryCard';
import { LevelUpModal } from './components/Modals/LevelUpModal';
import { CommunityPanel } from './components/CommunityPanel';

const GameContainer: React.FC = () => {
  const {
    user,
    notificationMsg,
    activeDungeon,
    selectedDungeon,
    viewMode,
    setViewMode,
    isCustomizerOpen,
    setIsCustomizerOpen,
    hasMovedVirtually,
    realGpsCoord,
    returnToGps,
  } = useGame();
  const [activeTab, setActiveTab] = useState<GameTab>('map');
  const [dismissGpsPrompt, setDismissGpsPrompt] = useState(false);

  // Reset prompt dismissal when user is back on track or resets
  React.useEffect(() => {
    if (!hasMovedVirtually) {
      setDismissGpsPrompt(false);
    }
  }, [hasMovedVirtually]);

  if (!user) {
    return <GoogleLoginScreen />;
  }

  return (
    <div className="flex flex-col h-screen w-screen bg-stone-950 text-stone-100 overflow-hidden select-none">
      {/* Top Navigation & Stats */}
      <GameNavBar activeTab={activeTab} setActiveTab={setActiveTab} />

      {/* Main Tab View Canvas */}
      <main className="flex-1 relative overflow-hidden pb-16">
        {activeTab === 'map' && (
          <div className="w-full h-full relative">
            {viewMode === '3d' ? (
              <ThreeWorldScene
                onOpenCustomizer={() => setIsCustomizerOpen(true)}
                onSwitchToMap={() => setViewMode('map')}
              />
            ) : (
              <GameMap />
            )}
            <VirtualJoystick />
          </div>
        )}

        {activeTab === 'skills' && <SkillsPanel />}
        {activeTab === 'crafting' && <CraftingPanel />}
        {activeTab === 'inventory' && <InventoryPanel />}
        {activeTab === 'market' && <GrandExchangePanel />}
        {activeTab === 'community' && <CommunityPanel />}
      </main>

      {/* Ask to return to real location if player moved virtually */}
      {hasMovedVirtually && realGpsCoord && !dismissGpsPrompt && (
        <div className="fixed bottom-24 left-1/2 transform -translate-x-1/2 z-40 w-[92%] max-w-sm px-4">
          <div className="bg-stone-900/95 border border-amber-500/50 rounded-2xl p-3 shadow-2xl backdrop-blur-md flex flex-col gap-1.5 items-center text-center animate-in fade-in slide-in-from-bottom-5">
            <div className="flex items-center gap-1.5 text-amber-400 font-bold text-xs">
              <span className="animate-pulse">📍</span>
              <span>Movimento Virtual Ativo</span>
            </div>
            <p className="text-[10px] text-stone-300 leading-normal">
              Você se afastou da sua localização real GPS. Deseja retornar ao ponto de origem?
            </p>
            <div className="flex gap-2 w-full mt-1">
              <button
                onClick={returnToGps}
                className="flex-1 py-1.5 px-3 rounded-lg bg-amber-500 hover:bg-amber-400 active:bg-amber-600 text-stone-950 font-extrabold text-[11px] transition shadow-md cursor-pointer"
              >
                Retornar ao GPS Real
              </button>
              <button
                onClick={() => setDismissGpsPrompt(true)}
                className="py-1.5 px-3 rounded-lg bg-stone-850 hover:bg-stone-800 text-stone-300 font-medium text-[11px] border border-stone-700 transition cursor-pointer"
              >
                Continuar Aqui
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Toast Feedback Notification */}
      {notificationMsg && (
        <div className="fixed top-16 left-1/2 transform -translate-x-1/2 z-50 animate-in fade-in slide-in-from-top-3">
          <div className="px-4 py-2 rounded-xl bg-stone-900/95 border border-amber-500/70 text-amber-300 text-xs font-bold shadow-2xl backdrop-blur-md flex items-center gap-2">
            <span>✨</span>
            <span>{notificationMsg}</span>
          </div>
        </div>
      )}

      {/* Character 3D Customizer Modal */}
      <CharacterCustomizerModal
        isOpen={isCustomizerOpen}
        onClose={() => setIsCustomizerOpen(false)}
      />

      {/* Overlays & Modals */}
      {selectedDungeon && <DungeonEntryCard />}
      {activeDungeon && <DungeonModal />}
      <LevelUpModal />
    </div>
  );
};

export default function App() {
  return (
    <GameProvider>
      <GameContainer />
    </GameProvider>
  );
}
