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
} from 'lucide-react';
import { useGame } from '../../context/GameContext';
import { build3DCharacter, Character3DModel } from '../../utils/threeCharacterBuilder';
import { create3DResourceNode, create3DDungeonPortal, Node3DObject, Dungeon3DObject } from '../../utils/threeWorldObjects';
import { DEFAULT_CHARACTER_APPEARANCE } from '../../data/characterPresets';
import { BIOMES_INFO } from '../../data/gameData';
import { calculateCombatLevel, getDistanceMeters } from '../../utils/gameMath';
import { BiomeType, ResourceNode } from '../../types/game';
import { build3DMapTerrain, METER_SCALE } from '../../utils/threeMapMeshGenerator';
import { fetchMapFeatures, detectTerrainAtCoordinates } from '../../utils/osmMapService';
import { Map3DMeshGroup, MapFeatureSet } from '../../types/map3d';

interface ThreeWorldSceneProps {
  onOpenCustomizer: () => void;
  onSwitchToMap: () => void;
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
  } = useGame();

  const containerRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const player3DRef = useRef<Character3DModel | null>(null);
  const nodes3DMapRef = useRef<Map<string, Node3DObject>>(new Map());
  const dungeons3DMapRef = useRef<Map<string, Dungeon3DObject>>(new Map());
  const particlesRef = useRef<THREE.Points | null>(null);
  const map3DMeshRef = useRef<Map3DMeshGroup | null>(null);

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

  // Target centering animation state
  const isCenteringRef = useRef<boolean>(false);
  const centerStartTimeRef = useRef<number>(0);
  const centerStartCamPosRef = useRef<THREE.Vector3>(new THREE.Vector3());
  const centerStartTargetRef = useRef<THREE.Vector3>(new THREE.Vector3());
  const centerDestCamPosRef = useRef<THREE.Vector3>(new THREE.Vector3());
  const centerDestTargetRef = useRef<THREE.Vector3>(new THREE.Vector3(0, 1.2, 0));

  // Tracking motion
  const prevLocationRef = useRef<{ lat: number; lng: number }>({
    lat: user?.location.lat || 0,
    lng: user?.location.lng || 0,
  });
  const isMovingRef = useRef<boolean>(false);
  const targetHeadingRef = useRef<number>(0);
  const currentHeadingRef = useRef<number>(0);
  const lastMapFetchCoordRef = useRef<{ lat: number; lng: number }>({ lat: 0, lng: 0 });

  // Pointer click detection to prevent clicking when dragging/orbiting
  const pointerDownPosRef = useRef<{ x: number; y: number; time: number } | null>(null);

  const combatLevel = useMemo(() => {
    return user?.skills ? calculateCombatLevel(user.skills) : 3;
  }, [user?.skills]);

  const biomeInfo = BIOMES_INFO[currentBiome] || BIOMES_INFO.primeval_forest;

  // Zoom Stage Info for HUD
  const zoomStageInfo = useMemo(() => {
    if (currentCameraDist <= 30) return { name: 'Visão Terceira Pessoa', sub: 'Modo Aventureiro', icon: '👤', mode: 'solo' };
    if (currentCameraDist <= 90) return { name: 'Visão Isométrica', sub: 'Modo Tático', icon: '⚔️', mode: 'tatico' };
    return { name: 'Visão Cartográfica', sub: 'Grande Mapa 3D', icon: '🗺️', mode: 'mapa' };
  }, [currentCameraDist]);

  // Center camera smoothly onto player
  const handleCenterOnPlayer = useCallback((presetDistance?: number, presetAngleTopDown: boolean = false) => {
    if (!cameraRef.current || !controlsRef.current) return;

    const camera = cameraRef.current;
    const controls = controlsRef.current;

    isCenteringRef.current = true;
    centerStartTimeRef.current = performance.now();
    centerStartCamPosRef.current.copy(camera.position);
    centerStartTargetRef.current.copy(controls.target);

    centerDestTargetRef.current.set(0, 1.2, 0);

    const dist = presetDistance || Math.max(14, controls.getDistance());
    if (presetAngleTopDown) {
      // Top down bird's eye view
      centerDestCamPosRef.current.set(0, dist * 0.95, dist * 0.3);
    } else {
      // 45 degree isometric perspective
      centerDestCamPosRef.current.set(0, dist * 0.7, dist * 0.7);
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

    // 3. Renderer with soft shadows
    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    rendererRef.current = renderer;

    containerRef.current.innerHTML = '';
    containerRef.current.appendChild(renderer.domElement);

    // 4. OrbitControls for smooth 360° rotation, panning and zooming
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.minDistance = 6;
    controls.maxDistance = 280;
    controls.maxPolarAngle = Math.PI / 2 - 0.06; // Prevent going below ground
    controls.minPolarAngle = 0.05; // Bird's-eye top down
    controls.target.set(0, 1.2, 0);
    controls.enablePan = true;
    controls.panSpeed = 1.0;
    controls.rotateSpeed = 0.8;
    controls.zoomSpeed = 1.2;
    controls.screenSpacePanning = true;
    controlsRef.current = controls;

    // 5. Lighting
    const hemiLight = new THREE.HemisphereLight(0xffffff, 0x334155, 0.95);
    scene.add(hemiLight);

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

    // 6. Character 3D Instance
    const initialAppearance = user?.appearance || DEFAULT_CHARACTER_APPEARANCE;
    const player3D = build3DCharacter(initialAppearance);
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

    // 8. Animation & Render Loop
    let animationFrameId: number;
    let clock = new THREE.Clock();
    let lastHudUpdate = 0;

    const animateLoop = () => {
      animationFrameId = requestAnimationFrame(animateLoop);
      const delta = clock.getDelta();
      const time = clock.getElapsedTime();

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

      // Animate player model
      if (player3DRef.current) {
        player3DRef.current.animate(
          delta,
          isMovingRef.current,
          Boolean(activeGatheringNode)
        );

        // Smooth character rotation towards target heading
        currentHeadingRef.current = THREE.MathUtils.lerp(
          currentHeadingRef.current,
          targetHeadingRef.current,
          0.15
        );
        player3DRef.current.root.rotation.y = currentHeadingRef.current;
      }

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

      // Animate particles
      if (particlesRef.current) {
        const pos = particlesRef.current.geometry.attributes.position.array as Float32Array;
        for (let i = 1; i < pos.length; i += 3) {
          pos[i] += Math.sin(time + pos[i - 1]) * 0.012;
        }
        particlesRef.current.geometry.attributes.position.needsUpdate = true;
      }

      renderer.render(scene, camera);
    };

    animateLoop();

    // Resize Handler
    const handleResize = () => {
      if (!containerRef.current || !rendererRef.current || !cameraRef.current) return;
      const w = containerRef.current.clientWidth;
      const h = containerRef.current.clientHeight;
      cameraRef.current.aspect = w / h;
      cameraRef.current.updateProjectionMatrix();
      rendererRef.current.setSize(w, h);
    };

    window.addEventListener('resize', handleResize);

    return () => {
      cancelAnimationFrame(animationFrameId);
      window.removeEventListener('resize', handleResize);
      controls.dispose();
      if (map3DMeshRef.current) {
        map3DMeshRef.current.dispose();
      }
      renderer.dispose();
      scene.clear();
    };
  }, []);

  // Update Appearance when user profile changes
  useEffect(() => {
    if (!player3DRef.current) return;
    const app = user?.appearance || DEFAULT_CHARACTER_APPEARANCE;
    player3DRef.current.updateAppearance(app);
  }, [user?.appearance]);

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

      // Only re-fetch and rebuild if player moved > 100m or force reload
      if (!force && lastMapFetchCoordRef.current.lat !== 0 && distMoved < 100) {
        return;
      }

      setIsLoadingMap(true);
      lastMapFetchCoordRef.current = { lat, lng };

      try {
        const features = await fetchMapFeatures(lat, lng, 500, currentBiome);
        setFeatureSet(features);

        // Build 3D Meshes for Terrain, Roads, Water & Parks
        if (sceneRef.current) {
          if (map3DMeshRef.current) {
            sceneRef.current.remove(map3DMeshRef.current.group);
            map3DMeshRef.current.dispose();
          }

          const map3DGroup = build3DMapTerrain(features, lat, lng, currentBiome);
          sceneRef.current.add(map3DGroup.group);
          map3DMeshRef.current = map3DGroup;
        }

        // Detect initial terrain under player
        const tInfo = detectTerrainAtCoordinates(lat, lng, features);
        setTerrainInfo(tInfo);
      } catch (err) {
        console.error('Failed to reconstruct 3D map:', err);
      } finally {
        setIsLoadingMap(false);
      }
    },
    [currentBiome]
  );

  // Initial and coordinate-triggered 3D Map Reconstruction
  useEffect(() => {
    if (!user) return;
    loadMapReconstruction(user.location.lat, user.location.lng);
  }, [user?.location.lat, user?.location.lng, loadMapReconstruction]);

  // Update Movement Heading & Current Terrain Detection when Location Changes
  useEffect(() => {
    if (!user) return;
    const prev = prevLocationRef.current;
    const dLat = user.location.lat - prev.lat;
    const dLng = user.location.lng - prev.lng;

    if (Math.abs(dLat) > 0.000001 || Math.abs(dLng) > 0.000001) {
      isMovingRef.current = true;
      const angle = Math.atan2(dLng, dLat);
      targetHeadingRef.current = angle;

      // Update current terrain detection
      if (featureSet) {
        const currentT = detectTerrainAtCoordinates(user.location.lat, user.location.lng, featureSet);
        setTerrainInfo(currentT);
      }

      const timer = setTimeout(() => {
        isMovingRef.current = false;
      }, 400);

      prevLocationRef.current = { lat: user.location.lat, lng: user.location.lng };
      return () => clearTimeout(timer);
    }
  }, [user?.location.lat, user?.location.lng, featureSet]);

  // Sync and Position 3D Resource Nodes & Dungeons in Scene
  useEffect(() => {
    if (!sceneRef.current || !user) return;
    const scene = sceneRef.current;
    const currentNodesMap = nodes3DMapRef.current;
    const currentDungMap = dungeons3DMapRef.current;

    const rad = Math.PI / 180;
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

    // Add or reposition existing
    nodes.forEach((node) => {
      const dLngMeters = (node.lng - playerLng) * 111320 * Math.cos(playerLat * rad);
      const dLatMeters = (node.lat - playerLat) * 111000;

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

      nodeObj.group.position.set(posX, 0, posZ);
      nodeObj.rangeCircle.visible = isWithinRange;
    });

    // Update Dungeons
    const activeDungIds = new Set(dungeons.map((d) => d.id));
    currentDungMap.forEach((obj, id) => {
      if (!activeDungIds.has(id)) {
        scene.remove(obj.group);
        obj.dispose();
        currentDungMap.delete(id);
      }
    });

    dungeons.forEach((dung) => {
      const dLngMeters = (dung.lng - playerLng) * 111320 * Math.cos(playerLat * rad);
      const dLatMeters = (dung.lat - playerLat) * 111000;

      const posX = dLngMeters * METER_SCALE;
      const posZ = -dLatMeters * METER_SCALE;

      let dungObj = currentDungMap.get(dung.id);
      if (!dungObj) {
        dungObj = create3DDungeonPortal(dung);
        scene.add(dungObj.group);
        currentDungMap.set(dung.id, dungObj);
      }

      dungObj.group.position.set(posX, 0, posZ);
    });
  }, [nodes, dungeons, user?.location.lat, user?.location.lng, currentBiome]);

  // Click Raycasting without triggering during camera orbit/pan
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
        }
      }
    }
  };

  const selectedDistance = selectedNode && user
    ? getDistanceMeters(user.location.lat, user.location.lng, selectedNode.lat, selectedNode.lng)
    : 999;

  const isWithinRange = selectedDistance <= 75;

  return (
    <div className="relative w-full h-full min-h-[500px] overflow-hidden bg-stone-950 select-none">
      {/* 3D WebGL Canvas Viewport */}
      <div
        ref={containerRef}
        onPointerDown={handlePointerDown}
        onPointerUp={handlePointerUp}
        className="w-full h-full cursor-grab active:cursor-grabbing"
      />

      {/* Top HUD: Biome & Reconstructed Map Status Bar */}
      <div className="absolute top-3 left-3 right-3 z-10 max-w-xl mx-auto space-y-2 pointer-events-auto">
        <div className="bg-stone-900/95 backdrop-blur-md border border-amber-800/60 rounded-2xl p-2.5 sm:p-3 shadow-2xl flex items-center justify-between gap-2.5 text-stone-100">
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className="w-10 h-10 rounded-xl flex items-center justify-center shadow-inner flex-shrink-0"
              style={{ backgroundColor: biomeInfo.color + '30', border: `1.5px solid ${biomeInfo.color}` }}
            >
              <Sparkles className="w-5 h-5" style={{ color: biomeInfo.color }} />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-xs sm:text-sm font-bold uppercase tracking-wider text-amber-400 font-medieval truncate">
                  {biomeInfo.name}
                </span>
                <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-950/80 border border-emerald-500/50 text-emerald-300 font-mono font-bold">
                  {isLoadingMap ? 'Carregando...' : 'Mapa 3D'}
                </span>
              </div>
              <p className="text-[10px] sm:text-[11px] text-stone-400 truncate flex items-center gap-1">
                <Route className="w-3 h-3 text-amber-400 inline" />
                <span>{featureSet?.roads.length || 0} Vias</span>
                <span>•</span>
                <Trees className="w-3 h-3 text-emerald-400 inline" />
                <span>{featureSet?.terrains.length || 0} Zonas</span>
              </p>
            </div>
          </div>

          {/* Top Control Buttons */}
          <div className="flex items-center gap-1.5 flex-shrink-0">
            <button
              onClick={() => user && loadMapReconstruction(user.location.lat, user.location.lng, true)}
              disabled={isLoadingMap}
              className="p-2 rounded-xl bg-stone-800 hover:bg-stone-700 border border-stone-700 text-stone-300 hover:text-amber-400 transition cursor-pointer disabled:opacity-50"
              title="Recarregar Mapa 3D"
            >
              <RefreshCw className={`w-4 h-4 ${isLoadingMap ? 'animate-spin text-amber-400' : ''}`} />
            </button>

            <button
              onClick={onOpenCustomizer}
              className="px-3 py-1.5 rounded-xl bg-gradient-to-r from-amber-500 to-yellow-500 hover:from-amber-400 hover:to-yellow-400 text-stone-950 text-xs font-black shadow-lg flex items-center gap-1.5 transition active:scale-95 cursor-pointer"
              title="Personalizar Boneco 3D"
            >
              <User className="w-4 h-4" />
              <span className="hidden sm:inline">Customizar 3D</span>
            </button>
          </div>
        </div>

        {/* Current Terrain & Road Badge */}
        <div className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl bg-stone-950/85 backdrop-blur-md border border-stone-800 text-[11px] shadow-lg">
          <div className="flex items-center gap-2 truncate">
            {terrainInfo.terrain === 'road' ? (
              <Route className="w-3.5 h-3.5 text-yellow-400 flex-shrink-0" />
            ) : terrainInfo.terrain === 'water' || terrainInfo.terrain === 'river' || terrainInfo.terrain === 'lake' ? (
              <Droplets className="w-3.5 h-3.5 text-cyan-400 flex-shrink-0" />
            ) : terrainInfo.terrain === 'park' || terrainInfo.terrain === 'forest' ? (
              <Trees className="w-3.5 h-3.5 text-emerald-400 flex-shrink-0" />
            ) : (
              <Compass className="w-3.5 h-3.5 text-amber-400 flex-shrink-0" />
            )}
            <span className="text-stone-300 font-medium truncate">
              Posição:{' '}
              <strong className="text-amber-300 font-bold">
                {terrainInfo.name || terrainInfo.description}
              </strong>
            </span>
          </div>

          {/* Current Altitude/Zoom Badge */}
          <div className="flex items-center gap-1.5">
            <span className="text-[10px] font-bold text-amber-400 bg-amber-950/80 px-2 py-0.5 rounded border border-amber-600/60 font-mono whitespace-nowrap">
              {zoomStageInfo.icon} {Math.round(currentCameraDist)}m
            </span>
          </div>
        </div>
      </div>

      {/* Floating 3D Map Controls Suite (Right Side) */}
      <div className="absolute top-28 right-3 z-20 flex flex-col items-center gap-2 pointer-events-auto">
        {/* Centralizar Câmera no Jogador */}
        <button
          onClick={() => handleCenterOnPlayer()}
          className="p-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-stone-950 font-black shadow-2xl transition active:scale-95 cursor-pointer flex flex-col items-center gap-0.5"
          title="Centralizar Câmera no Jogador"
        >
          <Crosshair className="w-5 h-5" />
          <span className="text-[8px] font-black uppercase tracking-tighter">Centro</span>
        </button>

        {/* Reset North Compass */}
        <button
          onClick={handleResetNorth}
          className="p-2 rounded-xl bg-stone-900/95 hover:bg-stone-800 border border-stone-700 text-stone-300 hover:text-amber-400 shadow-xl transition active:scale-95 cursor-pointer flex flex-col items-center"
          title="Alinhar ao Norte"
        >
          <Compass className="w-4 h-4" />
          <span className="text-[8px] font-black text-amber-300">N</span>
        </button>

        {/* Zoom In (+) */}
        <button
          onClick={() => handleZoomDelta(-18)}
          className="p-2.5 rounded-xl bg-stone-900/95 hover:bg-stone-800 border border-stone-700 text-stone-200 shadow-xl transition active:scale-95 cursor-pointer hover:text-amber-400"
          title="Aproximar Zoom (+)"
        >
          <ZoomIn className="w-4 h-4" />
        </button>

        {/* Zoom Out (-) */}
        <button
          onClick={() => handleZoomDelta(18)}
          className="p-2.5 rounded-xl bg-stone-900/95 hover:bg-stone-800 border border-stone-700 text-stone-200 shadow-xl transition active:scale-95 cursor-pointer hover:text-amber-400"
          title="Afastar Zoom (-)"
        >
          <ZoomOut className="w-4 h-4" />
        </button>

        {/* Quick Zoom Mode Presets */}
        <div className="flex flex-col gap-1 bg-stone-950/90 border border-stone-800 rounded-xl p-1 shadow-lg">
          <button
            onClick={() => handleSetZoomPreset('solo')}
            className={`px-2 py-1 rounded text-[10px] font-bold transition cursor-pointer ${
              zoomStageInfo.mode === 'solo' ? 'bg-amber-500 text-stone-950 shadow' : 'text-stone-400 hover:text-stone-200'
            }`}
            title="Modo Terceira Pessoa"
          >
            Solo
          </button>
          <button
            onClick={() => handleSetZoomPreset('tatico')}
            className={`px-2 py-1 rounded text-[10px] font-bold transition cursor-pointer ${
              zoomStageInfo.mode === 'tatico' ? 'bg-amber-500 text-stone-950 shadow' : 'text-stone-400 hover:text-stone-200'
            }`}
            title="Modo Tático Isométrico"
          >
            Tático
          </button>
          <button
            onClick={() => handleSetZoomPreset('mapa')}
            className={`px-2 py-1 rounded text-[10px] font-bold transition cursor-pointer ${
              zoomStageInfo.mode === 'mapa' ? 'bg-amber-500 text-stone-950 shadow' : 'text-stone-400 hover:text-stone-200'
            }`}
            title="Modo Visão Cartográfica Geral"
          >
            Mapa
          </button>
        </div>
      </div>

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
    </div>
  );
};
