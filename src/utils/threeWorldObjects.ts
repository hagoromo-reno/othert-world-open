import * as THREE from 'three';
import { BiomeType, Dungeon, ResourceNode, SkillType } from '../types/game';

export interface Node3DObject {
  group: THREE.Group;
  node: ResourceNode;
  rangeCircle: THREE.Mesh;
  animate: (time: number, isGatheringThisNode: boolean) => void;
  dispose: () => void;
}

export interface Dungeon3DObject {
  group: THREE.Group;
  dungeon: Dungeon;
  animate: (time: number) => void;
  dispose: () => void;
}

function createMat(color: string | number, roughness = 0.6, metalness = 0.1): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color: new THREE.Color(color),
    roughness,
    metalness,
    flatShading: true,
  });
}

// 1. Build 3D Tree (Woodcutting)
export function create3DTree(node: ResourceNode, biome: BiomeType): Node3DObject {
  const group = new THREE.Group();
  group.name = `node_${node.id}`;

  let trunkColor = '#78350f';
  let leafColor = '#15803d';
  let leafAccentColor = '#22c55e';

  if (biome === 'redwood_highlands') {
    trunkColor = '#991b1b';
    leafColor = '#c2410c';
    leafAccentColor = '#ea580c';
  } else if (biome === 'volcanic_crags') {
    trunkColor = '#292524';
    leafColor = '#7f1d1d';
    leafAccentColor = '#dc2626';
  } else if (biome === 'tundra_peaks') {
    trunkColor = '#44403c';
    leafColor = '#0f766e';
    leafAccentColor = '#e0f2fe';
  }

  // Trunk
  const trunkGeo = new THREE.CylinderGeometry(0.3, 0.45, 1.8, 7);
  const trunkMat = createMat(trunkColor, 0.9, 0.05);
  const trunk = new THREE.Mesh(trunkGeo, trunkMat);
  trunk.position.y = 0.9;
  trunk.castShadow = true;
  group.add(trunk);

  // Foliage tiers
  const foliageGroup = new THREE.Group();
  foliageGroup.position.y = 1.4;
  group.add(foliageGroup);

  const mat1 = createMat(leafColor, 0.7, 0.1);
  const mat2 = createMat(leafAccentColor, 0.7, 0.1);

  const f1 = new THREE.Mesh(new THREE.ConeGeometry(1.6, 1.4, 7), mat1);
  f1.position.y = 0.5;
  f1.castShadow = true;
  foliageGroup.add(f1);

  const f2 = new THREE.Mesh(new THREE.ConeGeometry(1.3, 1.3, 7), mat2);
  f2.position.y = 1.2;
  f2.castShadow = true;
  foliageGroup.add(f2);

  const f3 = new THREE.Mesh(new THREE.ConeGeometry(0.9, 1.1, 6), mat1);
  f3.position.y = 1.9;
  f3.castShadow = true;
  foliageGroup.add(f3);

  // Range Beacon Ring
  const rangeGeo = new THREE.RingGeometry(1.8, 2.0, 24);
  const rangeMat = new THREE.MeshBasicMaterial({
    color: 0x22c55e,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.5,
  });
  const rangeCircle = new THREE.Mesh(rangeGeo, rangeMat);
  rangeCircle.rotation.x = -Math.PI / 2;
  rangeCircle.position.y = 0.05;
  rangeCircle.visible = false;
  group.add(rangeCircle);

  return {
    group,
    node,
    rangeCircle,
    animate: (time, isGathering) => {
      // Wind sway
      foliageGroup.rotation.z = Math.sin(time * 1.5 + group.position.x) * 0.06;
      foliageGroup.rotation.x = Math.cos(time * 1.2 + group.position.z) * 0.04;

      if (isGathering) {
        // Shake vigorously on hit
        group.rotation.z = Math.sin(time * 25) * 0.08;
      } else {
        group.rotation.z = 0;
      }
    },
    dispose: () => {
      // Cleanup
    },
  };
}

