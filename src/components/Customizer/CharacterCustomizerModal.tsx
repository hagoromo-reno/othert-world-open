import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  Sparkles,
  User,
  Shield,
  Palette,
  RotateCcw,
  Check,
  X,
  Flame,
  Swords,
  Backpack,
  Compass,
  Play,
} from 'lucide-react';
import { useGame } from '../../context/GameContext';
import {
  CharacterAppearance,
  HairStyleType,
  ArmorStyleType,
  HeldToolType,
} from '../../types/game';
import {
  CHARACTER_PRESETS,
  COLOR_PALETTES,
  DEFAULT_CHARACTER_APPEARANCE,
} from '../../data/characterPresets';
import { build3DCharacter, Character3DModel } from '../../utils/threeCharacterBuilder';

interface CharacterCustomizerModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const CharacterCustomizerModal: React.FC<CharacterCustomizerModalProps> = ({
  isOpen,
  onClose,
}) => {
  const { user, updateCharacterAppearance, showToast } = useGame();

  const [appearance, setAppearance] = useState<CharacterAppearance>(() => {
    return user?.appearance || DEFAULT_CHARACTER_APPEARANCE;
  });

  const [activeTab, setActiveTab] = useState<'presets' | 'face' | 'hair' | 'gear' | 'accessories'>('presets');
  const [previewAnim, setPreviewAnim] = useState<'idle' | 'walk' | 'gather'>('idle');

  const canvasContainerRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const modelRef = useRef<Character3DModel | null>(null);
  const isDraggingRef = useRef<boolean>(false);
  const previousMousePositionRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const rotationAngleRef = useRef<number>(0);

  // Sync state when modal opens
  useEffect(() => {
    if (isOpen && user?.appearance) {
      setAppearance(user.appearance);
    }
  }, [isOpen, user?.appearance]);

  // Initialize Three.js Studio Scene
  useEffect(() => {
    if (!isOpen || !canvasContainerRef.current) return;
    const container = canvasContainerRef.current;
    const width = container.clientWidth || 320;
    const height = container.clientHeight || 360;

    // Scene
    const scene = new THREE.Scene();
    sceneRef.current = scene;

    // Camera
    const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 50);
    camera.position.set(0, 1.2, 3.8);
    camera.lookAt(0, 0.9, 0);
    cameraRef.current = camera;

    // Renderer
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    rendererRef.current = renderer;

    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    // Studio Lighting
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.7);
    scene.add(ambientLight);

    const keyLight = new THREE.DirectionalLight(0xffeedd, 1.2);
    keyLight.position.set(2, 4, 3);
    keyLight.castShadow = true;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x38bdf8, 0.8);
    rimLight.position.set(-2, 3, -2);
    scene.add(rimLight);

    // Studio Pedestal
    const pedestalGeo = new THREE.CylinderGeometry(1.2, 1.3, 0.12, 32);
    const pedestalMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.4,
      metalness: 0.6,
    });
    const pedestal = new THREE.Mesh(pedestalGeo, pedestalMat);
    pedestal.position.y = -0.06;
    pedestal.receiveShadow = true;
    scene.add(pedestal);

    // Glowing Pedestal Ring
    const ringGeo = new THREE.RingGeometry(1.2, 1.28, 32);
    const ringMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b, side: THREE.DoubleSide });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.01;
    scene.add(ring);

    // Build Character
    const characterModel = build3DCharacter(appearance);
    scene.add(characterModel.root);
    modelRef.current = characterModel;

    // Render loop
    let animId: number;
    let clock = new THREE.Clock();

    const render = () => {
      animId = requestAnimationFrame(render);
      const delta = clock.getDelta();

      if (modelRef.current) {
        // Auto slow rotation if not dragging
        if (!isDraggingRef.current) {
          rotationAngleRef.current += delta * 0.4;
        }
        modelRef.current.root.rotation.y = rotationAngleRef.current;

        modelRef.current.animate(
          delta,
          previewAnim === 'walk',
          previewAnim === 'gather'
        );
      }

      renderer.render(scene, camera);
    };

    render();

    return () => {
      cancelAnimationFrame(animId);
      renderer.dispose();
      scene.clear();
    };
  }, [isOpen]);

  // Live update appearance in 3D studio
  useEffect(() => {
    if (modelRef.current) {
      modelRef.current.updateAppearance(appearance);
    }
  }, [appearance]);

  // Pointer drag to spin 3D character
  const handlePointerDown = (e: React.PointerEvent) => {
    isDraggingRef.current = true;
    previousMousePositionRef.current = { x: e.clientX, y: e.clientY };
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!isDraggingRef.current) return;
    const deltaX = e.clientX - previousMousePositionRef.current.x;
    rotationAngleRef.current += deltaX * 0.015;
    previousMousePositionRef.current = { x: e.clientX, y: e.clientY };
  };

  const handlePointerUp = () => {
    isDraggingRef.current = false;
  };

  if (!isOpen) return null;

  const handleSave = () => {
    updateCharacterAppearance(appearance);
    showToast('Aparência 3D atualizada com sucesso!');
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/80 backdrop-blur-md animate-in fade-in">
      <div className="bg-stone-900 border-2 border-amber-500/80 rounded-3xl w-full max-w-4xl max-h-[92vh] flex flex-col md:flex-row overflow-hidden shadow-2xl">
        
        {/* Left Column: 3D Turntable Studio */}
        <div className="w-full md:w-5/12 bg-gradient-to-b from-stone-950 via-slate-950 to-stone-900 flex flex-col items-center justify-between p-4 border-b md:border-b-0 md:border-r border-stone-800 relative">
          <div className="w-full flex items-center justify-between z-10">
            <span className="text-xs font-black uppercase tracking-wider text-amber-400 font-medieval flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-amber-400" /> Estúdio 3D
            </span>
            <span className="text-[10px] bg-amber-500/20 text-amber-300 px-2 py-0.5 rounded-full border border-amber-500/40">
              Gire arrastando
            </span>
          </div>

          {/* 3D Canvas Area */}
          <div
            ref={canvasContainerRef}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerLeave={handlePointerUp}
            className="w-full h-56 sm:h-72 md:h-80 cursor-ew-resize touch-none flex items-center justify-center"
          />

          {/* Animation Poses Selector */}
          <div className="w-full flex items-center justify-center gap-2 z-10 pt-2 border-t border-stone-800/80">
            <button
              onClick={() => setPreviewAnim('idle')}
              className={`px-2.5 py-1 rounded-xl text-[11px] font-bold transition cursor-pointer ${
                previewAnim === 'idle'
                  ? 'bg-amber-500 text-stone-950'
                  : 'bg-stone-800 text-stone-300 hover:bg-stone-700'
              }`}
            >
              Parado
            </button>
            <button
              onClick={() => setPreviewAnim('walk')}
              className={`px-2.5 py-1 rounded-xl text-[11px] font-bold transition cursor-pointer ${
                previewAnim === 'walk'
                  ? 'bg-amber-500 text-stone-950'
                  : 'bg-stone-800 text-stone-300 hover:bg-stone-700'
              }`}
            >
              Caminhar
            </button>
            <button
              onClick={() => setPreviewAnim('gather')}
              className={`px-2.5 py-1 rounded-xl text-[11px] font-bold transition cursor-pointer ${
                previewAnim === 'gather'
                  ? 'bg-amber-500 text-stone-950'
                  : 'bg-stone-800 text-stone-300 hover:bg-stone-700'
              }`}
            >
              Golpear
            </button>
          </div>
        </div>

        {/* Right Column: Customization Controls */}
        <div className="w-full md:w-7/12 flex flex-col justify-between overflow-hidden bg-stone-900">
          {/* Header & Tabs */}
          <div className="p-4 border-b border-stone-800">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-lg font-bold font-medieval text-stone-100 flex items-center gap-2">
                <User className="w-5 h-5 text-amber-400" />
                Customização do Personagem 3D
              </h2>
              <button
                onClick={onClose}
                className="p-1.5 rounded-xl bg-stone-800 hover:bg-stone-700 text-stone-400 hover:text-stone-200 transition cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Nav Tabs */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none no-scrollbar">
              {[
                { id: 'presets', label: 'Presets', icon: Sparkles },
                { id: 'face', label: 'Corpo & Pele', icon: User },
                { id: 'hair', label: 'Cabelo', icon: Palette },
                { id: 'gear', label: 'Armadura', icon: Shield },
                { id: 'accessories', label: 'Armas & Capa', icon: Swords },
              ].map((tab) => {
                const Icon = tab.icon;
                const isActive = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    onClick={() => setActiveTab(tab.id as any)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap flex items-center gap-1.5 transition cursor-pointer ${
                      isActive
                        ? 'bg-amber-500 text-stone-950 shadow-md'
                        : 'bg-stone-800 text-stone-300 hover:bg-stone-700'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Tab Content Body */}
          <div className="p-4 flex-1 overflow-y-auto space-y-4 max-h-[48vh] md:max-h-[52vh]">
            {/* 1. Presets */}
            {activeTab === 'presets' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {CHARACTER_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    onClick={() => setAppearance(preset.appearance)}
                    className="p-3 rounded-2xl border text-left transition flex items-start gap-3 cursor-pointer bg-stone-950/60 border-stone-800 hover:border-amber-500/80 hover:bg-stone-950/90 active:scale-98"
                  >
                    <span className="text-2xl p-2 rounded-xl bg-stone-900 border border-stone-700">
                      {preset.icon}
                    </span>
                    <div>
                      <h4 className="text-xs font-bold text-amber-300 font-medieval">
                        {preset.name}
                      </h4>
                      <p className="text-[10px] text-stone-400 mt-0.5 line-clamp-2">
                        {preset.description}
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            )}

            {/* 2. Body & Skin */}
            {activeTab === 'face' && (
              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-bold text-stone-300 uppercase tracking-wider mb-2">
                    Arquétipo de Corpo
                  </label>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {(['adventurer', 'warrior', 'mage', 'rogue'] as const).map((g) => (
                      <button
                        key={g}
                        onClick={() => setAppearance((prev) => ({ ...prev, gender: g }))}
                        className={`py-2 px-3 rounded-xl text-xs font-bold uppercase transition cursor-pointer border ${
                          appearance.gender === g
                            ? 'bg-amber-500 text-stone-950 border-amber-300'
                            : 'bg-stone-950 border-stone-800 text-stone-300 hover:border-stone-700'
                        }`}
                      >
                        {g === 'adventurer'
                          ? 'Aventureiro'
                          : g === 'warrior'
                          ? 'Guerreiro'
                          : g === 'mage'
                          ? 'Arquimago'
                          : 'Ladino'}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-stone-300 uppercase tracking-wider mb-2">
                    Tom de Pele
                  </label>
                  <div className="flex items-center gap-2 flex-wrap">
                    {COLOR_PALETTES.skins.map((color) => (
                      <button
                        key={color}
                        onClick={() => setAppearance((prev) => ({ ...prev, skinColor: color }))}
                        style={{ backgroundColor: color }}
                        className={`w-9 h-9 rounded-xl border-2 transition cursor-pointer transform hover:scale-110 ${
                          appearance.skinColor === color
                            ? 'border-amber-400 ring-2 ring-amber-400/50 scale-110'
                            : 'border-stone-700'
                        }`}
                      />
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-stone-300 uppercase tracking-wider mb-2">
                    Escala do Modelo ({appearance.scale || 1.0}x)
                  </label>
                  <input
                    type="range"
                    min="0.85"
                    max="1.2"
                    step="0.05"
                    value={appearance.scale || 1.0}
                    onChange={(e) =>
                      setAppearance((prev) => ({ ...prev, scale: parseFloat(e.target.value) }))
                    }
                    className="w-full accent-amber-500 cursor-pointer"
                  />
                </div>
              </div>
            )}

            {/* 3. Hair */}
            {activeTab === 'hair' && (
              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-bold text-stone-300 uppercase tracking-wider mb-2">
                    Estilo de Penteado
                  </label>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {(
                      [
                        { id: 'spiky', label: 'Espetado Anime' },
                        { id: 'short', label: 'Curto Clássico' },
                        { id: 'long', label: 'Longo Ondulado' },
                        { id: 'braids', label: 'Tranças Viking' },
                        { id: 'ponytail', label: 'Rabo de Cavalo' },
                        { id: 'helmet', label: 'Elmo de Batalha' },
                        { id: 'bald', label: 'Careca' },
                      ] as { id: HairStyleType; label: string }[]
                    ).map((h) => (
                      <button
                        key={h.id}
                        onClick={() => setAppearance((prev) => ({ ...prev, hairStyle: h.id }))}
                        className={`py-2 px-3 rounded-xl text-xs font-bold transition cursor-pointer border ${
                          appearance.hairStyle === h.id
                            ? 'bg-amber-500 text-stone-950 border-amber-300'
                            : 'bg-stone-950 border-stone-800 text-stone-300 hover:border-stone-700'
                        }`}
                      >
                        {h.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-stone-300 uppercase tracking-wider mb-2">
                    Cor do Cabelo
                  </label>
                  <div className="flex items-center gap-2 flex-wrap">
                    {COLOR_PALETTES.hairs.map((color) => (
                      <button
                        key={color}
                        onClick={() => setAppearance((prev) => ({ ...prev, hairColor: color }))}
                        style={{ backgroundColor: color }}
                        className={`w-9 h-9 rounded-xl border-2 transition cursor-pointer transform hover:scale-110 ${
                          appearance.hairColor === color
                            ? 'border-amber-400 ring-2 ring-amber-400/50 scale-110'
                            : 'border-stone-700'
                        }`}
                      />
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* 4. Armor & Outfit */}
            {activeTab === 'gear' && (
              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-bold text-stone-300 uppercase tracking-wider mb-2">
                    Tipo de Armadura
                  </label>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {(
                      [
                        { id: 'cloth', label: 'Túnica de Tecido' },
                        { id: 'leather', label: 'Couro Resistente' },
                        { id: 'chainmail', label: 'Cota de Malha' },
                        { id: 'iron_plate', label: 'Placas de Ferro' },
                        { id: 'dragon_armor', label: 'Armadura Dracônica' },
                      ] as { id: ArmorStyleType; label: string }[]
                    ).map((a) => (
                      <button
                        key={a.id}
                        onClick={() => setAppearance((prev) => ({ ...prev, armorStyle: a.id }))}
                        className={`py-2 px-3 rounded-xl text-xs font-bold transition cursor-pointer border ${
                          appearance.armorStyle === a.id
                            ? 'bg-amber-500 text-stone-950 border-amber-300'
                            : 'bg-stone-950 border-stone-800 text-stone-300 hover:border-stone-700'
                        }`}
                      >
                        {a.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-stone-300 uppercase tracking-wider mb-2">
                    Cor da Túnica / Peitoral
                  </label>
                  <div className="flex items-center gap-2 flex-wrap">
                    {COLOR_PALETTES.shirts.map((color) => (
                      <button
                        key={color}
                        onClick={() => setAppearance((prev) => ({ ...prev, shirtColor: color }))}
                        style={{ backgroundColor: color }}
                        className={`w-8 h-8 rounded-xl border-2 transition cursor-pointer transform hover:scale-110 ${
                          appearance.shirtColor === color
                            ? 'border-amber-400 ring-2 ring-amber-400/50 scale-110'
                            : 'border-stone-700'
                        }`}
                      />
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-stone-300 uppercase tracking-wider mb-2">
                    Cor das Calças / Perneiras
                  </label>
                  <div className="flex items-center gap-2 flex-wrap">
                    {COLOR_PALETTES.pants.map((color) => (
                      <button
                        key={color}
                        onClick={() => setAppearance((prev) => ({ ...prev, pantsColor: color }))}
                        style={{ backgroundColor: color }}
                        className={`w-8 h-8 rounded-xl border-2 transition cursor-pointer transform hover:scale-110 ${
                          appearance.pantsColor === color
                            ? 'border-amber-400 ring-2 ring-amber-400/50 scale-110'
                            : 'border-stone-700'
                        }`}
                      />
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* 5. Weapons & Accessories */}
            {activeTab === 'accessories' && (
              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-bold text-stone-300 uppercase tracking-wider mb-2">
                    Ferramenta / Arma Empunhada
                  </label>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {(
                      [
                        { id: 'pickaxe', label: '⛏️ Picareta' },
                        { id: 'axe', label: '🪓 Machado' },
                        { id: 'sword', label: '⚔️ Espada Longa' },
                        { id: 'staff', label: '🔮 Cajado Arcano' },
                        { id: 'fishing_rod', label: '🎣 Vara de Pesca' },
                        { id: 'none', label: 'Desarmado' },
                      ] as { id: HeldToolType; label: string }[]
                    ).map((t) => (
                      <button
                        key={t.id}
                        onClick={() => setAppearance((prev) => ({ ...prev, heldTool: t.id }))}
                        className={`py-2 px-3 rounded-xl text-xs font-bold transition cursor-pointer border ${
                          appearance.heldTool === t.id
                            ? 'bg-amber-500 text-stone-950 border-amber-300'
                            : 'bg-stone-950 border-stone-800 text-stone-300 hover:border-stone-700'
                        }`}
                      >
                        {t.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Cape Toggle & Color */}
                <div className="p-3 rounded-2xl bg-stone-950/60 border border-stone-800 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-stone-200">Capa de Herói</span>
                    <button
                      onClick={() => setAppearance((prev) => ({ ...prev, hasCape: !prev.hasCape }))}
                      className={`px-3 py-1 rounded-xl text-xs font-bold transition cursor-pointer ${
                        appearance.hasCape
                          ? 'bg-amber-500 text-stone-950'
                          : 'bg-stone-800 text-stone-400'
                      }`}
                    >
                      {appearance.hasCape ? 'Ativada' : 'Desativada'}
                    </button>
                  </div>
                  {appearance.hasCape && (
                    <div className="flex items-center gap-2 pt-2 flex-wrap">
                      {COLOR_PALETTES.capes.map((color) => (
                        <button
                          key={color}
                          onClick={() => setAppearance((prev) => ({ ...prev, capeColor: color }))}
                          style={{ backgroundColor: color }}
                          className={`w-7 h-7 rounded-lg border-2 transition cursor-pointer ${
                            appearance.capeColor === color
                              ? 'border-amber-400 ring-2 ring-amber-400/50 scale-110'
                              : 'border-stone-700'
                          }`}
                        />
                      ))}
                    </div>
                  )}
                </div>

                {/* Backpack Toggle */}
                <div className="p-3 rounded-2xl bg-stone-950/60 border border-stone-800 flex items-center justify-between">
                  <div>
                    <span className="text-xs font-bold text-stone-200 block">
                      Mochila de Aventureiro
                    </span>
                    <span className="text-[10px] text-stone-400">
                      Inclui saco de dormir para expedições
                    </span>
                  </div>
                  <button
                    onClick={() =>
                      setAppearance((prev) => ({ ...prev, hasBackpack: !prev.hasBackpack }))
                    }
                    className={`px-3 py-1 rounded-xl text-xs font-bold transition cursor-pointer ${
                      appearance.hasBackpack
                        ? 'bg-amber-500 text-stone-950'
                        : 'bg-stone-800 text-stone-400'
                    }`}
                  >
                    {appearance.hasBackpack ? 'Equipada' : 'Oculta'}
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Footer Save & Reset Bar */}
          <div className="p-4 border-t border-stone-800 bg-stone-950 flex items-center justify-between gap-3">
            <button
              onClick={() => setAppearance(DEFAULT_CHARACTER_APPEARANCE)}
              className="px-3 py-2 rounded-xl bg-stone-900 hover:bg-stone-800 border border-stone-700 text-xs font-semibold text-stone-300 flex items-center gap-1.5 transition cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Restaurar Padrão</span>
            </button>

            <button
              onClick={handleSave}
              className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 via-yellow-400 to-amber-500 hover:from-amber-400 hover:to-yellow-300 text-stone-950 text-xs font-black shadow-xl shadow-amber-950 flex items-center gap-2 transition active:scale-95 cursor-pointer"
            >
              <Check className="w-4 h-4" />
              <span>Salvar e Equipar 3D</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
