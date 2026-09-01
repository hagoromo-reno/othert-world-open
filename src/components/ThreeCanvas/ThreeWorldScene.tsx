import React, { useEffect, useRef, useState, useMemo, useCallback } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import {
  Compass,
  Crosshair,
  Sparkles,
  User,
  ZoomIn,
  ZoomOut,
  Route,
  Trees,
  Droplets,
  RefreshCw,
  Eye,
  Layers,
  Map as MapIcon,
  Maximize2,
  LocateFixed,
  Cuboid,
  Trash2,
  ShieldCheck,
} from 'lucide-react';
import { useGame } from '../../context/GameContext';
import { build3DCharacter, Character3DModel } from '../../utils/threeCharacterBuilder';
import { create3DResourceNode, create3DDungeonPortal, Node3DObject, Dungeon3DObject } from '../../utils/threeWorldObjects';
import { build3DDinosaur, Dinosaur3DModel, getDinoPhysicalRadius } from '../../utils/threeDinosaurBuilder';
import { dinoAssetManager } from '../../utils/dinosaurModelManager';
import { DEFAULT_CHARACTER_APPEARANCE } from '../../data/characterPresets';
import { BIOMES_INFO } from '../../data/gameData';
import { calculateCombatLevel, getDistanceMeters } from '../../utils/gameMath';
import { BiomeType, ConstructionPieceType, ResourceNode } from '../../types/game';
import { LiveDinosaur } from '../../types/dinosaur';
import { build3DMapTerrain, getTerrainElevationAt, METER_SCALE } from '../../utils/threeMapMeshGenerator';
import {
  fetchMapFeatures,
  detectTerrainAtCoordinates,
  generateRealMapTileCanvas,
} from '../../utils/osmMapService';
import { Map3DMeshGroup, MapFeatureSet } from '../../types/map3d';
import {
  CONSTRUCTION_BLOCK_SIZE_METERS,
  CONSTRUCTION_MAX_HEIGHT_BLOCKS,
  resolveFoundationTerrainLevel,
} from '../../utils/constructionSystem';
import { getDayNightState } from '../../utils/dayNightCycle';

interface ThreeWorldSceneProps {
  onOpenCustomizer: () => void;
  onSwitchToMap: () => void;
}

function getConstructionPieceDimensions(pieceType: ConstructionPieceType, rotation: 0 | 90 = 0) {
  const size = CONSTRUCTION_BLOCK_SIZE_METERS * METER_SCALE;
  if (pieceType === 'foundation') return { x: size * 0.98, y: size * 0.32, z: size * 0.98 };
  if (pieceType === 'pillar') return { x: size * 0.3, y: size * 0.98, z: size * 0.3 };
  if (pieceType === 'beam') {
    return rotation === 90
      ? { x: size * 0.28, y: size * 0.28, z: size * 0.98 }
      : { x: size * 0.98, y: size * 0.28, z: size * 0.28 };
  }
  return { x: size * 0.96, y: size * 0.96, z: size * 0.96 };
}

function create3DPlayerNameplate(name: string, level: number): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
    if (ctx.roundRect) ctx.roundRect(8, 8, 240, 48, 12);
    else ctx.rect(8, 8, 240, 48);
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#38bdf8';
    ctx.stroke();

    ctx.font = 'bold 20px sans-serif';
    ctx.fillStyle = '#f8fafc';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`${name} [Nv.${level}]`, 128, 32);
  }
  const texture = new THREE.CanvasTexture(canvas);
  const material = new THREE.SpriteMaterial({ map: texture, transparent: true });
  const sprite = new THREE.Sprite(material);
  sprite.scale.set(3.6, 0.9, 1);
  sprite.position.set(0, 3.2, 0);
  return sprite;
}