// 2. Build 3D Ore Vein (Mining)
export function create3DOreRock(node: ResourceNode): Node3DObject {
  const group = new THREE.Group();
  group.name = `node_${node.id}`;

  let crystalColor = 0xf59e0b;
  let emissiveColor = 0xd97706;

  if (node.rarity === 'rare') {
    crystalColor = 0x38bdf8;
    emissiveColor = 0x0284c7;
  } else if (node.rarity === 'epic') {
    crystalColor = 0xc084fc;
    emissiveColor = 0x9333ea;
  } else if (node.rarity === 'legendary') {
    crystalColor = 0xfacc15;
    emissiveColor = 0xeab308;
  }

  // Base Rock
  const rockGeo = new THREE.DodecahedronGeometry(1.0, 1);
  const rockMat = createMat('#44403c', 0.8, 0.2);
  const rock = new THREE.Mesh(rockGeo, rockMat);
  rock.scale.set(1.4, 0.8, 1.2);
  rock.position.y = 0.5;
  rock.castShadow = true;
  group.add(rock);

  // Crystal Spikes jutting out
  const crystalMat = new THREE.MeshStandardMaterial({
    color: crystalColor,
    emissive: emissiveColor,
    emissiveIntensity: 0.6,
    roughness: 0.2,
    metalness: 0.6,
    flatShading: true,
  });

  const crystalsGroup = new THREE.Group();
  crystalsGroup.position.y = 0.6;
  group.add(crystalsGroup);

  const spikeGeo = new THREE.ConeGeometry(0.25, 0.9, 5);
  for (let i = 0; i < 5; i++) {
    const spike = new THREE.Mesh(spikeGeo, crystalMat);
    const angle = (i / 5) * Math.PI * 2;
    spike.position.set(Math.cos(angle) * 0.4, 0.2 + (i % 2) * 0.2, Math.sin(angle) * 0.4);
    spike.rotation.x = Math.sin(angle) * 0.4;
    spike.rotation.z = -Math.cos(angle) * 0.4;
    spike.castShadow = true;
    crystalsGroup.add(spike);
  }

  // Range Ring
  const rangeGeo = new THREE.RingGeometry(1.6, 1.8, 24);
  const rangeMat = new THREE.MeshBasicMaterial({
    color: 0xf59e0b,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.5,
  });
  const rangeCircle = new THREE.Mesh(rangeGeo, rangeMat);
  rangeCircle.rotation.x = -Math.PI / 2;
  rangeCircle.position.y = 0.05;
  rangeCircle.visible = false;
  group.add(rangeCircle);

  return {
    group,
    node,
    rangeCircle,
    animate: (time, isGathering) => {
      crystalMat.emissiveIntensity = 0.5 + Math.sin(time * 3) * 0.3;

      if (isGathering) {
        group.scale.set(
          1 + Math.sin(time * 30) * 0.05,
          1 + Math.cos(time * 30) * 0.05,
          1 + Math.sin(time * 30) * 0.05
        );
      } else {
        group.scale.set(1, 1, 1);
      }
    },
    dispose: () => {},
  };
}

