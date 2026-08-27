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
  } = useGame();
  const [activeTab, setActiveTab] = useState<GameTab>('map');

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
      </main>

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