export const ThreeWorldScene: React.FC<ThreeWorldSceneProps> = ({
  onOpenCustomizer,
  onSwitchToMap,
}) => {
  const {
    user,
    nodes,
    dungeons,
    currentBiome,
    selectNode,
    selectDungeon,
    activeGatheringNode,
    startGathering,
    cancelGathering,
    dinos,
    selectDino,
    openDossier,
    activeCompanion,
    setIsCompanionModalOpen,
    isStealthActive,
    respawnInvisibilityRemaining,
    returnToGps,
    hasMovedVirtually,
    constructionBlocks,
    syncWorldFeatures,
    previewConstructionBlock,
    placeConstructionBlock,
    removeConstructionBlock,
    clearOwnConstruction,
    isPlayerSheltered,
    showToast,
    nearbyPlayers,
    selectedPlayer,
    selectPlayer,
    duelSession,
    attackInDuel,
    forfeitDuel,
  } = useGame();

  const containerRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const player3DRef = useRef<Character3DModel | null>(null);
  const otherPlayers3DMapRef = useRef<Map<string, { model: Character3DModel; targetX: number; targetZ: number; targetHeading: number; currentHeading: number; isMoving?: boolean; nameSprite: THREE.Sprite }>>(new Map());
  const nodes3DMapRef = useRef<Map<string, Node3DObject>>(new Map());
  const dungeons3DMapRef = useRef<Map<string, Dungeon3DObject>>(new Map());
  const dinos3DMapRef = useRef<Map<string, Dinosaur3DModel>>(new Map());
  const companion3DRef = useRef<Dinosaur3DModel | null>(null);
  const companionAuraRef = useRef<THREE.Mesh | null>(null);
  const particlesRef = useRef<THREE.Points | null>(null);
  const map3DMeshRef = useRef<Map3DMeshGroup | null>(null);
  const constructionMeshesRef = useRef<Map<string, THREE.Mesh>>(new Map());
  const constructionPreviewMeshRef = useRef<THREE.Mesh | null>(null);
  const hemisphereLightRef = useRef<THREE.HemisphereLight | null>(null);
  const directionalLightRef = useRef<THREE.DirectionalLight | null>(null);
  const floatingDamagesRef = useRef<Array<{ sprite: THREE.Sprite; initialY: number; createdAt: number }>>([]);

  const spawnDamageNumber = useCallback((x: number, y: number, z: number, amount: number, isTorpor: boolean = false) => {
    const scene = sceneRef.current;
    if (!scene) return;
    const canvas = document.createElement('canvas');
    canvas.width = 160;
    canvas.height = 80;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, 160, 80);
      ctx.font = '900 34px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      const text = isTorpor ? `+${amount} ⚡` : `-${amount}`;
      ctx.lineWidth = 6;
      ctx.strokeStyle = '#000000';
      ctx.strokeText(text, 80, 40);

      if (isTorpor) {
        ctx.fillStyle = '#c084fc';
      } else if (amount >= 50) {
        ctx.fillStyle = '#facc15';
      } else {
        ctx.fillStyle = '#ef4444';
      }
      ctx.fillText(text, 80, 40);
    }

    const texture = new THREE.CanvasTexture(canvas);
    texture.needsUpdate = true;
    const mat = new THREE.SpriteMaterial({
      map: texture,
      transparent: true,
      opacity: 1.0,
      depthTest: false,
    });
    const sprite = new THREE.Sprite(mat);
    sprite.scale.set(2.2, 1.1, 1.0);
    sprite.position.set(x + (Math.random() - 0.5) * 0.6, y, z + (Math.random() - 0.5) * 0.6);
    scene.add(sprite);
    floatingDamagesRef.current.push({
      sprite,
      initialY: y,
      createdAt: performance.now(),
    });
  }, []);


  // Map Feature Set State
  const [featureSet, setFeatureSet] = useState<MapFeatureSet | null>(null);
  const [isLoadingMap, setIsLoadingMap] = useState<boolean>(false);
  const [terrainInfo, setTerrainInfo] = useState<{
    terrain: string;
    name?: string;
    description: string;
  }>({
    terrain: 'wildland',
    description: 'Terreno Natural & Bioma da Região',
  });

  // Camera altitude state for HUD
  const [currentCameraDist, setCurrentCameraDist] = useState<number>(24);
  const [selectedNode, setSelectedNode] = useState<ResourceNode | null>(null);
  const [isBuildMode, setIsBuildMode] = useState(false);
  const [buildLevel, setBuildLevel] = useState(0);
  const [buildMaterial, setBuildMaterial] = useState<'wood' | 'stone'>('wood');
  const [buildPieceType, setBuildPieceType] = useState<ConstructionPieceType>('foundation');
  const [buildRotation, setBuildRotation] = useState<0 | 90>(0);
  const [constructionPreview, setConstructionPreview] = useState<ReturnType<typeof previewConstructionBlock> | null>(null);
  const [dayNightState, setDayNightState] = useState(() => getDayNightState(user?.location.lng || -46.6576));

  // Target centering animation state
  const isCenteringRef = useRef<boolean>(false);
  const centerStartTimeRef = useRef<number>(0);
  const centerStartCamPosRef = useRef<THREE.Vector3>(new THREE.Vector3());
  const centerStartTargetRef = useRef<THREE.Vector3>(new THREE.Vector3());
  const centerDestCamPosRef = useRef<THREE.Vector3>(new THREE.Vector3());
  const centerDestTargetRef = useRef<THREE.Vector3>(new THREE.Vector3(0, 1.2, 0));

  const userRef = useRef(user);
  userRef.current = user;

  // Map Anchor Coordinate System (objects are fixed to map, player moves across coordinates)
  const worldAnchorRef = useRef<{ lat: number; lng: number }>({
    lat: user?.location.lat || -23.5874,
    lng: user?.location.lng || -46.6576,
  });
  const playerTargetWorldPosRef = useRef<THREE.Vector3>(new THREE.Vector3(0, 0, 0));

  // Tracking motion
  const prevLocationRef = useRef<{ lat: number; lng: number }>({
    lat: user?.location.lat || -23.5874,
    lng: user?.location.lng || -46.6576,
  });
  const isMovingRef = useRef<boolean>(false);
  const targetHeadingRef = useRef<number>(0);
  const currentHeadingRef = useRef<number>(0);
  const lastMapFetchCoordRef = useRef<{ lat: number; lng: number }>({ lat: 0, lng: 0 });
  const mapFetchSeqRef = useRef<number>(0);

  // Pointer click detection to prevent clicking when dragging/orbiting
  const pointerDownPosRef = useRef<{ x: number; y: number; time: number } | null>(null);

  const combatLevel = useMemo(() => {
    return user?.skills ? calculateCombatLevel(user.skills) : 3;
  }, [user?.skills]);

  const biomeInfo = BIOMES_INFO[currentBiome] || BIOMES_INFO.primeval_forest;

  const getConstructionScenePosition = useCallback((piece: {
    lat: number;
    lng: number;
    gridX: number;
    gridZ: number;
    level: number;
    pieceType?: ConstructionPieceType;
    rotation?: 0 | 90;
  }) => {
    const anchorLat = worldAnchorRef.current.lat || user?.location.lat || piece.lat;
    const anchorLng = worldAnchorRef.current.lng || user?.location.lng || piece.lng;
    const x = (piece.lng - anchorLng) * 111320 * Math.cos((anchorLat * Math.PI) / 180) * METER_SCALE;
    const z = -(piece.lat - anchorLat) * 111000 * METER_SCALE;
    const type = piece.pieceType || 'block';
    const dimensions = getConstructionPieceDimensions(type, piece.rotation || 0);
    const sceneSize = CONSTRUCTION_BLOCK_SIZE_METERS * METER_SCALE;

    const anchors = constructionBlocks.filter((block) =>
      block.pieceType === 'foundation' || (block.level === 0 && block.pieceType === 'pillar')
    );
    const nearestAnchor = anchors
      .map((block) => ({ block, distance: Math.abs(block.gridX - piece.gridX) + Math.abs(block.gridZ - piece.gridZ) }))
      .filter(({ distance }) => distance <= 4)
      .sort((a, b) => a.distance - b.distance || a.block.placedAt - b.block.placedAt)[0]?.block;

    let alignmentY: number | null = null;
    if (nearestAnchor) {
      const component = new Set<string>([nearestAnchor.id]);
      const queue = [nearestAnchor];
      for (let cursor = 0; cursor < queue.length; cursor += 1) {
        const current = queue[cursor];
        anchors.forEach((candidate) => {
          if (component.has(candidate.id)) return;
          if (
            Math.abs(candidate.gridX - current.gridX) + Math.abs(candidate.gridZ - current.gridZ) === 1 &&
            Math.abs(candidate.level - current.level) <= 1
          ) {
            component.add(candidate.id);
            queue.push(candidate);
          }
        });
      }
      const foundationRoots = queue.filter((candidate) => candidate.pieceType === 'foundation');
      const rootCandidates = foundationRoots.length > 0 ? foundationRoots : queue;
      const root = rootCandidates.reduce((oldest, candidate) => candidate.placedAt < oldest.placedAt ? candidate : oldest);
      const rootX = (root.lng - anchorLng) * 111320 * Math.cos((anchorLat * Math.PI) / 180) * METER_SCALE;
      const rootZ = -(root.lat - anchorLat) * 111000 * METER_SCALE;
      alignmentY = getTerrainElevationAt(rootX, rootZ, currentBiome) + sceneSize * 0.08 - root.level * sceneSize;
    }
    if (alignmentY === null && (type === 'foundation' || (piece.level === 0 && type === 'pillar'))) {
      alignmentY = getTerrainElevationAt(x, z, currentBiome) + sceneSize * 0.08 - piece.level * sceneSize;
    }

    let y: number;
    if (type === 'foundation' && alignmentY !== null) {
      y = alignmentY + piece.level * sceneSize - dimensions.y / 2;
    } else if (type === 'pillar' && piece.level === 0 && alignmentY !== null) {
      y = alignmentY - dimensions.y / 2;
    } else if (piece.pieceType && alignmentY !== null) {
      y = alignmentY + (piece.level - 0.5) * sceneSize;
    } else {
      y = getTerrainElevationAt(x, z, currentBiome) + dimensions.y / 2;
    }
    return { x, y, z, dimensions };
  }, [constructionBlocks, currentBiome, user?.location.lat, user?.location.lng]);

  const getTerrainAwareConstructionPreview = useCallback((
    lat: number,
    lng: number,
    level: number,
    pieceType: ConstructionPieceType,
    rotation: 0 | 90
  ) => {
    const initial = previewConstructionBlock(lat, lng, level, pieceType, rotation);
    if (pieceType !== 'foundation') return initial;

    const adjacentFoundations = constructionBlocks.filter((block) =>
      block.pieceType === 'foundation' &&
      Math.abs(block.gridX - initial.gridX) + Math.abs(block.gridZ - initial.gridZ) === 1
    );
    if (adjacentFoundations.length === 0) return initial;

    const component = new Map(adjacentFoundations.map((block) => [block.id, block]));
    const queue = [...adjacentFoundations];
    for (let cursor = 0; cursor < queue.length; cursor += 1) {
      const current = queue[cursor];
      constructionBlocks.forEach((candidate) => {
        if (candidate.pieceType !== 'foundation' || component.has(candidate.id)) return;
        if (
          Math.abs(candidate.gridX - current.gridX) + Math.abs(candidate.gridZ - current.gridZ) === 1 &&
          Math.abs(candidate.level - current.level) <= 1
        ) {
          component.set(candidate.id, candidate);
          queue.push(candidate);
        }
      });
    }
    const root = queue.reduce((oldest, candidate) => candidate.placedAt < oldest.placedAt ? candidate : oldest);
    const anchorLat = worldAnchorRef.current.lat || user?.location.lat || lat;
    const anchorLng = worldAnchorRef.current.lng || user?.location.lng || lng;
    const toSceneXZ = (targetLat: number, targetLng: number) => ({
      x: (targetLng - anchorLng) * 111320 * Math.cos((anchorLat * Math.PI) / 180) * METER_SCALE,
      z: -(targetLat - anchorLat) * 111000 * METER_SCALE,
    });
    const rootPosition = toSceneXZ(root.lat, root.lng);
    const candidatePosition = toSceneXZ(initial.lat, initial.lng);
    const sceneSize = CONSTRUCTION_BLOCK_SIZE_METERS * METER_SCALE;
    const rootDatum = getTerrainElevationAt(rootPosition.x, rootPosition.z, currentBiome) +
      sceneSize * 0.08 - root.level * sceneSize;
    const candidateGround = getTerrainElevationAt(candidatePosition.x, candidatePosition.z, currentBiome) + sceneSize * 0.08;
    const resolution = resolveFoundationTerrainLevel(
      candidateGround / METER_SCALE,
      rootDatum / METER_SCALE,
      adjacentFoundations.map((foundation) => foundation.level)
    );
    if (!resolution.valid) return { ...initial, valid: false, reason: resolution.reason };

    const adjusted = previewConstructionBlock(lat, lng, resolution.level, pieceType, rotation);
    return resolution.level === level
      ? adjusted
      : { ...adjusted, reason: `Degrau automático: fundação ajustada para a camada ${resolution.level}.` };
  }, [constructionBlocks, currentBiome, previewConstructionBlock, user?.location.lat, user?.location.lng]);

  // Zoom Stage Info for HUD
  const zoomStageInfo = useMemo(() => {
    if (currentCameraDist <= 30) return { name: 'Visão Terceira Pessoa', sub: 'Modo Aventureiro', icon: '👤', mode: 'solo' };
    if (currentCameraDist <= 90) return { name: 'Visão Isométrica', sub: 'Modo Tático', icon: '⚔️', mode: 'tatico' };
    return { name: 'Visão Cartográfica', sub: 'Grande Mapa 3D', icon: '🗺️', mode: 'mapa' };
  }, [currentCameraDist]);

  // Center camera smoothly onto player's world position
  const handleCenterOnPlayer = useCallback((presetDistance?: number, presetAngleTopDown: boolean = false) => {
    if (!cameraRef.current || !controlsRef.current || !player3DRef.current) return;

    const camera = cameraRef.current;
    const controls = controlsRef.current;
    const playerPos = player3DRef.current.root.position;

    isCenteringRef.current = true;
    centerStartTimeRef.current = performance.now();
    centerStartCamPosRef.current.copy(camera.position);
    centerStartTargetRef.current.copy(controls.target);

    centerDestTargetRef.current.set(playerPos.x, 1.2, playerPos.z);

    const dist = presetDistance || Math.max(14, controls.getDistance());
    if (presetAngleTopDown) {
      // Top down bird's eye view
      centerDestCamPosRef.current.set(playerPos.x, dist * 0.95, playerPos.z + dist * 0.3);
    } else {
      // 45 degree isometric perspective
      centerDestCamPosRef.current.set(playerPos.x, dist * 0.7, playerPos.z + dist * 0.7);
    }
  }, []);

  // Preset zoom buttons
  const handleSetZoomPreset = (mode: 'solo' | 'tatico' | 'mapa') => {
    if (mode === 'solo') {
      handleCenterOnPlayer(18, false);
    } else if (mode === 'tatico') {
      handleCenterOnPlayer(65, false);
    } else {
      handleCenterOnPlayer(180, true);
    }
  };

  // Zoom in / out increment buttons
  const handleZoomDelta = (delta: number) => {
    if (!controlsRef.current || !cameraRef.current) return;
    const controls = controlsRef.current;
    const camera = cameraRef.current;

    const dir = new THREE.Vector3().subVectors(camera.position, controls.target);
    const currDist = dir.length();
    const newDist = Math.max(controls.minDistance, Math.min(controls.maxDistance, currDist + delta));
    dir.normalize().multiplyScalar(newDist);
    camera.position.copy(controls.target).add(dir);
    controls.update();
  };

  // Reset North alignment
  const handleResetNorth = () => {
    if (!cameraRef.current || !controlsRef.current) return;
    const controls = controlsRef.current;
    const camera = cameraRef.current;
    const dist = controls.getDistance();
    const currentY = camera.position.y - controls.target.y;
    const horizDist = Math.sqrt(Math.max(0.1, dist * dist - currentY * currentY));

    camera.position.set(
      controls.target.x,
      controls.target.y + currentY,
      controls.target.z + horizDist
    );
    controls.update();
  };

  // Initialize Three.js Scene & OrbitControls
  useEffect(() => {
    if (!containerRef.current) return;
    const width = containerRef.current.clientWidth;
    const height = containerRef.current.clientHeight;

    // 1. Scene & Background
    const scene = new THREE.Scene();
    sceneRef.current = scene;

    const fogColor = new THREE.Color(
      currentBiome === 'volcanic_crags'
        ? 0x181210
        : currentBiome === 'tundra_peaks'
        ? 0x0e1a26
        : currentBiome === 'ancient_ruins'
        ? 0x161022
        : 0x0c1812
    );
    scene.background = fogColor;
    scene.fog = new THREE.FogExp2(fogColor, 0.008);

    // 2. Camera
    const camera = new THREE.PerspectiveCamera(45, width / height, 0.5, 900);
    camera.position.set(0, 16, 20);
    cameraRef.current = camera;

    // 3. Renderer with high performance shadows
    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    rendererRef.current = renderer;

    containerRef.current.innerHTML = '';
    containerRef.current.appendChild(renderer.domElement);

    // 4. OrbitControls for smooth 360° rotation, panning and zooming
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.minDistance = 6;
    controls.maxDistance = 280;
    controls.maxPolarAngle = Math.PI / 2 - 0.08; // Strictly prevent going below ground
    controls.minPolarAngle = 0.08; // Bird's-eye top down
    controls.target.set(0, 1.2, 0);
    controls.enablePan = true;
    controls.panSpeed = 1.0;
    controls.rotateSpeed = 0.8;
    controls.zoomSpeed = 1.2;
    controls.screenSpacePanning = true;
    controlsRef.current = controls;

    // Preload Animated Dinosaur FBX Models into memory cache
    dinoAssetManager.preloadAll().catch((err) => {
      console.warn('[ThreeWorldScene] Dino animated models preload notice:', err);
    });

    // 5. Lighting
    const hemiLight = new THREE.HemisphereLight(0xffffff, 0x334155, 0.95);
    scene.add(hemiLight);
    hemisphereLightRef.current = hemiLight;

    const dirLight = new THREE.DirectionalLight(0xffedd5, 1.4);
    dirLight.position.set(40, 90, 40);
    dirLight.castShadow = true;
    dirLight.shadow.mapSize.width = 1024;
    dirLight.shadow.mapSize.height = 1024;
    dirLight.shadow.camera.near = 0.5;
    dirLight.shadow.camera.far = 280;
    dirLight.shadow.camera.left = -80;
    dirLight.shadow.camera.right = 80;
    dirLight.shadow.camera.top = 80;
    dirLight.shadow.camera.bottom = -80;
    scene.add(dirLight);
    directionalLightRef.current = dirLight;

    // 6. Character 3D Instance
    const initialAppearance = user?.appearance || DEFAULT_CHARACTER_APPEARANCE;
    const player3D = build3DCharacter(initialAppearance);
    player3D.root.scale.set(2.2, 2.2, 2.2); // Majestic larger scale as requested
    scene.add(player3D.root);
    player3DRef.current = player3D;

    // 7. Atmospheric Biome Floating Spores / Embers
    const particleCount = 140;
    const particleGeo = new THREE.BufferGeometry();
    const positions = new Float32Array(particleCount * 3);
    for (let i = 0; i < particleCount * 3; i += 3) {
      positions[i] = (Math.random() - 0.5) * 160;
      positions[i + 1] = Math.random() * 25 + 0.5;
      positions[i + 2] = (Math.random() - 0.5) * 160;
    }
    particleGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const particleMat = new THREE.PointsMaterial({
      color: currentBiome === 'volcanic_crags' ? 0xf97316 : 0x86efac,
      size: 0.4,
      transparent: true,
      opacity: 0.6,
    });
    const particles = new THREE.Points(particleGeo, particleMat);
    scene.add(particles);
    particlesRef.current = particles;

    // 8. Animation & Render Loop with high-precision timestamp
    let animationFrameId: number;
    let lastTime = performance.now();
    const startTime = performance.now();
    let lastHudUpdate = 0;

    const animateLoop = (currentTime: number) => {
      animationFrameId = requestAnimationFrame(animateLoop);
      const delta = Math.min((currentTime - lastTime) / 1000, 0.1);
      lastTime = currentTime;
      const time = (currentTime - startTime) / 1000;

      // Smooth centering animation
      if (isCenteringRef.current) {
        const elapsed = (performance.now() - centerStartTimeRef.current) / 450;
        if (elapsed >= 1.0) {
          isCenteringRef.current = false;
          camera.position.copy(centerDestCamPosRef.current);
          controls.target.copy(centerDestTargetRef.current);
        } else {
          // Smooth easeOutCubic
          const t = 1 - Math.pow(1 - elapsed, 3);
          camera.position.lerpVectors(centerStartCamPosRef.current, centerDestCamPosRef.current, t);
          controls.target.lerpVectors(centerStartTargetRef.current, centerDestTargetRef.current, t);
        }
      }

      // Update Controls
      controls.update();

      // Dynamic Fog Clearing on Zoom Out: clear fog completely when zoomed out to see full map
      const currentDist = controls.getDistance();
      const normZoom = Math.min(1, Math.max(0, (currentDist - 12) / 220));
      if (scene.fog instanceof THREE.FogExp2) {
        scene.fog.density = THREE.MathUtils.lerp(0.008, 0.0004, normZoom);
      }

      // Throttle HUD distance update (every 100ms)
      if (time - lastHudUpdate > 0.1) {
        lastHudUpdate = time;
        setCurrentCameraDist(Math.round(currentDist));
      }

      // Animate player model & smooth coordinate travel
      if (player3DRef.current) {
        const pRoot = player3DRef.current.root;
        const prevX = pRoot.position.x;
        const prevZ = pRoot.position.z;

        // Smoothly glide character to real GPS / D-Pad world coordinate position
        pRoot.position.x = THREE.MathUtils.lerp(pRoot.position.x, playerTargetWorldPosRef.current.x, 0.22);
        pRoot.position.z = THREE.MathUtils.lerp(pRoot.position.z, playerTargetWorldPosRef.current.z, 0.22);
        
        // Anchor player firmly on terrain elevation
        const playerTerrainY = getTerrainElevationAt(pRoot.position.x, pRoot.position.z, currentBiome);
        pRoot.position.y = playerTerrainY;

        const walkDelta = Math.hypot(pRoot.position.x - prevX, pRoot.position.z - prevZ);
        const isWalking = walkDelta > 0.003 || isMovingRef.current;

        player3DRef.current.animate(
          delta,
          isWalking,
          Boolean(activeGatheringNode)
        );

        // Smooth character rotation towards target heading (shortest angle interpolation)
        let angleDiff = (targetHeadingRef.current - currentHeadingRef.current) % (Math.PI * 2);
        if (angleDiff > Math.PI) angleDiff -= Math.PI * 2;
        if (angleDiff < -Math.PI) angleDiff += Math.PI * 2;
        currentHeadingRef.current += angleDiff * 0.22;
        pRoot.rotation.y = currentHeadingRef.current;

        // Smooth dynamic camera tracking: follow player across coordinates
        if (!isCenteringRef.current && isWalking) {
          const dx = pRoot.position.x - controls.target.x;
          const dz = pRoot.position.z - controls.target.z;
          if (Math.abs(dx) > 0.0001 || Math.abs(dz) > 0.0001) {
            controls.target.x += dx * 0.15;
            controls.target.z += dz * 0.15;
            camera.position.x += dx * 0.15;
            camera.position.z += dz * 0.15;
          }
        }
      }

      // STRICT Ground Collision: Prevent camera from ever dipping below the 3D ground plane
      const camGroundElev = getTerrainElevationAt(camera.position.x, camera.position.z, currentBiome);
      const minCameraAltitude = camGroundElev + 1.25;
      if (camera.position.y < minCameraAltitude) {
        camera.position.y = minCameraAltitude;
      }
      if (controls.target.y < camGroundElev + 0.4) {
        controls.target.y = camGroundElev + 0.8;
      }

      // Animate 3D Other Players (Multiplayer Locomotion & Heading)
      otherPlayers3DMapRef.current.forEach((entry) => {
        const pRoot = entry.model.root;
        const prevX = pRoot.position.x;
        const prevZ = pRoot.position.z;
        pRoot.position.x = THREE.MathUtils.lerp(pRoot.position.x, entry.targetX, 0.22);
        pRoot.position.z = THREE.MathUtils.lerp(pRoot.position.z, entry.targetZ, 0.22);
        const y = getTerrainElevationAt(pRoot.position.x, pRoot.position.z, currentBiome);
        pRoot.position.y = y;

        // Keep overhead nameplate centered
        entry.nameSprite.position.set(pRoot.position.x, y + 3.2, pRoot.position.z);

        const walkDelta = Math.hypot(pRoot.position.x - prevX, pRoot.position.z - prevZ);
        const isWalking = walkDelta > 0.002 || Boolean(entry.isMoving);
        entry.model.animate(delta, isWalking, false);

        let diff = (entry.targetHeading - entry.currentHeading) % (Math.PI * 2);
        if (diff > Math.PI) diff -= Math.PI * 2;
        if (diff < -Math.PI) diff += Math.PI * 2;
        entry.currentHeading += diff * 0.22;
        pRoot.rotation.y = entry.currentHeading;
      });

      // Animate 3D Reconstructed Map (Water Ripples, Plant Sway)
      if (map3DMeshRef.current) {
        map3DMeshRef.current.animate(time);
      }

      // Animate 3D Nodes
      nodes3DMapRef.current.forEach((obj) => {
        const isGatheringThis = activeGatheringNode?.id === obj.node.id;
        obj.animate(time, isGatheringThis);
      });

      // Animate Dungeons
      dungeons3DMapRef.current.forEach((obj) => {
        obj.animate(time);
      });

      // Animate 3D Dinosaurs (Locomotion, Tail Wag, Roar, Wing Flap)
      dinos3DMapRef.current.forEach((dino3D) => {
        dino3D.animate(time, delta, currentBiome);
      });



      // Animate Active Companion (Locomotion, Harvest Stance, Hologram Aura)
      if (companion3DRef.current) {
        companion3DRef.current.animate(time, delta, currentBiome);
        if (companionAuraRef.current) {
          const pulse = 1.0 + Math.sin(time * 3.5) * 0.12;
          companionAuraRef.current.scale.set(pulse, pulse, pulse);
          (companionAuraRef.current.material as THREE.MeshBasicMaterial).opacity = 0.55 + Math.sin(time * 3.0) * 0.2;
        }
      }

      // Animate particles

      if (particlesRef.current) {
        const pos = particlesRef.current.geometry.attributes.position.array as Float32Array;
        for (let i = 1; i < pos.length; i += 3) {
          pos[i] += Math.sin(time + pos[i - 1]) * 0.012;
        }
        particlesRef.current.geometry.attributes.position.needsUpdate = true;
      }

      // Animate 3D Floating Damage Numbers
      const nowMs = performance.now();
      for (let i = floatingDamagesRef.current.length - 1; i >= 0; i--) {
        const item = floatingDamagesRef.current[i];
        const elapsed = (nowMs - item.createdAt) / 1000;
        if (elapsed >= 1.25) {
          scene.remove(item.sprite);
          item.sprite.material.map?.dispose();
          item.sprite.material.dispose();
          floatingDamagesRef.current.splice(i, 1);
        } else {
          item.sprite.position.y = item.initialY + elapsed * 1.8;
          if (elapsed > 0.55) {
            item.sprite.material.opacity = Math.max(0, 1 - (elapsed - 0.55) / 0.7);
          }
        }
      }

      renderer.render(scene, camera);
    };

    animateLoop(performance.now());

    // Resize Handler
    const handleResize = () => {
      if (!containerRef.current || !rendererRef.current || !cameraRef.current) return;
      const w = containerRef.current.clientWidth;
      const h = containerRef.current.clientHeight;
      cameraRef.current.aspect = w / h;
      cameraRef.current.updateProjectionMatrix();
      rendererRef.current.setSize(w, h);
    };

    // Reset frame timestamp and snap objects when returning from inactive background tab
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        lastTime = performance.now();
        if (player3DRef.current) {
          player3DRef.current.root.position.x = playerTargetWorldPosRef.current.x;
          player3DRef.current.root.position.z = playerTargetWorldPosRef.current.z;
        }
        otherPlayers3DMapRef.current.forEach((entry) => {
          entry.model.root.position.x = entry.targetX;
          entry.model.root.position.z = entry.targetZ;
        });
        dinos3DMapRef.current.forEach((dino3D) => {
          dino3D.group.position.copy(dino3D.targetPos);
        });
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    window.addEventListener('resize', handleResize);

    return () => {
      cancelAnimationFrame(animationFrameId);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('resize', handleResize);
      controls.dispose();
      if (map3DMeshRef.current) {
        map3DMeshRef.current.dispose();
      }
      otherPlayers3DMapRef.current.forEach((entry) => {
        scene.remove(entry.model.root);
        scene.remove(entry.nameSprite);
      });
      otherPlayers3DMapRef.current.clear();
      renderer.dispose();
      scene.clear();
    };
  }, []);

  // Real-time light cycle based on the approximate local time at the map longitude.
  useEffect(() => {
    const updateClock = () => setDayNightState(getDayNightState(user?.location.lng || -46.6576));
    updateClock();
    const timer = window.setInterval(updateClock, 30000);
    return () => window.clearInterval(timer);
  }, [user?.location.lng]);

  useEffect(() => {
    const scene = sceneRef.current;
    const hemi = hemisphereLightRef.current;
    const directional = directionalLightRef.current;
    if (!scene || !hemi || !directional) return;

    const daylight = dayNightState.daylight;
    const nightColor = new THREE.Color(0x07111d);
    const dayColor = new THREE.Color(0x789087);
    const duskColor = new THREE.Color(0x6b514d);
    const background = nightColor.clone().lerp(dayColor, daylight);
    if (dayNightState.phase === 'dusk' || dayNightState.phase === 'dawn') {
      background.lerp(duskColor, 0.22);
    }
    scene.background = background;
    if (scene.fog instanceof THREE.FogExp2) scene.fog.color.copy(background);

    hemi.intensity = THREE.MathUtils.lerp(0.28, 1.05, daylight);
    hemi.color.set(dayNightState.phase === 'dusk' ? 0xffc6a3 : daylight < 0.3 ? 0x8aa9d6 : 0xffffff);
    hemi.groundColor.set(daylight < 0.3 ? 0x111827 : 0x334b3c);
    directional.intensity = THREE.MathUtils.lerp(0.22, 1.45, daylight);
    directional.color.set(dayNightState.phase === 'dusk' || dayNightState.phase === 'dawn' ? 0xffb074 : daylight < 0.3 ? 0x9bbcff : 0xffedd5);
  }, [dayNightState]);

  // Update Appearance when user profile changes
  useEffect(() => {
    if (!player3DRef.current) return;
    const app = user?.appearance || DEFAULT_CHARACTER_APPEARANCE;
    player3DRef.current.updateAppearance(app);
  }, [user?.appearance]);

  // Visual Cloaking & Translucency for Stealth and Post-Death Invisibility
  useEffect(() => {
    if (!player3DRef.current) return;
    const isCloaked = isStealthActive || (respawnInvisibilityRemaining > 0);
    const targetOpacity = isCloaked ? 0.35 : 1.0;

    player3DRef.current.root.traverse((child) => {
      if (child instanceof THREE.Mesh && child.material) {
        const mats = Array.isArray(child.material) ? child.material : [child.material];
        mats.forEach((m) => {
          if (m instanceof THREE.MeshStandardMaterial || m instanceof THREE.MeshBasicMaterial) {
            m.transparent = isCloaked;
            m.opacity = targetOpacity;
            m.needsUpdate = true;
          }
        });
      }
    });
  }, [isStealthActive, respawnInvisibilityRemaining]);

  // Load and Reconstruct the 3D Map Terrain & Roads based on real coordinates
  const loadMapReconstruction = useCallback(
    async (lat: number, lng: number, force: boolean = false) => {
      if (!sceneRef.current) return;

      const distMoved = getDistanceMeters(
        lastMapFetchCoordRef.current.lat,
        lastMapFetchCoordRef.current.lng,
        lat,
        lng
      );

      // Reconstruct map only on large movement (> 350m) or initial/force reload
      if (!force && lastMapFetchCoordRef.current.lat !== 0 && distMoved < 350) {
        return;
      }

      const currentSeq = ++mapFetchSeqRef.current;

      // Only show full loading overlay on initial mount when scene has no terrain yet
      if (!map3DMeshRef.current) {
        setIsLoadingMap(true);
      }
      lastMapFetchCoordRef.current = { lat, lng };

      try {
        // Fetch real OSM vector features (roads, buildings, parks, water)
        const features = await fetchMapFeatures(lat, lng, 480, currentBiome);
        
        // Discard stale out-of-order map response if another fetch was initiated in the meantime
        if (currentSeq !== mapFetchSeqRef.current) {
          return;
        }

        syncWorldFeatures(features);
        setFeatureSet(features);

        const previousAnchor = { ...worldAnchorRef.current };
        const anchorLat = features.centerLat;
        const anchorLng = features.centerLng;
        worldAnchorRef.current = { lat: anchorLat, lng: anchorLng };

        // Seamless origin rebasing: use live userRef so updating anchor does NOT cause character rubberbanding or rollback!
        const currentUser = userRef.current;
        if (
          currentUser &&
          previousAnchor.lat !== 0 &&
          previousAnchor.lng !== 0 &&
          (previousAnchor.lat !== anchorLat || previousAnchor.lng !== anchorLng) &&
          player3DRef.current &&
          cameraRef.current &&
          controlsRef.current
        ) {
          const rad = Math.PI / 180;
          const oldX = (currentUser.location.lng - previousAnchor.lng) * 111320 * Math.cos(previousAnchor.lat * rad) * METER_SCALE;
          const oldZ = -(currentUser.location.lat - previousAnchor.lat) * 111000 * METER_SCALE;
          const newX = (currentUser.location.lng - anchorLng) * 111320 * Math.cos(anchorLat * rad) * METER_SCALE;
          const newZ = -(currentUser.location.lat - anchorLat) * 111000 * METER_SCALE;
          const dx = newX - oldX;
          const dz = newZ - oldZ;

          player3DRef.current.root.position.x += dx;
          player3DRef.current.root.position.z += dz;
          playerTargetWorldPosRef.current.x = newX;
          playerTargetWorldPosRef.current.z = newZ;
          cameraRef.current.position.x += dx;
          cameraRef.current.position.z += dz;
          controlsRef.current.target.x += dx;
          controlsRef.current.target.z += dz;

          // Rebase all 3D dinosaurs so their visual positions do not jump when map anchor shifts
          dinos3DMapRef.current.forEach((dino3D) => {
            dino3D.rebase(dx, dz);
          });
          if (companion3DRef.current) {
            companion3DRef.current.rebase(dx, dz);
          }
        }

        // Build stylized 3D Meshes for Terrain, Extruded Buildings, Roads, Water & Foliage
        if (sceneRef.current) {
          const oldMesh = map3DMeshRef.current;

          const map3DGroup = build3DMapTerrain(features, anchorLat, anchorLng, currentBiome);
          
          if (currentSeq !== mapFetchSeqRef.current) {
            map3DGroup.dispose();
            return;
          }

          sceneRef.current.add(map3DGroup.group);
          map3DMeshRef.current = map3DGroup;

          if (oldMesh) {
            sceneRef.current.remove(oldMesh.group);
            oldMesh.dispose();
          }

          // Calculate exact physical width of the 3D ground plane in meters (2400m span)
          const planePhysicalSpan = Math.max(features.radiusMeters * 5.0, 2400);

          // Asynchronously render procedural RPG ground texture with exact meter-alignment mapping centered at anchor coordinates
          generateRealMapTileCanvas(anchorLat, anchorLng, planePhysicalSpan, currentBiome, features).then((tileCanvas) => {
            if (currentSeq === mapFetchSeqRef.current && map3DMeshRef.current) {
              map3DMeshRef.current.updateGroundTexture(tileCanvas);
            }
          });
        }

        // Detect initial terrain under player
        const tInfo = detectTerrainAtCoordinates(lat, lng, features);
        setTerrainInfo(tInfo);
      } catch (err) {
        console.error('Failed to reconstruct 3D map:', err);
      } finally {
        if (currentSeq === mapFetchSeqRef.current) {
          setIsLoadingMap(false);
        }
      }
    },
    [currentBiome, syncWorldFeatures]
  );

  // Initial and coordinate-triggered 3D Map Reconstruction
  useEffect(() => {
    if (!user) return;
    loadMapReconstruction(user.location.lat, user.location.lng);
  }, [user?.location.lat, user?.location.lng, loadMapReconstruction]);

  // Update Player World Coordinate Position & Heading when Location Changes
  useEffect(() => {
    if (!user) return;
    const rad = Math.PI / 180;
    const anchorLat = worldAnchorRef.current.lat || user.location.lat;
    const anchorLng = worldAnchorRef.current.lng || user.location.lng;

    const dLngMeters = (user.location.lng - anchorLng) * 111320 * Math.cos(anchorLat * rad);
    const dLatMeters = (user.location.lat - anchorLat) * 111000;

    const targetX = dLngMeters * METER_SCALE;
    const targetZ = -dLatMeters * METER_SCALE;
    playerTargetWorldPosRef.current.set(targetX, 0, targetZ);

    const prev = prevLocationRef.current;
    const dLat = user.location.lat - prev.lat;
    const dLng = user.location.lng - prev.lng;

    if (Math.abs(dLat) > 0.0000005 || Math.abs(dLng) > 0.0000005) {
      isMovingRef.current = true;
      
      // Calculate delta in 3D world space (where -Z is North, +Z is South, +X is East, -X is West)
      const dxMeters = dLng * 111320 * Math.cos(anchorLat * rad);
      const dzMeters = -dLat * 111000;
      
      // Character default forward facing vector is +Z, so heading angle is Math.atan2(dx, dz)
      const angle = Math.atan2(dxMeters, dzMeters);
      targetHeadingRef.current = angle;

      // Update current terrain detection
      if (featureSet) {
        const currentT = detectTerrainAtCoordinates(user.location.lat, user.location.lng, featureSet);
        setTerrainInfo(currentT);
      }

      const timer = setTimeout(() => {
        isMovingRef.current = false;
      }, 350);

      prevLocationRef.current = { lat: user.location.lat, lng: user.location.lng };
      return () => clearTimeout(timer);
    }
  }, [user?.location.lat, user?.location.lng, featureSet]);

  // Render persistent magnetic construction blocks in the shared world coordinate system.
  useEffect(() => {
    if (!sceneRef.current || !user) return;
    const scene = sceneRef.current;
    const meshes = constructionMeshesRef.current;
    const activeIds = new Set(constructionBlocks.map((block) => block.id));

    meshes.forEach((mesh, id) => {
      if (!activeIds.has(id)) {
        scene.remove(mesh);
        mesh.geometry.dispose();
        (mesh.material as THREE.Material).dispose();
        meshes.delete(id);
      }
    });

    constructionBlocks.forEach((block) => {
      const transform = getConstructionScenePosition(block);
      let mesh = meshes.get(block.id);
      if (!mesh) {
        const geometry = new THREE.BoxGeometry(transform.dimensions.x, transform.dimensions.y, transform.dimensions.z);
        const material = new THREE.MeshStandardMaterial({
          color: block.material === 'stone' ? 0x78716c : 0x8b5a2b,
          roughness: 0.88,
          metalness: 0.02,
        });
        mesh = new THREE.Mesh(geometry, material);
        mesh.name = `construction_${block.id}`;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        scene.add(mesh);
        meshes.set(block.id, mesh);
      }
      mesh.position.set(transform.x, transform.y, transform.z);
    });
  }, [constructionBlocks, featureSet, getConstructionScenePosition, user]);

  // Semi-transparent placement placeholder: green when valid, red when blocked.
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene || !user || !isBuildMode || !constructionPreview) {
      if (scene && constructionPreviewMeshRef.current) {
        scene.remove(constructionPreviewMeshRef.current);
        constructionPreviewMeshRef.current.geometry.dispose();
        (constructionPreviewMeshRef.current.material as THREE.Material).dispose();
        constructionPreviewMeshRef.current = null;
      }
      return;
    }

    const transform = getConstructionScenePosition(constructionPreview);
    const geometryKey = `${constructionPreview.pieceType}:${constructionPreview.rotation}`;
    let previewMesh = constructionPreviewMeshRef.current;
    if (!previewMesh) {
      previewMesh = new THREE.Mesh(
        new THREE.BoxGeometry(transform.dimensions.x, transform.dimensions.y, transform.dimensions.z),
        new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.48, depthWrite: false })
      );
      previewMesh.userData.geometryKey = geometryKey;
      previewMesh.name = 'construction_preview';
      previewMesh.renderOrder = 20;
      scene.add(previewMesh);
      constructionPreviewMeshRef.current = previewMesh;
    } else if (previewMesh.userData.geometryKey !== geometryKey) {
      previewMesh.geometry.dispose();
      previewMesh.geometry = new THREE.BoxGeometry(transform.dimensions.x, transform.dimensions.y, transform.dimensions.z);
      previewMesh.userData.geometryKey = geometryKey;
    }

    previewMesh.position.set(transform.x, transform.y, transform.z);
    const material = previewMesh.material as THREE.MeshBasicMaterial;
    material.color.set(constructionPreview.valid ? 0x34d399 : 0xef4444);
    material.opacity = constructionPreview.valid ? 0.46 : 0.58;
    material.needsUpdate = true;
  }, [constructionPreview, isBuildMode, getConstructionScenePosition, user]);

  // Sync and Position 3D Resource Nodes & Dungeons fixed to the Map Coordinates
  useEffect(() => {
    if (!sceneRef.current || !user) return;
    const scene = sceneRef.current;
    const currentNodesMap = nodes3DMapRef.current;
    const currentDungMap = dungeons3DMapRef.current;

    const rad = Math.PI / 180;
    const anchorLat = worldAnchorRef.current.lat || user.location.lat;
    const anchorLng = worldAnchorRef.current.lng || user.location.lng;
    const playerLat = user.location.lat;
    const playerLng = user.location.lng;

    const activeNodeIds = new Set(nodes.map((n) => n.id));

    // Remove old
    currentNodesMap.forEach((obj, id) => {
      if (!activeNodeIds.has(id)) {
        scene.remove(obj.group);
        obj.dispose();
        currentNodesMap.delete(id);
      }
    });

    // Add or position existing at fixed map coordinates relative to map center
    nodes.forEach((node) => {
      const dLngMeters = (node.lng - anchorLng) * 111320 * Math.cos(anchorLat * rad);
      const dLatMeters = (node.lat - anchorLat) * 111000;

      const posX = dLngMeters * METER_SCALE;
      const posZ = -dLatMeters * METER_SCALE;

      const dist = getDistanceMeters(playerLat, playerLng, node.lat, node.lng);
      const isWithinRange = dist <= 75;

      let nodeObj = currentNodesMap.get(node.id);
      if (!nodeObj) {
        nodeObj = create3DResourceNode(node, currentBiome);
        scene.add(nodeObj.group);
        currentNodesMap.set(node.id, nodeObj);
      }

      nodeObj.group.position.set(posX, getTerrainElevationAt(posX, posZ, currentBiome), posZ);
      nodeObj.rangeCircle.visible = isWithinRange;
    });

    // Update Dungeons at fixed map coordinates relative to map center
    const activeDungIds = new Set(dungeons.map((d) => d.id));
    currentDungMap.forEach((obj, id) => {
      if (!activeDungIds.has(id)) {
        scene.remove(obj.group);
        obj.dispose();
        currentDungMap.delete(id);
      }
    });

    dungeons.forEach((dung) => {
      const dLngMeters = (dung.lng - anchorLng) * 111320 * Math.cos(anchorLat * rad);
      const dLatMeters = (dung.lat - anchorLat) * 111000;

      const posX = dLngMeters * METER_SCALE;
      const posZ = -dLatMeters * METER_SCALE;

      let dungObj = currentDungMap.get(dung.id);
      if (!dungObj) {
        dungObj = create3DDungeonPortal(dung);
        scene.add(dungObj.group);
        currentDungMap.set(dung.id, dungObj);
      }

      dungObj.group.position.set(posX, getTerrainElevationAt(posX, posZ, currentBiome), posZ);
    });
  }, [nodes, dungeons, user?.location.lat, user?.location.lng, currentBiome]);

  // Synchronize 3D Dinosaurs & Active Companion (100% ISOLATED from client player movement)
  useEffect(() => {
    if (!sceneRef.current) return;
    const scene = sceneRef.current;
    const rad = Math.PI / 180;
    const anchorLat = worldAnchorRef.current.lat || userRef.current?.location.lat || -23.5874;
    const anchorLng = worldAnchorRef.current.lng || userRef.current?.location.lng || -46.6576;

    // Synchronize 3D Dinosaurs at real-time GPS coordinates
    const currentDinoMap = dinos3DMapRef.current;
    const safeDinos = Array.isArray(dinos) ? dinos : [];
    const activeDinoIds = new Set(safeDinos.map((d) => d.id));

    // Remove despawned / dead dinos
    currentDinoMap.forEach((obj, id) => {
      if (!activeDinoIds.has(id)) {
        scene.remove(obj.group);
        obj.dispose();
        currentDinoMap.delete(id);
      }
    });

    // Add or update live dinosaurs
    safeDinos.forEach((dino) => {
      const dLngMeters = (dino.lng - anchorLng) * 111320 * Math.cos(anchorLat * rad);
      const dLatMeters = (dino.lat - anchorLat) * 111000;

      const posX = dLngMeters * METER_SCALE;
      const posZ = -dLatMeters * METER_SCALE;
      const elev = getTerrainElevationAt(posX, posZ, currentBiome) + (dino.altitude || 0);

      let dino3D = currentDinoMap.get(dino.id);
      if (!dino3D) {
        dino3D = build3DDinosaur(dino);
        dino3D.group.position.set(posX, elev + dino3D.kinematics.groundOffset, posZ);
        dino3D.targetPos.set(posX, elev + dino3D.kinematics.groundOffset, posZ);
        dino3D.targetRotY = Math.atan2(Math.cos(dino.heading), -Math.sin(dino.heading));
        dino3D.group.rotation.y = dino3D.targetRotY;
        scene.add(dino3D.group);
        currentDinoMap.set(dino.id, dino3D);
      } else {
        const prevHp = dino3D.dino.hp;
        const prevTorpor = dino3D.dino.torpor;

        if (dino.hp < prevHp) {
          const dmg = prevHp - dino.hp;
          spawnDamageNumber(posX, elev + 2.4, posZ, dmg, false);
          dino3D.flashHit(false);
        } else if (dino.lastDamageTaken && dino.lastDamageTaken > 0) {
          spawnDamageNumber(posX, elev + 2.4, posZ, dino.lastDamageTaken, false);
          dino3D.flashHit(false);
          dino.lastDamageTaken = undefined;
        } else if (dino.torpor > prevTorpor && (dino.torpor - prevTorpor) >= 4) {
          const torp = Math.round(dino.torpor - prevTorpor);
          spawnDamageNumber(posX, elev + 2.4, posZ, torp, true);
          dino3D.flashHit(true);
        }

        dino3D.targetPos.set(posX, elev + dino3D.kinematics.groundOffset, posZ);
        dino3D.dino.currentSpeed = dino.currentSpeed;
        dino3D.dino.state = dino.state;
        dino3D.dino.hp = dino.hp;
        dino3D.dino.maxHp = dino.maxHp;
        dino3D.dino.torpor = dino.torpor;
        dino3D.dino.maxTorpor = dino.maxTorpor;
        dino3D.dino.isUnconscious = dino.isUnconscious;
        dino3D.dino.isDead = dino.isDead;
        dino3D.dino.isTamed = dino.isTamed;
        dino3D.dino.tameProgress = dino.tameProgress;
      }

      dino3D.updateStats(dino);
    });

    // Synchronize Active Tamed Companion (Party Follower / Harvester)
    if (activeCompanion && activeCompanion.isSummoned) {
      const cLngMeters = (activeCompanion.lng - anchorLng) * 111320 * Math.cos(anchorLat * rad);
      const cLatMeters = (activeCompanion.lat - anchorLat) * 111000;
      const cPosX = cLngMeters * METER_SCALE;
      const cPosZ = -cLatMeters * METER_SCALE;
      const cElev = getTerrainElevationAt(cPosX, cPosZ, currentBiome);

      const companionLiveDino: LiveDinosaur = {
        id: `companion_${activeCompanion.id}`,
        speciesId: activeCompanion.speciesId,
        name: activeCompanion.customName,
        level: activeCompanion.level,
        gender: 'male',
        lat: activeCompanion.lat,
        lng: activeCompanion.lng,
        heading: activeCompanion.heading,
        targetLat: activeCompanion.lat,
        targetLng: activeCompanion.lng,
        state: activeCompanion.command === 'stay' ? 'resting' : activeCompanion.command === 'harvest' ? 'grazing' : 'migrating',
        stateTimer: 0,
        hp: activeCompanion.hp,
        maxHp: activeCompanion.maxHp,
        stamina: 100,
        maxStamina: 100,
        torpor: 0,
        maxTorpor: 100,
        isUnconscious: false,
        isDead: false,
        isTamed: true,
        tameProgress: 100,
        customName: `👑 ${activeCompanion.customName} [${activeCompanion.currentWeight}/${activeCompanion.maxWeight}kg]`,
        currentSpeed: activeCompanion.currentSpeed,
        altitude: 0,
        scale: 1.05,
        lastRoarTime: 0,
        lastAttackTime: 0,
        spawnTime: Date.now(),
        primaryColor: activeCompanion.colorOverride || '#10b981',
        secondaryColor: '#064e3b',
        accentColor: '#38bdf8',
        currentBiome,
      };



      if (!companion3DRef.current) {
        const comp3D = build3DDinosaur(companionLiveDino);
        comp3D.group.name = `companion_${activeCompanion.id}`;
        comp3D.group.position.set(cPosX, cElev + comp3D.kinematics.groundOffset, cPosZ);
        comp3D.targetPos.set(cPosX, cElev + comp3D.kinematics.groundOffset, cPosZ);
        comp3D.targetRotY = Math.atan2(Math.cos(activeCompanion.heading), -Math.sin(activeCompanion.heading));
        comp3D.group.rotation.y = comp3D.targetRotY;

        // Create Golden-Teal Holographic Aura Ring beneath feet
        const ringGeo = new THREE.RingGeometry(0.8, 1.15, 32);
        ringGeo.rotateX(-Math.PI / 2);
        const ringMat = new THREE.MeshBasicMaterial({
          color: new THREE.Color('#38bdf8'),
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.75,
        });
        const ringMesh = new THREE.Mesh(ringGeo, ringMat);
        ringMesh.position.y = 0.05;
        comp3D.group.add(ringMesh);
        companionAuraRef.current = ringMesh;

        scene.add(comp3D.group);
        companion3DRef.current = comp3D;
      } else {
        const comp3D = companion3DRef.current;
        comp3D.targetPos.set(cPosX, cElev + comp3D.kinematics.groundOffset, cPosZ);
        comp3D.targetRotY = Math.atan2(Math.cos(activeCompanion.heading), -Math.sin(activeCompanion.heading));
        comp3D.dino.currentSpeed = activeCompanion.currentSpeed;
        comp3D.dino.hp = activeCompanion.hp;
        comp3D.dino.maxHp = activeCompanion.maxHp;
        comp3D.dino.customName = `👑 ${activeCompanion.customName} [${activeCompanion.currentWeight}/${activeCompanion.maxWeight}kg]`;
        comp3D.updateStats(companionLiveDino);
      }
    } else {
      if (companion3DRef.current) {
        scene.remove(companion3DRef.current.group);
        companion3DRef.current.dispose();
        companion3DRef.current = null;
        companionAuraRef.current = null;
      }
    }
  }, [dinos, activeCompanion, currentBiome]);


  // Click Raycasting without triggering during camera orbit/pan
  const getFacePlacement = (intersection: THREE.Intersection, block: typeof constructionBlocks[number]) => {
    const normal = intersection.face?.normal.clone().transformDirection(intersection.object.matrixWorld) || new THREE.Vector3(0, 1, 0);
    if (normal.y > 0.45) {
      return { lat: block.lat, lng: block.lng, level: block.level + 1, rotation: buildRotation };
    }
    const moveOnX = Math.abs(normal.x) >= Math.abs(normal.z);
    const gridXDelta = moveOnX ? Math.sign(normal.x) : 0;
    const gridZDelta = moveOnX ? 0 : -Math.sign(normal.z);
    return {
      lat: block.lat + (gridZDelta * CONSTRUCTION_BLOCK_SIZE_METERS) / 111000,
      lng: block.lng + (gridXDelta * CONSTRUCTION_BLOCK_SIZE_METERS) /
        (111320 * Math.cos((block.lat * Math.PI) / 180)),
      level: block.level,
      rotation: (buildPieceType === 'beam' ? (moveOnX ? 0 : 90) : buildRotation) as 0 | 90,
    };
  };

  const handleBuildPointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!isBuildMode || !containerRef.current || !cameraRef.current || !user) return;
    const rect = containerRef.current.getBoundingClientRect();
    const mouse = new THREE.Vector2(
      ((event.clientX - rect.left) / rect.width) * 2 - 1,
      -((event.clientY - rect.top) / rect.height) * 2 + 1
    );
    const raycaster = new THREE.Raycaster();
    raycaster.setFromCamera(mouse, cameraRef.current);

    const constructionHits = raycaster.intersectObjects(Array.from(constructionMeshesRef.current.values()), false);
    if (constructionHits.length > 0) {
      const blockId = constructionHits[0].object.name.replace('construction_', '');
      const block = constructionBlocks.find((candidate) => candidate.id === blockId);
      if (block) {
        const placement = getFacePlacement(constructionHits[0], block);
        setConstructionPreview(getTerrainAwareConstructionPreview(
          placement.lat,
          placement.lng,
          placement.level,
          buildPieceType,
          placement.rotation
        ));
        return;
      }
    }

    const groundPoint = new THREE.Vector3();
    if (!raycaster.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), groundPoint)) {
      setConstructionPreview(null);
      return;
    }
    const anchorLat = worldAnchorRef.current.lat || user.location.lat;
    const anchorLng = worldAnchorRef.current.lng || user.location.lng;
    const lat = anchorLat - groundPoint.z / METER_SCALE / 111000;
    const lng = anchorLng + groundPoint.x / METER_SCALE / (111320 * Math.cos((anchorLat * Math.PI) / 180));
    setConstructionPreview(getTerrainAwareConstructionPreview(lat, lng, buildLevel, buildPieceType, buildRotation));
  };

  const handlePointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    pointerDownPosRef.current = {
      x: event.clientX,
      y: event.clientY,
      time: performance.now(),
    };
  };

  const handlePointerUp = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!pointerDownPosRef.current) return;
    const dx = Math.abs(event.clientX - pointerDownPosRef.current.x);
    const dy = Math.abs(event.clientY - pointerDownPosRef.current.y);
    const dt = performance.now() - pointerDownPosRef.current.time;
    pointerDownPosRef.current = null;

    // Only count as click if barely moved and released quickly
    if (dx < 6 && dy < 6 && dt < 300) {
      performRaycastClick(event.clientX, event.clientY);
    }
  };

  const performRaycastClick = (clientX: number, clientY: number) => {
    if (!containerRef.current || !cameraRef.current || !sceneRef.current || !user) return;
    const rect = containerRef.current.getBoundingClientRect();
    const mouse = new THREE.Vector2(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1
    );

    const raycaster = new THREE.Raycaster();
    raycaster.setFromCamera(mouse, cameraRef.current);

    if (isBuildMode) {
      const constructionHits = raycaster.intersectObjects(Array.from(constructionMeshesRef.current.values()), false);
      if (constructionHits.length > 0) {
        const blockId = constructionHits[0].object.name.replace('construction_', '');
        const block = constructionBlocks.find((candidate) => candidate.id === blockId);
        if (block) {
          const placement = getFacePlacement(constructionHits[0], block);
          const checked = getTerrainAwareConstructionPreview(
            placement.lat,
            placement.lng,
            placement.level,
            buildPieceType,
            placement.rotation
          );
          if (!checked.valid) {
            showToast(checked.reason || 'Não é possível construir nessa posição.');
            return;
          }
          placeConstructionBlock(
            checked.lat,
            checked.lng,
            checked.level,
            buildMaterial,
            buildPieceType,
            checked.rotation
          );
          return;
        }
      }

      const groundPoint = new THREE.Vector3();
      if (raycaster.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), groundPoint)) {
        const anchorLat = worldAnchorRef.current.lat || user.location.lat;
        const anchorLng = worldAnchorRef.current.lng || user.location.lng;
        const lat = anchorLat - groundPoint.z / METER_SCALE / 111000;
        const lng = anchorLng + groundPoint.x / METER_SCALE / (111320 * Math.cos((anchorLat * Math.PI) / 180));
        const checked = getTerrainAwareConstructionPreview(lat, lng, buildLevel, buildPieceType, buildRotation);
        if (!checked.valid) {
          showToast(checked.reason || 'Não é possível construir nessa posição.');
          return;
        }
        placeConstructionBlock(checked.lat, checked.lng, checked.level, buildMaterial, buildPieceType, checked.rotation);
      }
      return;
    }

    // Check hit on nodes
    const nodeGroups = (Array.from(nodes3DMapRef.current.values()) as Node3DObject[]).map((n) => n.group);
    const intersects = raycaster.intersectObjects(nodeGroups, true);

    if (intersects.length > 0) {
      let topGroup: THREE.Object3D | null = intersects[0].object;
      while (topGroup && !topGroup.name.startsWith('node_') && topGroup.parent) {
        topGroup = topGroup.parent;
      }

      if (topGroup && topGroup.name.startsWith('node_')) {
        const nodeId = topGroup.name.replace('node_', '');
        const targetNode = nodes.find((n) => n.id === nodeId);
        if (targetNode) {
          setSelectedNode(targetNode);
          selectNode(targetNode);
          return;
        }
      }
    }

    // Check hit on dungeons
    const dungGroups = (Array.from(dungeons3DMapRef.current.values()) as Dungeon3DObject[]).map((d) => d.group);
    const dungIntersects = raycaster.intersectObjects(dungGroups, true);
    if (dungIntersects.length > 0) {
      let topGroup: THREE.Object3D | null = dungIntersects[0].object;
      while (topGroup && !topGroup.name.startsWith('dungeon_') && topGroup.parent) {
        topGroup = topGroup.parent;
      }
      if (topGroup && topGroup.name.startsWith('dungeon_')) {
        const dungId = topGroup.name.replace('dungeon_', '');
        const targetDung = dungeons.find((d) => d.id === dungId);
        if (targetDung) {
          selectDungeon(targetDung);
          return;
        }
      }
    }

    // Check hit on Active Companion
    if (companion3DRef.current) {
      const compIntersects = raycaster.intersectObjects([companion3DRef.current.group], true);
      if (compIntersects.length > 0) {
        setIsCompanionModalOpen(true);
        return;
      }
    }

    // Check hit on Dinosaurs
    const dinoGroups = (Array.from(dinos3DMapRef.current.values()) as Dinosaur3DModel[]).map((d) => d.group);

    const dinoIntersects = raycaster.intersectObjects(dinoGroups, true);
    if (dinoIntersects.length > 0) {
      let topGroup: THREE.Object3D | null = dinoIntersects[0].object;
      while (topGroup && !topGroup.name.startsWith('dino_') && topGroup.parent) {
        topGroup = topGroup.parent;
      }
      if (topGroup && topGroup.name.startsWith('dino_')) {
        const dinoId = topGroup.name.replace('dino_', '');
        const targetDino = dinos.find((d) => d.id === dinoId);
        if (targetDino) {
          selectDino(targetDino);
          return;
        }
      }
    }

    // Check hit on Other Online Players
    const otherPlayerRoots: THREE.Object3D[] = [];
    const rootToPlayerId = new Map<THREE.Object3D, string>();
    otherPlayers3DMapRef.current.forEach((entry, pId) => {
      otherPlayerRoots.push(entry.model.root);
      rootToPlayerId.set(entry.model.root, pId);
    });

    const otherPlayerIntersects = raycaster.intersectObjects(otherPlayerRoots, true);
    if (otherPlayerIntersects.length > 0) {
      const hitObj = otherPlayerIntersects[0].object;
      let curr: THREE.Object3D | null = hitObj;
      while (curr && !rootToPlayerId.has(curr) && curr.parent) {
        curr = curr.parent;
      }
      if (curr && rootToPlayerId.has(curr)) {
        const hitId = rootToPlayerId.get(curr);
        const target = nearbyPlayers.find((p) => p.playerId === hitId);
        if (target) {
          selectPlayer(target);
          return;
        }
      }
    }
  };

  const selectedDistance = selectedNode && user
    ? getDistanceMeters(user.location.lat, user.location.lng, selectedNode.lat, selectedNode.lng)
    : 999;

  const isWithinRange = selectedDistance <= 75;
  const lastOwnBlock = user
    ? [...constructionBlocks].reverse().find((block) => block.ownerId === user.uid)
    : undefined;

  
  // Synchronize 3D Other Players in Real-Time Proximity
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene || !user) return;

    const currentMap = otherPlayers3DMapRef.current;
    const activePlayerIds = new Set(nearbyPlayers.map((p) => p.playerId));

    // Remove left or disconnected players
    currentMap.forEach((entry, playerId) => {
      if (!activePlayerIds.has(playerId)) {
        scene.remove(entry.model.root);
        scene.remove(entry.nameSprite);
        currentMap.delete(playerId);
      }
    });

    // Add or update position/heading of nearby players
    nearbyPlayers.forEach((player) => {
      const anchorLat = worldAnchorRef.current.lat || user.location.lat;
      const anchorLng = worldAnchorRef.current.lng || user.location.lng;
      const rad = Math.PI / 180;
      const targetX = (player.lng - anchorLng) * 111320 * Math.cos(anchorLat * rad) * METER_SCALE;
      const targetZ = -(player.lat - anchorLat) * 111000 * METER_SCALE;

      let entry = currentMap.get(player.playerId);
      if (!entry) {
        const appearance = player.appearance || DEFAULT_CHARACTER_APPEARANCE;
        const model = build3DCharacter(appearance);
        model.root.scale.set(2.2, 2.2, 2.2);
        const y = getTerrainElevationAt(targetX, targetZ, currentBiome);
        model.root.position.set(targetX, y, targetZ);
        scene.add(model.root);

        const nameSprite = create3DPlayerNameplate(player.username, player.combatLevel);
        nameSprite.position.set(targetX, y + 3.2, targetZ);
        scene.add(nameSprite);

        entry = {
          model,
          targetX,
          targetZ,
          targetHeading: player.heading || 0,
          currentHeading: player.heading || 0,
          isMoving: player.isMoving,
          nameSprite,
        };
        currentMap.set(player.playerId, entry);
      } else {
        entry.targetX = targetX;
        entry.targetZ = targetZ;
        entry.targetHeading = player.heading || 0;
        entry.isMoving = player.isMoving;
      }
    });
  }, [nearbyPlayers, user?.location.lat, user?.location.lng, currentBiome]);

  return (
    <div className="relative w-full h-full min-h-[500px] overflow-hidden bg-stone-950 select-none">
      {/* 3D WebGL Canvas Viewport */}
      <div
        ref={containerRef}
        onPointerMove={handleBuildPointerMove}
        onPointerLeave={() => setConstructionPreview(null)}
        onPointerDown={handlePointerDown}
        onPointerUp={handlePointerUp}
        className="w-full h-full cursor-grab active:cursor-grabbing"
      />

      {/* Top HUD: Sleek Minimalist Floating Island */}
      <div className="absolute top-2.5 left-2 right-2 sm:left-auto sm:right-auto sm:left-1/2 sm:-translate-x-1/2 z-20 max-w-md mx-auto pointer-events-auto">
        <div className="bg-stone-950/80 backdrop-blur-md border border-stone-800/80 rounded-full px-3 py-1.5 shadow-xl flex items-center justify-between gap-2 text-stone-100">
          {/* Biome & Terrain Spot */}
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <div
              className="w-6 h-6 rounded-full flex items-center justify-center shadow-inner flex-shrink-0"
              style={{ backgroundColor: biomeInfo.color + '30', border: `1px solid ${biomeInfo.color}` }}
            >
              <Sparkles className="w-3.5 h-3.5" style={{ color: biomeInfo.color }} />
            </div>
            <div className="min-w-0 flex items-center gap-1.5 truncate">
              <span className="text-xs font-bold text-amber-300 truncate font-medieval">
                {biomeInfo.name}
              </span>
              <span className="text-stone-500 text-[10px] hidden xs:inline">•</span>
              <span className="text-[10px] text-stone-400 truncate hidden xs:inline">
                {terrainInfo.terrain === 'road'
                  ? 'Estrada de Terra / Trilha'
                  : terrainInfo.terrain === 'water' || terrainInfo.terrain === 'river' || terrainInfo.terrain === 'lake'
                  ? 'Rio / Área de Águas'
                  : terrainInfo.terrain === 'park' || terrainInfo.terrain === 'forest' || terrainInfo.terrain === 'grass'
                  ? 'Bosque / Floresta Densa'
                  : terrainInfo.terrain === 'urban' || terrainInfo.terrain === 'residential'
                  ? 'Mina de Rochas / Pedreira'
                  : 'Campos de Exploração'}
              </span>
            </div>
          </div>

          {/* Quick Info & Refresh */}
          <div className="flex items-center gap-1.5 flex-shrink-0">
            <span className="text-[9px] font-mono font-bold text-amber-400 bg-amber-950/70 px-1.5 py-0.5 rounded border border-amber-600/40">
              {zoomStageInfo.icon} {Math.round(currentCameraDist)}m
            </span>
            <span className="text-[9px] font-mono font-bold text-sky-200 bg-slate-950/70 px-1.5 py-0.5 rounded border border-sky-700/40" title="Horário local aproximado pela longitude do mapa">
              {dayNightState.phase === 'night' ? '🌙' : dayNightState.phase === 'dusk' ? '🌇' : dayNightState.phase === 'dawn' ? '🌅' : '☀️'} {dayNightState.localTimeLabel}
            </span>

            <button
              onClick={() => user && loadMapReconstruction(user.location.lat, user.location.lng, true)}
              disabled={isLoadingMap}
              className="p-1 rounded-full text-stone-400 hover:text-amber-400 hover:bg-stone-800/80 transition cursor-pointer active:scale-95 disabled:opacity-50"
              title="Recarregar Terreno 3D"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isLoadingMap ? 'animate-spin text-amber-400' : ''}`} />
            </button>
          </div>
        </div>
      </div>

      {/* Floating 3D Map Controls Suite (Compact Right Side) */}
      <div className="absolute top-14 right-2 sm:right-4 z-20 flex flex-col items-center gap-1.5 pointer-events-auto">
        {/* Centralizar Câmera no Jogador */}
        <button
          onClick={() => handleCenterOnPlayer()}
          className="w-9 h-9 rounded-full bg-amber-500 hover:bg-amber-400 active:bg-amber-600 text-stone-950 font-black shadow-xl transition active:scale-90 cursor-pointer flex items-center justify-center"
          title="Centralizar Câmera no Jogador"
        >
          <Crosshair className="w-5 h-5" />
        </button>

        {/* Retornar à Localização GPS Real */}
        <button
          onClick={() => returnToGps()}
          className={`w-9 h-9 rounded-full shadow-xl transition active:scale-90 cursor-pointer flex items-center justify-center border ${
            hasMovedVirtually
              ? 'bg-cyan-500 hover:bg-cyan-400 text-stone-950 border-cyan-200 shadow-cyan-500/50 animate-pulse'
              : 'bg-stone-900/90 hover:bg-stone-800 text-cyan-400 border-cyan-800/60'
          }`}
          title="Retornar à Minha Localização GPS Real"
        >
          <LocateFixed className="w-5 h-5" />
        </button>

        {/* Dossiê de Dinossauros da Ilha (ARK) */}
        <button
          onClick={() => openDossier()}
          className="w-9 h-9 rounded-full bg-emerald-600 hover:bg-emerald-500 active:bg-emerald-700 text-white font-black shadow-xl transition active:scale-90 cursor-pointer flex items-center justify-center border border-emerald-400/50"
          title="Abrir Dossiê de Espécies (ARK Island)"
        >
          <span className="text-sm">🦖</span>
        </button>

        <button
          onClick={() => setIsBuildMode((active) => !active)}
          className={`w-9 h-9 rounded-full font-black shadow-xl transition active:scale-90 cursor-pointer flex items-center justify-center border ${
            isBuildMode
              ? 'bg-orange-500 text-stone-950 border-orange-200 shadow-orange-500/50'
              : 'bg-stone-900/90 text-orange-300 border-orange-800/70 hover:bg-stone-800'
          }`}
          title="Modo Construção"
        >
          <Cuboid className="w-5 h-5" />
        </button>

        {/* Reset North Compass */}
        <button
          onClick={handleResetNorth}
          className="w-8 h-8 rounded-full bg-stone-900/80 hover:bg-stone-800 border border-stone-700/70 text-stone-300 hover:text-amber-400 shadow-lg backdrop-blur-sm transition active:scale-90 cursor-pointer flex items-center justify-center text-[10px] font-black text-amber-300"
          title="Alinhar ao Norte"
        >
          N
        </button>

        {/* Zoom In (+) */}
        <button
          onClick={() => handleZoomDelta(-18)}
          className="w-8 h-8 rounded-full bg-stone-900/80 hover:bg-stone-800 border border-stone-700/70 text-stone-200 shadow-lg backdrop-blur-sm transition active:scale-90 cursor-pointer flex items-center justify-center hover:text-amber-400"
          title="Aproximar (+)"
        >
          <ZoomIn className="w-3.5 h-3.5" />
        </button>

        {/* Zoom Out (-) */}
        <button
          onClick={() => handleZoomDelta(18)}
          className="w-8 h-8 rounded-full bg-stone-900/80 hover:bg-stone-800 border border-stone-700/70 text-stone-200 shadow-lg backdrop-blur-sm transition active:scale-90 cursor-pointer flex items-center justify-center hover:text-amber-400"
          title="Afastar (-)"
        >
          <ZoomOut className="w-3.5 h-3.5" />
        </button>

        {/* View Mode Presets (Compact Pill) */}
        <div className="flex flex-col bg-stone-950/80 backdrop-blur-md border border-stone-800 rounded-full p-0.5 shadow-lg mt-0.5">
          <button
            onClick={() => handleSetZoomPreset('solo')}
            className={`w-7 h-7 rounded-full text-xs font-bold transition flex items-center justify-center cursor-pointer ${
              zoomStageInfo.mode === 'solo' ? 'bg-amber-500 text-stone-950 shadow' : 'text-stone-400 hover:text-stone-200'
            }`}
            title="Modo Terceira Pessoa (Solo)"
          >
            👤
          </button>
          <button
            onClick={() => handleSetZoomPreset('tatico')}
            className={`w-7 h-7 rounded-full text-xs font-bold transition flex items-center justify-center cursor-pointer ${
              zoomStageInfo.mode === 'tatico' ? 'bg-amber-500 text-stone-950 shadow' : 'text-stone-400 hover:text-stone-200'
            }`}
            title="Modo Tático Isométrico"
          >
            ⚔️
          </button>
          <button
            onClick={() => handleSetZoomPreset('mapa')}
            className={`w-7 h-7 rounded-full text-xs font-bold transition flex items-center justify-center cursor-pointer ${
              zoomStageInfo.mode === 'mapa' ? 'bg-amber-500 text-stone-950 shadow' : 'text-stone-400 hover:text-stone-200'
            }`}
            title="Modo Visão Cartográfica Geral"
          >
            🗺️
          </button>
        </div>
      </div>

      {isBuildMode && (
        <div className="absolute top-14 left-2 sm:left-4 z-30 w-56 pointer-events-auto">
          <div className="rounded-2xl border border-orange-500/70 bg-stone-950/95 p-3 text-stone-100 shadow-2xl backdrop-blur-md">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Cuboid className="h-4 w-4 text-orange-400" />
                <span className="text-xs font-black uppercase tracking-wide text-orange-300">Construção</span>
              </div>
              <span className="rounded bg-stone-800 px-1.5 py-0.5 text-[9px] text-stone-400">{constructionBlocks.length} blocos</span>
            </div>
            <p className="mt-2 text-[10px] leading-relaxed text-stone-400">
              Clique em uma face para encaixar na lateral ou em cima. Vãos horizontais suportam até 4 peças.
            </p>
            <p className="mt-1 text-[9px] leading-relaxed text-stone-500">
              Fundações toleram 1,4m do solo e criam degraus automáticos. Altura: 32 blocos, com reforço a cada 8.
            </p>
            <div className={`mt-2 rounded-lg border px-2 py-1.5 text-[10px] font-bold ${
              constructionPreview
                ? constructionPreview.valid
                  ? 'border-emerald-500/60 bg-emerald-950/60 text-emerald-300'
                  : 'border-rose-500/60 bg-rose-950/60 text-rose-300'
                : 'border-stone-700 bg-stone-900 text-stone-400'
            }`}>
              {constructionPreview
                ? constructionPreview.valid
                  ? `✓ ${constructionPreview.reason || 'Posição válida — clique para construir'}`
                  : `✕ ${constructionPreview.reason}`
                : 'Mova o cursor sobre o terreno'}
            </div>
            <div className="mt-2 grid grid-cols-2 gap-1.5">
              {([
                ['foundation', '▰ Fundação'],
                ['pillar', '┃ Haste'],
                ['block', '■ Bloco'],
                ['beam', '━ Viga'],
              ] as Array<[ConstructionPieceType, string]>).map(([pieceType, label]) => (
                <button
                  key={pieceType}
                  onClick={() => {
                    setBuildPieceType(pieceType);
                    setBuildLevel((level) => pieceType === 'foundation' || pieceType === 'pillar' ? 0 : Math.max(1, level));
                  }}
                  className={`rounded-lg border px-2 py-1.5 text-[10px] font-bold ${
                    buildPieceType === pieceType
                      ? 'border-cyan-400 bg-cyan-600 text-white'
                      : 'border-stone-700 bg-stone-900 text-stone-300'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            <div className="mt-2 grid grid-cols-2 gap-1.5">
              {(['wood', 'stone'] as const).map((material) => (
                <button
                  key={material}
                  onClick={() => setBuildMaterial(material)}
                  className={`rounded-lg border px-2 py-1.5 text-[10px] font-bold ${
                    buildMaterial === material
                      ? 'border-orange-400 bg-orange-500 text-stone-950'
                      : 'border-stone-700 bg-stone-900 text-stone-300'
                  }`}
                >
                  {material === 'wood' ? '🪵 Madeira' : '🪨 Pedra'}
                </button>
              ))}
            </div>
            {buildPieceType === 'beam' && (
              <button
                onClick={() => setBuildRotation((rotation) => rotation === 0 ? 90 : 0)}
                className="mt-2 w-full rounded-lg border border-stone-700 bg-stone-900 py-1.5 text-[10px] font-bold text-stone-300"
              >
                Girar viga: {buildRotation === 0 ? 'Leste/Oeste' : 'Norte/Sul'}
              </button>
            )}
            <div className="mt-2 flex items-center justify-between rounded-lg border border-stone-800 bg-stone-900 p-1.5">
              <span className="text-[10px] text-stone-400">Camada estrutural</span>
              <div className="flex items-center gap-1">
                <button onClick={() => setBuildLevel((level) => Math.max(buildPieceType === 'block' || buildPieceType === 'beam' ? 1 : 0, level - 1))} className="h-6 w-6 rounded bg-stone-800 text-xs">−</button>
                <span className="w-5 text-center text-xs font-bold text-orange-300">{buildLevel}</span>
                <button onClick={() => setBuildLevel((level) => Math.min(CONSTRUCTION_MAX_HEIGHT_BLOCKS, level + 1))} className="h-6 w-6 rounded bg-stone-800 text-xs">+</button>
              </div>
            </div>
            <div className="mt-2 flex gap-1.5">
              <button
                disabled={!lastOwnBlock}
                onClick={() => lastOwnBlock && removeConstructionBlock(lastOwnBlock.id)}
                className="flex flex-1 items-center justify-center gap-1 rounded-lg border border-stone-700 bg-stone-900 py-1.5 text-[10px] font-bold text-stone-300 disabled:opacity-40"
              >
                <Trash2 className="h-3 w-3" /> Desfazer
              </button>
              <button onClick={clearOwnConstruction} className="rounded-lg border border-rose-800 bg-rose-950/70 px-2 py-1.5 text-[10px] font-bold text-rose-300">
                Limpar
              </button>
            </div>
          </div>
        </div>
      )}

      {isPlayerSheltered && (
        <div className="absolute bottom-20 left-1/2 z-20 -translate-x-1/2 rounded-full border border-emerald-400/60 bg-emerald-950/90 px-3 py-1.5 text-[10px] font-bold text-emerald-300 shadow-xl backdrop-blur-md">
          <span className="flex items-center gap-1.5"><ShieldCheck className="h-3.5 w-3.5" /> Abrigo fechado: oculto dos dinossauros</span>
        </div>
      )}

      {/* Selected Node 3D Interaction Card */}
      {selectedNode && (
        <div className="absolute bottom-20 sm:bottom-6 left-3 right-3 sm:left-auto sm:right-6 sm:w-80 z-20 animate-in fade-in slide-in-from-bottom-2">
          <div className="bg-stone-900/95 backdrop-blur-md border-2 border-amber-500/80 rounded-2xl p-4 shadow-2xl text-stone-100">
            <div className="flex items-start justify-between">
              <div>
                <span className="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded bg-amber-950 border border-amber-600 text-amber-400">
                  Objeto 3D • {selectedNode.type}
                </span>
                <h3 className="text-base font-bold font-medieval text-stone-100 mt-1">
                  {selectedNode.name}
                </h3>
              </div>
              <button
                onClick={() => setSelectedNode(null)}
                className="text-stone-400 hover:text-stone-200 text-sm font-bold px-2 py-0.5 rounded bg-stone-800 cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="mt-3 py-2 px-3 rounded-xl bg-stone-950/70 border border-stone-800 flex items-center justify-between text-xs">
              <span className="text-stone-400">Distância no Mapa:</span>
              <span
                className={`font-mono font-bold ${
                  isWithinRange ? 'text-emerald-400' : 'text-rose-400'
                }`}
              >
                {Math.round(selectedDistance)}m {isWithinRange ? '(No Alcance)' : '(Muito Longe)'}
              </span>
            </div>

            {/* Action Button */}
            <div className="mt-3">
              {isWithinRange ? (
                activeGatheringNode?.id === selectedNode.id ? (
                  <button
                    onClick={cancelGathering}
                    className="w-full py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold text-sm shadow-lg transition active:scale-95 cursor-pointer"
                  >
                    Interromper Coleta
                  </button>
                ) : (
                  <button
                    onClick={() => startGathering(selectedNode)}
                    className="w-full py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 to-green-500 hover:from-emerald-500 hover:to-green-400 text-stone-950 font-black text-sm shadow-lg transition active:scale-95 cursor-pointer"
                  >
                    🔨 Coletar Objeto 3D
                  </button>
                )
              ) : (
                <p className="text-center text-xs text-amber-400/90 italic py-1">
                  Aproxime-se a menos de 75m caminhando ou pelo D-Pad!
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Active PvP Duel Overlay Banner */}
      {duelSession && duelSession.status === 'active' && (
        <div className="absolute top-16 left-1/2 -translate-x-1/2 z-30 w-[92vw] max-w-md pointer-events-auto">
          <div className="bg-stone-950/95 border-2 border-red-600/90 rounded-2xl p-3 shadow-2xl backdrop-blur-md text-stone-100 animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between border-b border-red-900/60 pb-1.5 mb-2">
              <span className="text-xs font-black uppercase tracking-wider text-red-400 flex items-center gap-1.5">
                <span className="animate-pulse">⚔️</span> Duelo PvP em Andamento
              </span>
              <span className="text-[10px] text-stone-400 font-mono">Vs. {duelSession.targetUsername}</span>
            </div>

            {/* Health Bars */}
            <div className="space-y-1.5 text-xs">
              <div>
                <div className="flex justify-between text-[11px] mb-0.5 font-bold">
                  <span className="text-emerald-400">Você ({duelSession.myHp} HP)</span>
                  <span className="text-stone-400">{Math.round((duelSession.myHp / (duelSession.myMaxHp || 100)) * 100)}%</span>
                </div>
                <div className="w-full h-2 bg-stone-900 rounded-full overflow-hidden border border-stone-800">
                  <div
                    className="h-full bg-gradient-to-r from-emerald-600 to-green-400 transition-all duration-300"
                    style={{ width: `${Math.max(0, Math.min(100, (duelSession.myHp / (duelSession.myMaxHp || 100)) * 100))}%` }}
                  />
                </div>
              </div>

              <div>
                <div className="flex justify-between text-[11px] mb-0.5 font-bold">
                  <span className="text-red-400">{duelSession.targetUsername} ({duelSession.opponentHp} HP)</span>
                  <span className="text-stone-400">{Math.round((duelSession.opponentHp / (duelSession.opponentMaxHp || 100)) * 100)}%</span>
                </div>
                <div className="w-full h-2 bg-stone-900 rounded-full overflow-hidden border border-stone-800">
                  <div
                    className="h-full bg-gradient-to-r from-red-600 to-rose-400 transition-all duration-300"
                    style={{ width: `${Math.max(0, Math.min(100, (duelSession.opponentHp / (duelSession.opponentMaxHp || 100)) * 100))}%` }}
                  />
                </div>
              </div>
            </div>

            {/* Duel Actions */}
            <div className="mt-3 flex gap-2">
              <button
                onClick={attackInDuel}
                className="flex-1 py-2 bg-gradient-to-r from-red-600 to-amber-600 hover:from-red-500 hover:to-amber-500 text-white font-bold text-xs rounded-xl shadow-lg transition active:scale-95 cursor-pointer flex items-center justify-center gap-1.5"
              >
                ⚔️ Desferir Golpe
              </button>
              <button
                onClick={forfeitDuel}
                className="px-3 py-2 bg-stone-800 hover:bg-stone-700 text-stone-300 font-bold text-xs rounded-xl transition cursor-pointer"
              >
                Desistir
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