// 3. Build 3D Fishing Spot (Water Ripples & Jumping Fish)
export function create3DFishingSpot(node: ResourceNode): Node3DObject {
  const group = new THREE.Group();
  group.name = `node_${node.id}`;

  // Water Disc
  const waterGeo = new THREE.CircleGeometry(1.4, 20);
  const waterMat = new THREE.MeshStandardMaterial({
    color: 0x0284c7,
    roughness: 0.1,
    metalness: 0.4,
    transparent: true,
    opacity: 0.85,
  });
  const water = new THREE.Mesh(waterGeo, waterMat);
  water.rotation.x = -Math.PI / 2;
  water.position.y = 0.06;
  group.add(water);

  // Ripple Rings
  const rippleGeo = new THREE.RingGeometry(0.6, 0.75, 20);
  const rippleMat = new THREE.MeshBasicMaterial({
    color: 0xbae6fd,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.6,
  });
  const ripple = new THREE.Mesh(rippleGeo, rippleMat);
  ripple.rotation.x = -Math.PI / 2;
  ripple.position.y = 0.08;
  group.add(ripple);

  // Jumping Fish Mesh
  const fishGroup = new THREE.Group();
  group.add(fishGroup);

  const fishBodyGeo = new THREE.ConeGeometry(0.18, 0.6, 6);
  const fishMat = createMat('#0ea5e9', 0.3, 0.5);
  const fish = new THREE.Mesh(fishBodyGeo, fishMat);
  fish.rotation.z = Math.PI / 2;
  fishGroup.add(fish);

  // Tail
  const tailGeo = new THREE.BoxGeometry(0.14, 0.18, 0.04);
  const tail = new THREE.Mesh(tailGeo, fishMat);
  tail.position.x = -0.35;
  fishGroup.add(tail);

  // Range Ring
  const rangeGeo = new THREE.RingGeometry(1.8, 2.0, 24);
  const rangeMat = new THREE.MeshBasicMaterial({
    color: 0x0284c7,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.5,
  });
  const rangeCircle = new THREE.Mesh(rangeGeo, rangeMat);
  rangeCircle.rotation.x = -Math.PI / 2;
  rangeCircle.position.y = 0.05;
  rangeCircle.visible = false;
  group.add(rangeCircle);

  return {
    group,
    node,
    rangeCircle,
    animate: (time) => {
      // Expanding ripple
      const rippleScale = (time * 0.8) % 1;
      ripple.scale.set(1 + rippleScale * 1.5, 1 + rippleScale * 1.5, 1);
      rippleMat.opacity = Math.max(0, 0.8 * (1 - rippleScale));

      // Fish jumping arc
      const fishCycle = (time * 0.9 + group.position.x) % 2.5;
      if (fishCycle < 1.0) {
        const t = fishCycle;
        fishGroup.visible = true;
        fishGroup.position.y = Math.sin(t * Math.PI) * 1.2;
        fishGroup.position.x = (t - 0.5) * 1.0;
        fishGroup.rotation.z = -(t - 0.5) * 2.0;
      } else {
        fishGroup.visible = false;
      }
    },
    dispose: () => {},
  };
}

// 4. Build 3D Foraging Bush / Flora
export function create3DForagingBush(node: ResourceNode): Node3DObject {
  const group = new THREE.Group();
  group.name = `node_${node.id}`;

  const bushGeo = new THREE.DodecahedronGeometry(0.8, 1);
  const bushMat = createMat('#65a30d', 0.8, 0.1);
  const bush = new THREE.Mesh(bushGeo, bushMat);
  bush.scale.set(1.2, 0.9, 1.1);
  bush.position.y = 0.55;
  bush.castShadow = true;
  group.add(bush);

  // Glowing berries
  const berryMat = new THREE.MeshStandardMaterial({
    color: 0xf43f5e,
    emissive: 0xe11d48,
    emissiveIntensity: 0.7,
    roughness: 0.3,
  });

  const berryGeo = new THREE.SphereGeometry(0.12, 6, 6);
  for (let i = 0; i < 6; i++) {
    const berry = new THREE.Mesh(berryGeo, berryMat);
    const ang = (i / 6) * Math.PI * 2;
    berry.position.set(Math.cos(ang) * 0.65, 0.6 + (i % 3) * 0.15, Math.sin(ang) * 0.65);
    group.add(berry);
  }

  // Range Ring
  const rangeGeo = new THREE.RingGeometry(1.5, 1.7, 24);
  const rangeMat = new THREE.MeshBasicMaterial({
    color: 0x84cc16,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.5,
  });
  const rangeCircle = new THREE.Mesh(rangeGeo, rangeMat);
  rangeCircle.rotation.x = -Math.PI / 2;
  rangeCircle.position.y = 0.05;
  rangeCircle.visible = false;
  group.add(rangeCircle);

  return {
    group,
    node,
    rangeCircle,
    animate: (time) => {
      bush.scale.y = 0.9 + Math.sin(time * 2) * 0.03;
    },
    dispose: () => {},
  };
}

