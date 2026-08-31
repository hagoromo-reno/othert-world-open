import React, { useState } from 'react';
import { GameProvider, useGame } from './context/GameContext';
import { AuthScreen } from './components/Auth/AuthScreen';
import { LocationPermissionModal } from './components/Auth/LocationPermissionModal';
import { NearbyPlayersHUD } from './components/Navigation/NearbyPlayersHUD';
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
import { OSRSGameChatBox } from './components/Map/OSRSGameChatBox';
import { CommunityPanel } from './components/CommunityPanel';
import { ArkDossierModal } from './components/Dinosaur/ArkDossierModal';
import { DinoInteractionModal } from './components/Dinosaur/DinoInteractionModal';
import { CompanionModal } from './components/Dinosaur/CompanionModal';
import { CompanionQuickHUD } from './components/Dinosaur/CompanionQuickHUD';
import { StealthHUD } from './components/Navigation/StealthHUD';
import { RespawnModal } from './components/Modals/RespawnModal';
import { PlayerInteractionModal } from './components/Navigation/PlayerInteractionModal';
import { DuelPromptModal } from './components/Navigation/DuelPromptModal';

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
    selectedDino,
    selectDino,
    isDossierOpen,
    dossierSpeciesId,
    openDossier,
    closeDossier,
    attackDino,
    tranquilizeDino,
    tameDino,
    harvestDinoCarcass,
    activeCompanion,
    isCompanionModalOpen,
    setIsCompanionModalOpen,
    summonCompanion,
    recallCompanion,
    setCompanionCommand,
    setCompanionStance,
    unloadCompanionInventory,
    feedCompanion,
    renameCompanion,
    mountCompanion,
    dismountCompanion,
    isLocationModalOpen,
    resolveUserInitialLocation,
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
    return <AuthScreen />;
  }

  return (
    <div className="flex flex-col h-screen w-screen bg-stone-950 text-stone-100 overflow-hidden select-none">
      {/* Top Navigation & Stats */}
      <GameNavBar activeTab={activeTab} setActiveTab={setActiveTab} />

      {/* Main Content Area */}
      <main className="flex-1 relative overflow-hidden pb-16">
        {/* 3D World Scene - ALWAYS MOUNTED to preserve WebGL context, loaded OSM terrain and living dinosaur flocking */}
        <div
          className={`w-full h-full absolute inset-0 ${
            activeTab === 'map' && viewMode === '3d' ? 'block z-0' : 'hidden pointer-events-none'
          }`}
        >
          <ThreeWorldScene
            onOpenCustomizer={() => setIsCustomizerOpen(true)}
            onSwitchToMap={() => setViewMode('map')}
          />
        </div>

        {/* 2D GPS Map - ALWAYS MOUNTED to prevent re-initialization lag */}
        <div
          className={`w-full h-full absolute inset-0 ${
            activeTab === 'map' && viewMode === 'map' ? 'block z-0' : 'hidden pointer-events-none'
          }`}
        >
          <GameMap />
        </div>

        {/* Joystick on Map View */}
        {activeTab === 'map' && <VirtualJoystick />}

        {/* Other Tab Panels */}
        {activeTab === 'skills' && (
          <div className="w-full h-full relative z-10 bg-stone-950">
            <SkillsPanel />
          </div>
        )}
        {activeTab === 'crafting' && (
          <div className="w-full h-full relative z-10 bg-stone-950">
            <CraftingPanel />
          </div>
        )}
        {activeTab === 'inventory' && (
          <div className="w-full h-full relative z-10 bg-stone-950">
            <InventoryPanel />
          </div>
        )}
        {activeTab === 'market' && (
          <div className="w-full h-full relative z-10 bg-stone-950">
            <GrandExchangePanel />
          </div>
        )}
        {activeTab === 'community' && (
          <div className="w-full h-full relative z-10 bg-stone-950">
            <CommunityPanel />
          </div>
        )}
      </main>

      {/* Active Dinosaur Companion Quick HUD */}
      {activeCompanion && activeCompanion.isSummoned && activeTab === 'map' && (
        <CompanionQuickHUD
          companion={activeCompanion}
          onOpenCompanionModal={() => setIsCompanionModalOpen(true)}
          onQuickUnload={unloadCompanionInventory}
        />
      )}

      {/* Stealth Skill HUD & Post-Death Invisibility Countdown Indicator */}
      {activeTab === 'map' && <StealthHUD />}

      {/* Online Multiplayer Nearby Players HUD */}
      {activeTab === 'map' && <NearbyPlayersHUD />}

      {/* First-time / GPS Permission & IP Fallback Modal */}
      <LocationPermissionModal
        isOpen={isLocationModalOpen}
        onLocationResolved={resolveUserInitialLocation}
      />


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
      <RespawnModal />
      <PlayerInteractionModal />
      <DuelPromptModal />
      {activeTab === 'map' && <OSRSGameChatBox />}

      {/* Dinosaur Interaction & ARK Dossier Modals */}
      <DinoInteractionModal
        dino={selectedDino}
        onClose={() => selectDino(null)}
        onAttack={attackDino}
        onTranquilize={tranquilizeDino}
        onTame={tameDino}
        onHarvest={harvestDinoCarcass}
        onOpenDossier={(speciesId) => openDossier(speciesId)}
        playerHp={user.hp}
      />

      <ArkDossierModal
        isOpen={isDossierOpen}
        onClose={closeDossier}
        initialSpeciesId={dossierSpeciesId}
      />

      {/* Dinosaur Companion Management & Saddlebag Modal */}
      <CompanionModal
        companion={activeCompanion}
        isOpen={isCompanionModalOpen}
        onClose={() => setIsCompanionModalOpen(false)}
        onSetCommand={setCompanionCommand}
        onSetStance={setCompanionStance}
        onUnloadInventory={unloadCompanionInventory}
        onRecallToCryopod={recallCompanion}
        onFeedCompanion={feedCompanion}
        onRenameCompanion={renameCompanion}
        onMountCompanion={mountCompanion}
        onDismountCompanion={dismountCompanion}
      />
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
