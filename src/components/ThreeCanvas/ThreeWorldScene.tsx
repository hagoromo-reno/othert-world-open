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
} from 'lucide-react';
import { useGame } from '../../context/GameContext';
import { build3DCharacter, Character3DModel } from '../../utils/threeCharacterBuilder';
import { create3DResourceNode, create3DDungeonPortal, Node3DObject, Dungeon3DObject } from '../../utils/threeWorldObjects';
import { build3DDinosaur, Dinosaur3DModel } from '../../utils/threeDinosaurBuilder';
import { DEFAULT_CHARACTER_APPEARANCE } from '../../data/characterPresets';
import { BIOMES_INFO } from '../../data/gameData';
import { calculateCombatLevel, getDistanceMeters } from '../../utils/gameMath';
import { BiomeType, ResourceNode } from '../../types/game';
import { LiveDinosaur } from '../../types/dinosaur';
import { build3DMapTerrain, getTerrainElevationAt, METER_SCALE } from '../../utils/threeMapMeshGenerator';
import {
  fetchMapFeatures,
  detectTerrainAtCoordinates,
  generateRealMapTileCanvas,
} from '../../utils/osmMapService';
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
    dinos,
    selectDino,
    openDossier,
    activeCompanion,
    setIsCompanionModalOpen,
    isStealthActive,
    respawnInvisibilityRemaining,
    returnToGps,
    hasMovedVirtually,
  } = useGame();

  const containerRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const player3DRef = useRef<Character3DModel | null>(null);
  const nodes3DMapRef = useRef<Map<string, Node3DObject>>(new Map());
  const dungeons3DMapRef = useRef<Map<string, Dungeon3DObject>>(new Map());
  const dinos3DMapRef = useRef<Map<string, Dinosaur3DModel>>(new Map());
  const companion3DRef = useRef<Dinosaur3DModel | null>(null);
  const companionAuraRef = useRef<THREE.Mesh | null>(null);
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

      // Smooth streaming: rebuild if moved > 80m or initial/force reload
      if (!force && lastMapFetchCoordRef.current.lat !== 0 && distMoved < 80) {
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

        setFeatureSet(features);

        // ALWAYS center coordinate projection around the exact features anchor coordinates (features.centerLat, features.centerLng)
        // to prevent any drifting, shifting, or warp misalignment when player moves relative to the cache grid!
        const anchorLat = features.centerLat;
        const anchorLng = features.centerLng;
        worldAnchorRef.current = { lat: anchorLat, lng: anchorLng };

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
    [currentBiome]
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
  }, [nodes, dungeons, dinos, activeCompanion, user?.location.lat, user?.location.lng, currentBiome, featureSet]);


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