// 5. Build 3D Hunting Beast (Wolf / Raptor Creature)
export function create3DHuntingBeast(node: ResourceNode): Node3DObject {
  const group = new THREE.Group();
  group.name = `node_${node.id}`;

  const beastMat = createMat('#ea580c', 0.7, 0.2);

  // Torso
  const bodyGeo = new THREE.BoxGeometry(0.6, 0.5, 1.1);
  const body = new THREE.Mesh(bodyGeo, beastMat);
  body.position.y = 0.6;
  body.castShadow = true;
  group.add(body);

  // Head
  const headGeo = new THREE.BoxGeometry(0.4, 0.4, 0.55);
  const head = new THREE.Mesh(headGeo, beastMat);
  head.position.set(0, 0.85, 0.6);
  head.castShadow = true;
  group.add(head);

  // Glowing eyes
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
  const eyeGeo = new THREE.BoxGeometry(0.08, 0.06, 0.06);

  const leftEye = new THREE.Mesh(eyeGeo, eyeMat);
  leftEye.position.set(-0.15, 0.9, 0.86);
  group.add(leftEye);

  const rightEye = new THREE.Mesh(eyeGeo, eyeMat);
  rightEye.position.set(0.15, 0.9, 0.86);
  group.add(rightEye);

  // Legs (4)
  const legGeo = new THREE.BoxGeometry(0.16, 0.45, 0.16);
  const positions = [
    [-0.24, 0.22, 0.35],
    [0.24, 0.22, 0.35],
    [-0.24, 0.22, -0.35],
    [0.24, 0.22, -0.35],
  ];

  positions.forEach(([x, y, z]) => {
    const leg = new THREE.Mesh(legGeo, beastMat);
    leg.position.set(x, y, z);
    leg.castShadow = true;
    group.add(leg);
  });

  // Range Ring
  const rangeGeo = new THREE.RingGeometry(1.6, 1.8, 24);
  const rangeMat = new THREE.MeshBasicMaterial({
    color: 0xea580c,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.5,
  });
  const rangeCircle = new THREE.Mesh(rangeGeo, rangeMat);
  rangeCircle.rotation.x = -Math.PI / 2;
  rangeCircle.position.y = 0.05;
  rangeCircle.visible = false;
  group.add(rangeCircle);

  return {
    group,
    node,
    rangeCircle,
    animate: (time) => {
      body.position.y = 0.6 + Math.sin(time * 3) * 0.03;
      head.rotation.x = Math.sin(time * 2) * 0.08;
    },
    dispose: () => {},
  };
}

// 6. Build 3D Dungeon Monolith Portal
export function create3DDungeonPortal(dungeon: Dungeon): Dungeon3DObject {
  const group = new THREE.Group();
  group.name = `dungeon_${dungeon.id}`;

  const monolithMat = createMat('#1c1917', 0.4, 0.6);
  const pillarGeo = new THREE.BoxGeometry(0.5, 2.8, 0.5);

  // 4 Pillars forming an ancient shrine
  for (let i = 0; i < 4; i++) {
    const angle = (i / 4) * Math.PI * 2;
    const pillar = new THREE.Mesh(pillarGeo, monolithMat);
    pillar.position.set(Math.cos(angle) * 1.5, 1.4, Math.sin(angle) * 1.5);
    pillar.rotation.y = angle;
    pillar.castShadow = true;
    group.add(pillar);
  }

  // Floating Vortex Ring
  const vortexGeo = new THREE.TorusGeometry(1.1, 0.15, 12, 24);
  const vortexMat = new THREE.MeshStandardMaterial({
    color: 0xe11d48,
    emissive: 0x9f1239,
    emissiveIntensity: 0.9,
    roughness: 0.2,
  });
  const vortex = new THREE.Mesh(vortexGeo, vortexMat);
  vortex.position.y = 1.6;
  group.add(vortex);

  // Floating skull icon or rune prism
  const runeGeo = new THREE.OctahedronGeometry(0.4, 0);
  const runeMat = new THREE.MeshBasicMaterial({ color: 0xffffff, wireframe: true });
  const rune = new THREE.Mesh(runeGeo, runeMat);
  rune.position.y = 1.6;
  group.add(rune);

  return {
    group,
    dungeon,
    animate: (time) => {
      vortex.rotation.z = time * 2.0;
      vortex.rotation.x = Math.sin(time * 1.2) * 0.3;
      rune.rotation.y = time * 1.5;
      rune.position.y = 1.6 + Math.sin(time * 2) * 0.15;
    },
    dispose: () => {},
  };
}

// Master node factory
export function create3DResourceNode(node: ResourceNode, biome: BiomeType): Node3DObject {
  switch (node.type) {
    case 'woodcutting':
      return create3DTree(node, biome);
    case 'mining':
      return create3DOreRock(node);
    case 'fishing':
      return create3DFishingSpot(node);
    case 'foraging':
      return create3DForagingBush(node);
    case 'hunting':
      return create3DHuntingBeast(node);
    default:
      return create3DOreRock(node);
  }
}
