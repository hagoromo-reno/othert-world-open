import * as THREE from 'three';
import { ARK_ISLAND_DINOSAURS } from '../data/arkDinosaurDatabase';
import { BiomeType } from '../types/game';
import { DinoSpeciesConfig, LiveDinosaur } from '../types/dinosaur';
import { getDinoKinematics, DinoKinematics } from './dinosaurAIEngine';
import { getTerrainElevationAt, METER_SCALE } from './threeMapMeshGenerator';
import {
  dinoAssetManager,
  getSpeciesBaseArchetype,
  DinoAnimatedInstance,
  getDinoGrowthFactor,
  DinoVitalState,
} from './dinosaurModelManager';

export interface Dinosaur3DModel {
  group: THREE.Group;
  dino: LiveDinosaur;
  config: DinoSpeciesConfig;
  kinematics: DinoKinematics;
  targetPos: THREE.Vector3;
  targetRotY: number;
  animatedInstance?: DinoAnimatedInstance | null;
  animate: (time: number, delta: number, biome?: BiomeType) => void;
  updateStats: (dino: LiveDinosaur) => void;
  flashHit: (isTorpor?: boolean) => void;
  rebase: (deltaX: number, deltaZ: number) => void;
  dispose: () => void;
}

export function getDinoPhysicalRadius(speciesId: string, scale: number = 1.0): number {
  const config = ARK_ISLAND_DINOSAURS[speciesId];
  if (!config) return 2.8 * scale;
  if (config.archetype === 'sauropod' || config.id === 'bronto') {
    return 9.2; // 9.2m radius (~18.4m body length clearance for colossal sauropods)
  }
  if (config.id === 'giga' || config.id === 'spino' || config.id === 't_rex') {
    return 5.2; // 5.2m radius for apex predators
  }
  if (
    config.archetype === 'theropod_large' ||
    config.id === 'mammoth' ||
    config.id === 'quetzal'
  ) {
    return 4.2;
  }
  if (config.id === 'stego' || config.id === 'trike' || config.id === 'ankylosaurus' || config.id === 'carno') {
    return 3.5;
  }
  if (config.archetype === 'avian_small' || config.id === 'dodo' || config.id === 'dilophosaurus') {
    return 1.4;
  }
  return 2.6;
}

function createMat(color: string | number, roughness = 0.7, metalness = 0.05): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color: new THREE.Color(color),
    roughness,
    metalness,
    flatShading: true,
  });
}

export function build3DDinosaur(dino: LiveDinosaur): Dinosaur3DModel {
  const config = ARK_ISLAND_DINOSAURS[dino.speciesId] || ARK_ISLAND_DINOSAURS.parasaur;
  const group = new THREE.Group();
  group.name = `dino_${dino.id}`;

  const scale = dino.scale || config.scale || 1.0;
  group.scale.set(scale, scale, scale);

  const primaryColor = dino.primaryColor || config.primaryColor;
  const secondaryColor = dino.secondaryColor || config.secondaryColor;
  const bellyColor = config.bellyColor;
  const accentColor = dino.accentColor || config.accentColor;
  const eyeColor = config.eyeColor || '#f59e0b';

  const matPrimary = createMat(primaryColor);
  const matSecondary = createMat(secondaryColor);
  const matBelly = createMat(bellyColor);
  const matAccent = createMat(accentColor);
  const matEye = new THREE.MeshBasicMaterial({ color: new THREE.Color(eyeColor) });
  const matClaw = createMat('#1c1917', 0.4, 0.2);
  const matBone = createMat('#fef08a', 0.5, 0.1);

  // Hierarchy containers for procedural fallback animations
  const rootGroup = new THREE.Group();
  group.add(rootGroup);

  // Instantiation of Rigged & Animated FBX Model if available
  let animatedInstance: DinoAnimatedInstance | null = null;
  const arch = getSpeciesBaseArchetype(dino.speciesId);
  if (arch) {
    if (dinoAssetManager.isLoaded(arch)) {
      animatedInstance = dinoAssetManager.createInstance(dino);
      if (animatedInstance) {
        group.add(animatedInstance.group);
        rootGroup.visible = false;
      }
    } else {
      dinoAssetManager
        .loadArchetype(arch)
        .then(() => {
          if (!animatedInstance) {
            animatedInstance = dinoAssetManager.createInstance(dino);
            if (animatedInstance) {
              group.add(animatedInstance.group);
              rootGroup.visible = false;
            }
          }
        })
        .catch(() => {
          // Keep procedural fallback visible
        });
    }
  }

  const bodyGroup = new THREE.Group();
  rootGroup.add(bodyGroup);

  const neckHeadGroup = new THREE.Group();
  const tailGroup = new THREE.Group();
  const leftArmGroup = new THREE.Group();
  const rightArmGroup = new THREE.Group();
  const leftLegGroup = new THREE.Group();
  const rightLegGroup = new THREE.Group();
  const leftWingGroup = new THREE.Group();
  const rightWingGroup = new THREE.Group();
  const jawGroup = new THREE.Group();

  // Floating HUD (Level, Name, HP Bar)
  const hudCanvas = document.createElement('canvas');
  hudCanvas.width = 256;
  hudCanvas.height = 80;
  const hudTexture = new THREE.CanvasTexture(hudCanvas);
  const hudMaterial = new THREE.SpriteMaterial({
    map: hudTexture,
    transparent: true,
    depthTest: false,
  });
  const hudSprite = new THREE.Sprite(hudMaterial);
  hudSprite.scale.set(2.8, 0.88, 1);
  group.add(hudSprite);

  const updateHudCanvas = (currentDino: LiveDinosaur) => {
    const ctx = hudCanvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, 256, 80);

    const isDead = currentDino.isDead || currentDino.state === 'dead' || currentDino.hp <= 0;
    const isSleeping =
      currentDino.isUnconscious ||
      currentDino.state === 'sleeping' ||
      currentDino.torpor >= (currentDino.maxTorpor || 100) * 0.75;

    // Background pill
    if (isDead) {
      ctx.fillStyle = 'rgba(28, 25, 23, 0.94)';
      ctx.strokeStyle = '#ef4444';
    } else if (isSleeping) {
      ctx.fillStyle = 'rgba(46, 16, 101, 0.92)';
      ctx.strokeStyle = '#c084fc';
    } else {
      ctx.fillStyle = 'rgba(12, 10, 9, 0.85)';
      ctx.strokeStyle =
        config.temperament === 'aggressive' || config.temperament === 'pack_hunter'
          ? '#ef4444'
          : config.temperament === 'defensive' || config.temperament === 'territorial'
          ? '#f59e0b'
          : '#22c55e';
    }
    ctx.lineWidth = 3;
    
    // Rounded rect
    const r = 12;
    ctx.beginPath();
    ctx.moveTo(r, 6);
    ctx.lineTo(256 - r, 6);
    ctx.quadraticCurveTo(256, 6, 256, 6 + r);
    ctx.lineTo(256, 74 - r);
    ctx.quadraticCurveTo(256, 74, 256 - r, 74);
    ctx.lineTo(r, 74);
    ctx.quadraticCurveTo(0, 74, 0, 74 - r);
    ctx.lineTo(0, 6 + r);
    ctx.quadraticCurveTo(0, 6, r, 6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    if (isDead) {
      // Carcass Banner
      ctx.fillStyle = '#f87171';
      ctx.font = 'bold 14px sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(`☠️ Carcaça: ${config.name}`, 12, 26);

      ctx.fillStyle = '#facc15';
      ctx.font = 'bold 12px sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(`Nv.${currentDino.level}`, 244, 26);

      ctx.fillStyle = '#e2e8f0';
      ctx.font = 'bold 12px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('🥩 Toque para Coletar Recursos', 128, 48);

      ctx.fillStyle = '#94a3b8';
      ctx.font = 'italic 10px sans-serif';
      ctx.fillText('(Carne, Couro, Ossos e Troféu)', 128, 64);
    } else if (isSleeping) {
      // Sleeping Banner
      ctx.fillStyle = '#e9d5ff';
      ctx.font = 'bold 14px sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(`💤 ${config.name} (Dormindo)`, 12, 24);

      ctx.fillStyle = '#facc15';
      ctx.font = 'bold 12px sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(`Nv.${currentDino.level}`, 244, 24);

      // Torpor full bar
      const torporRatio = Math.max(0.75, Math.min(1, currentDino.torpor / (currentDino.maxTorpor || 100)));
      ctx.fillStyle = '#3b0764';
      ctx.fillRect(12, 34, 232, 10);
      ctx.fillStyle = '#c084fc';
      ctx.fillRect(12, 34, 232 * torporRatio, 10);

      ctx.fillStyle = '#d8b4fe';
      ctx.font = 'bold 11px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('✨ INCONSCIENTE - Pronto p/ Domesticar!', 128, 62);
    } else {
      // Normal Alive HUD
      // Name and Level
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 15px sans-serif';
      ctx.textAlign = 'left';
      const dietEmoji = config.diet === 'carnivore' ? '🥩' : config.diet === 'herbivore' ? '🌿' : '🐟';
      const coupleTag = currentDino.partnerId ? ' 💕Casal' : '';
      const herdTag = currentDino.herdId
        ? currentDino.isHerdLeader
          ? (config.diet === 'carnivore' ? ' 👑Alfa' : ' ⭐Líder')
          : (config.diet === 'carnivore' ? ' 🐾Alcatéia' : ' 🛡️Bando')
        : '';
      const growth = getDinoGrowthFactor(currentDino.level || 10, !!currentDino.isHerdLeader);
      ctx.fillText(`${dietEmoji} ${config.name} (${growth.stageName})${coupleTag}${herdTag}`, 12, 26);

      ctx.fillStyle = '#facc15';
      ctx.font = 'bold 13px sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(`Nv.${currentDino.level}`, 244, 26);

      // HP Bar
      const hpRatio = Math.max(0, Math.min(1, currentDino.hp / currentDino.maxHp));
      ctx.fillStyle = '#292524';
      ctx.fillRect(12, 36, 232, 14);

      const hpGrad = ctx.createLinearGradient(12, 0, 244, 0);
      if (hpRatio > 0.5) {
        hpGrad.addColorStop(0, '#22c55e');
        hpGrad.addColorStop(1, '#4ade80');
      } else if (hpRatio > 0.25) {
        hpGrad.addColorStop(0, '#eab308');
        hpGrad.addColorStop(1, '#fde047');
      } else {
        hpGrad.addColorStop(0, '#ef4444');
        hpGrad.addColorStop(1, '#f87171');
      }
      ctx.fillStyle = hpGrad;
      ctx.fillRect(12, 36, 232 * hpRatio, 14);

      // Torpor Bar if partially sedated
      if (currentDino.torpor > 0) {
        const torporRatio = Math.max(0, Math.min(1, currentDino.torpor / (currentDino.maxTorpor || 100)));
        ctx.fillStyle = '#581c87';
        ctx.fillRect(12, 54, 232, 8);
        ctx.fillStyle = '#a855f7';
        ctx.fillRect(12, 54, 232 * torporRatio, 8);
      } else {
        // AI State text
        ctx.fillStyle = '#a8a29e';
        ctx.font = 'italic 11px sans-serif';
        ctx.textAlign = 'center';
        const deathTag = currentDino.fightsToTheDeath ? ' • 💀Feroz' : '';
        const isCrippled = currentDino.hp <= (currentDino.maxHp || 100) * 0.25;
        const isTired =
          (currentDino.torpor && currentDino.torpor >= (currentDino.maxTorpor || 100) * 0.35) ||
          (currentDino.stamina !== undefined && currentDino.stamina <= (currentDino.maxStamina || 100) * 0.20);
        const vitalTag = isCrippled ? ' • 🩸Abatido' : isTired ? ' • 💨Cansado' : '';

        const statePt =
          currentDino.state === 'grazing'
            ? '🌿 Pastando em área verde'
            : currentDino.state === 'hunting'
            ? '⚔️ Caçando presa!'
            : currentDino.state === 'fleeing'
            ? '🏃 Fugindo em pânico!'
            : currentDino.state === 'defending_herd'
            ? '🛡️ Defendendo território/par!'
            : currentDino.state === 'attacking'
            ? '💥 Em Combate!'
            : currentDino.state === 'resting'
            ? '🍗 Satisfeito / Descansando'
            : currentDino.state === 'migrating'
            ? '🐾 Migrando com o bando'
            : '🐾 Patrulhando território';
        ctx.fillText(`${statePt}${deathTag}${vitalTag}`, 128, 62);
      }
    }

    hudTexture.needsUpdate = true;
  };

  updateHudCanvas(dino);

  // Position HUD sprite above dino depending on archetype and growth factor
  const dinoGrowth = getDinoGrowthFactor(dino.level || 10, !!dino.isHerdLeader);
  let hudY = 2.4 * dinoGrowth.scaleMultiplier;

  // =========================================================================
  // ARCHETYPE 1: THEROPOD LARGE & SMALL (T-Rex, Spino, Carno, Raptor, Dilo...)
  // =========================================================================
  if (config.archetype === 'theropod_large' || config.archetype === 'theropod_small') {
    const isLarge = config.archetype === 'theropod_large';
    const isSpino = config.id === 'spino';
    const isCarno = config.id === 'carno';
    const isRaptor = config.id === 'raptor';
    const isDilo = config.id === 'dilophosaurus';

    bodyGroup.position.set(0, isLarge ? 1.4 : 0.8, 0);
    hudY = (isLarge ? 3.6 : 2.2) * dinoGrowth.scaleMultiplier;

    // Torso / Pelvis
    const torsoGeo = new THREE.BoxGeometry(isLarge ? 1.3 : 0.7, isLarge ? 1.4 : 0.7, isLarge ? 2.4 : 1.2);
    const torso = new THREE.Mesh(torsoGeo, matPrimary);
    torso.castShadow = true;
    bodyGroup.add(torso);

    // Belly plate
    const bellyGeo = new THREE.BoxGeometry(isLarge ? 1.0 : 0.5, isLarge ? 0.6 : 0.3, isLarge ? 2.0 : 1.0);
    const belly = new THREE.Mesh(bellyGeo, matBelly);
    belly.position.y = isLarge ? -0.5 : -0.25;
    bodyGroup.add(belly);

    // Spino Dorsal Sail
    if (isSpino) {
      const sailGroup = new THREE.Group();
      sailGroup.position.set(0, 1.2, 0);
      const sailGeo = new THREE.CylinderGeometry(0.08, 0.1, 2.2, 8);
      const sailClothGeo = new THREE.PlaneGeometry(2.4, 1.8, 4, 4);
      const sailMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(accentColor),
        side: THREE.DoubleSide,
        roughness: 0.5,
        flatShading: true,
      });
      const sailMesh = new THREE.Mesh(sailClothGeo, sailMat);
      sailMesh.rotation.y = Math.PI / 2;
      sailMesh.position.y = 0.6;
      sailGroup.add(sailMesh);
      bodyGroup.add(sailGroup);
    }

    // Neck & Head
    neckHeadGroup.position.set(0, isLarge ? 0.6 : 0.3, isLarge ? 1.1 : 0.55);
    bodyGroup.add(neckHeadGroup);

    const neckGeo = new THREE.BoxGeometry(isLarge ? 0.8 : 0.4, isLarge ? 0.9 : 0.45, isLarge ? 1.0 : 0.5);
    const neck = new THREE.Mesh(neckGeo, matPrimary);
    neck.position.set(0, isLarge ? 0.4 : 0.2, isLarge ? 0.4 : 0.2);
    neck.rotation.x = -Math.PI / 6;
    neckHeadGroup.add(neck);

    // Skull
    const headGeo = new THREE.BoxGeometry(isLarge ? 0.9 : 0.45, isLarge ? 0.8 : 0.4, isLarge ? 1.4 : 0.7);
    const head = new THREE.Mesh(headGeo, matPrimary);
    head.position.set(0, isLarge ? 0.8 : 0.4, isLarge ? 1.0 : 0.5);
    neckHeadGroup.add(head);

    // Carno Brow Horns
    if (isCarno) {
      const hornGeo = new THREE.ConeGeometry(0.18, 0.5, 5);
      const lHorn = new THREE.Mesh(hornGeo, matBone);
      lHorn.position.set(-0.35, 1.3, 1.0);
      lHorn.rotation.set(-Math.PI / 4, 0, -Math.PI / 6);
      neckHeadGroup.add(lHorn);

      const rHorn = new THREE.Mesh(hornGeo, matBone);
      rHorn.position.set(0.35, 1.3, 1.0);
      rHorn.rotation.set(-Math.PI / 4, 0, Math.PI / 6);
      neckHeadGroup.add(rHorn);
    }

    // Dilo Neck Frill
    if (isDilo) {
      const frillGeo = new THREE.CircleGeometry(0.65, 8, 0, Math.PI);
      const frillMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(accentColor),
        side: THREE.DoubleSide,
        roughness: 0.6,
      });
      const lFrill = new THREE.Mesh(frillGeo, frillMat);
      lFrill.rotation.set(0, -Math.PI / 3, -Math.PI / 2);
      lFrill.position.set(-0.3, 0.5, 0.4);
      neckHeadGroup.add(lFrill);

      const rFrill = new THREE.Mesh(frillGeo, frillMat);
      rFrill.rotation.set(0, Math.PI / 3, Math.PI / 2);
      rFrill.position.set(0.3, 0.5, 0.4);
      neckHeadGroup.add(rFrill);
    }

    // Lower Jaw
    jawGroup.position.set(0, isLarge ? 0.45 : 0.22, isLarge ? 1.0 : 0.5);
    neckHeadGroup.add(jawGroup);

    const jawGeo = new THREE.BoxGeometry(isLarge ? 0.75 : 0.38, isLarge ? 0.25 : 0.12, isLarge ? 1.3 : 0.65);
    const jaw = new THREE.Mesh(jawGeo, matSecondary);
    jaw.position.set(0, -0.1, 0);
    jawGroup.add(jaw);

    // Eyes
    const eyeGeo = new THREE.SphereGeometry(isLarge ? 0.12 : 0.06, 6, 6);
    const lEye = new THREE.Mesh(eyeGeo, matEye);
    lEye.position.set(isLarge ? -0.46 : -0.24, isLarge ? 0.95 : 0.48, isLarge ? 1.2 : 0.6);
    neckHeadGroup.add(lEye);

    const rEye = new THREE.Mesh(eyeGeo, matEye);
    rEye.position.set(isLarge ? 0.46 : 0.24, isLarge ? 0.95 : 0.48, isLarge ? 1.2 : 0.6);
    neckHeadGroup.add(rEye);

    // Arms
    const armGeo = new THREE.BoxGeometry(isLarge ? 0.18 : 0.12, isLarge ? 0.5 : 0.35, isLarge ? 0.18 : 0.12);
    leftArmGroup.position.set(isLarge ? -0.7 : -0.38, isLarge ? 0.1 : 0.05, isLarge ? 0.8 : 0.4);
    const lArmMesh = new THREE.Mesh(armGeo, matPrimary);
    lArmMesh.position.y = -0.2;
    leftArmGroup.add(lArmMesh);
    bodyGroup.add(leftArmGroup);

    rightArmGroup.position.set(isLarge ? 0.7 : 0.38, isLarge ? 0.1 : 0.05, isLarge ? 0.8 : 0.4);
    const rArmMesh = new THREE.Mesh(armGeo, matPrimary);
    rArmMesh.position.y = -0.2;
    rightArmGroup.add(rArmMesh);
    bodyGroup.add(rightArmGroup);

    // Tail
    tailGroup.position.set(0, isLarge ? 0.3 : 0.15, isLarge ? -1.2 : -0.6);
    bodyGroup.add(tailGroup);

    const t1Geo = new THREE.BoxGeometry(isLarge ? 0.9 : 0.45, isLarge ? 0.8 : 0.4, isLarge ? 1.5 : 0.75);
    const t1 = new THREE.Mesh(t1Geo, matPrimary);
    t1.position.z = isLarge ? -0.75 : -0.38;
    tailGroup.add(t1);

    const t2Geo = new THREE.BoxGeometry(isLarge ? 0.5 : 0.25, isLarge ? 0.45 : 0.22, isLarge ? 1.8 : 0.9);
    const t2 = new THREE.Mesh(t2Geo, matSecondary);
    t2.position.z = isLarge ? -2.2 : -1.1;
    tailGroup.add(t2);

    // Raptor Tail Feathers
    if (isRaptor) {
      const featherGeo = new THREE.PlaneGeometry(0.8, 0.4);
      const featherMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(accentColor),
        side: THREE.DoubleSide,
      });
      const featherMesh = new THREE.Mesh(featherGeo, featherMat);
      featherMesh.rotation.x = Math.PI / 2;
      featherMesh.position.z = -1.9;
      tailGroup.add(featherMesh);
    }

    // Legs (Pelvis to Feet)
    const thighGeo = new THREE.BoxGeometry(isLarge ? 0.55 : 0.28, isLarge ? 1.0 : 0.5, isLarge ? 0.7 : 0.35);
    const shinGeo = new THREE.BoxGeometry(isLarge ? 0.35 : 0.18, isLarge ? 1.1 : 0.55, isLarge ? 0.4 : 0.2);
    const footGeo = new THREE.BoxGeometry(isLarge ? 0.45 : 0.22, isLarge ? 0.2 : 0.1, isLarge ? 0.7 : 0.35);

    // Left Leg
    leftLegGroup.position.set(isLarge ? -0.75 : -0.4, isLarge ? 1.2 : 0.6, 0);
    const lThigh = new THREE.Mesh(thighGeo, matPrimary);
    lThigh.position.y = isLarge ? -0.4 : -0.2;
    leftLegGroup.add(lThigh);

    const lShin = new THREE.Mesh(shinGeo, matSecondary);
    lShin.position.set(0, isLarge ? -1.0 : -0.5, isLarge ? -0.1 : -0.05);
    leftLegGroup.add(lShin);

    const lFoot = new THREE.Mesh(footGeo, matClaw);
    lFoot.position.set(0, isLarge ? -1.4 : -0.7, isLarge ? 0.15 : 0.08);
    leftLegGroup.add(lFoot);
    rootGroup.add(leftLegGroup);

    // Right Leg
    rightLegGroup.position.set(isLarge ? 0.75 : 0.4, isLarge ? 1.2 : 0.6, 0);
    const rThigh = new THREE.Mesh(thighGeo, matPrimary);
    rThigh.position.y = isLarge ? -0.4 : -0.2;
    rightLegGroup.add(rThigh);

    const rShin = new THREE.Mesh(shinGeo, matSecondary);
    rShin.position.set(0, isLarge ? -1.0 : -0.5, isLarge ? -0.1 : -0.05);
    rightLegGroup.add(rShin);

    const rFoot = new THREE.Mesh(footGeo, matClaw);
    rFoot.position.set(0, isLarge ? -1.4 : -0.7, isLarge ? 0.15 : 0.08);
    rightLegGroup.add(rFoot);
    rootGroup.add(rightLegGroup);
  }

  // =========================================================================
  // ARCHETYPE 2: SAUROPODS (Brontosaurus, Diplodocus)
  // =========================================================================
  else if (config.archetype === 'sauropod') {
    bodyGroup.position.set(0, 1.8, 0);
    hudY = 5.2;

    // Massive Barrel Torso
    const torsoGeo = new THREE.BoxGeometry(2.4, 2.2, 4.2);
    const torso = new THREE.Mesh(torsoGeo, matPrimary);
    torso.castShadow = true;
    bodyGroup.add(torso);

    // Long Majestic Neck
    neckHeadGroup.position.set(0, 1.2, 2.0);
    bodyGroup.add(neckHeadGroup);

    const neck1Geo = new THREE.CylinderGeometry(0.7, 1.1, 2.8, 7);
    const neck1 = new THREE.Mesh(neck1Geo, matPrimary);
    neck1.position.set(0, 1.2, 0.8);
    neck1.rotation.x = Math.PI / 4;
    neckHeadGroup.add(neck1);

    const neck2Geo = new THREE.CylinderGeometry(0.45, 0.7, 3.2, 7);
    const neck2 = new THREE.Mesh(neck2Geo, matSecondary);
    neck2.position.set(0, 2.8, 1.6);
    neck2.rotation.x = Math.PI / 6;
    neckHeadGroup.add(neck2);

    // Small Head
    const headGeo = new THREE.BoxGeometry(0.7, 0.6, 1.1);
    const head = new THREE.Mesh(headGeo, matPrimary);
    head.position.set(0, 4.2, 2.2);
    neckHeadGroup.add(head);

    // Long Whip Tail
    tailGroup.position.set(0, 0.4, -2.1);
    bodyGroup.add(tailGroup);

    const tail1Geo = new THREE.CylinderGeometry(0.6, 1.0, 3.0, 7);
    const tail1 = new THREE.Mesh(tail1Geo, matPrimary);
    tail1.position.set(0, -0.4, -1.4);
    tail1.rotation.x = -Math.PI / 3;
    tailGroup.add(tail1);

    const tail2Geo = new THREE.CylinderGeometry(0.2, 0.6, 3.8, 6);
    const tail2 = new THREE.Mesh(tail2Geo, matSecondary);
    tail2.position.set(0, -1.2, -4.2);
    tail2.rotation.x = -Math.PI / 2.5;
    tailGroup.add(tail2);

    // 4 Pillar Legs
    const legPillarGeo = new THREE.CylinderGeometry(0.45, 0.55, 1.9, 8);

    // Front Left
    leftArmGroup.position.set(-1.1, 0.9, 1.3);
    const flLeg = new THREE.Mesh(legPillarGeo, matPrimary);
    flLeg.position.y = -0.9;
    leftArmGroup.add(flLeg);
    rootGroup.add(leftArmGroup);

    // Front Right
    rightArmGroup.position.set(1.1, 0.9, 1.3);
    const frLeg = new THREE.Mesh(legPillarGeo, matPrimary);
    frLeg.position.y = -0.9;
    rightArmGroup.add(frLeg);
    rootGroup.add(rightArmGroup);

    // Back Left
    leftLegGroup.position.set(-1.1, 0.9, -1.3);
    const blLeg = new THREE.Mesh(legPillarGeo, matPrimary);
    blLeg.position.y = -0.9;
    leftLegGroup.add(blLeg);
    rootGroup.add(leftLegGroup);

    // Back Right
    rightLegGroup.position.set(1.1, 0.9, -1.3);
    const brLeg = new THREE.Mesh(legPillarGeo, matPrimary);
    brLeg.position.y = -0.9;
    rightLegGroup.add(brLeg);
    rootGroup.add(rightLegGroup);
  }

  // =========================================================================
  // ARCHETYPE 3: CERATOPSIANS (Triceratops)
  // =========================================================================
  else if (config.archetype === 'ceratopsian') {
    bodyGroup.position.set(0, 1.2, 0);
    hudY = 3.0;

    // Sturdy Body
    const torsoGeo = new THREE.BoxGeometry(1.6, 1.4, 2.6);
    const torso = new THREE.Mesh(torsoGeo, matPrimary);
    torso.castShadow = true;
    bodyGroup.add(torso);

    // Head with Frill and 3 Horns
    neckHeadGroup.position.set(0, 0.2, 1.3);
    bodyGroup.add(neckHeadGroup);

    // Bone Frill (Shield)
    const frillGeo = new THREE.CylinderGeometry(1.2, 0.9, 0.2, 8);
    const frill = new THREE.Mesh(frillGeo, matPrimary);
    frill.rotation.x = Math.PI / 3;
    frill.position.set(0, 0.6, 0.2);
    neckHeadGroup.add(frill);

    // Beak / Head base
    const headGeo = new THREE.BoxGeometry(1.0, 0.8, 1.2);
    const head = new THREE.Mesh(headGeo, matSecondary);
    head.position.set(0, 0.1, 0.7);
    neckHeadGroup.add(head);

    // 2 Brow Horns
    const browHornGeo = new THREE.ConeGeometry(0.14, 1.1, 6);
    const lHorn = new THREE.Mesh(browHornGeo, matBone);
    lHorn.position.set(-0.38, 0.8, 0.9);
    lHorn.rotation.x = Math.PI / 4;
    neckHeadGroup.add(lHorn);

    const rHorn = new THREE.Mesh(browHornGeo, matBone);
    rHorn.position.set(0.38, 0.8, 0.9);
    rHorn.rotation.x = Math.PI / 4;
    neckHeadGroup.add(rHorn);

    // 1 Nose Horn
    const noseHornGeo = new THREE.ConeGeometry(0.12, 0.65, 6);
    const nHorn = new THREE.Mesh(noseHornGeo, matBone);
    nHorn.position.set(0, 0.4, 1.4);
    nHorn.rotation.x = Math.PI / 6;
    neckHeadGroup.add(nHorn);

    // Tail
    tailGroup.position.set(0, 0.1, -1.3);
    bodyGroup.add(tailGroup);
    const tailGeo = new THREE.ConeGeometry(0.5, 1.6, 6);
    const tailMesh = new THREE.Mesh(tailGeo, matSecondary);
    tailMesh.rotation.x = -Math.PI / 2.4;
    tailMesh.position.z = -0.8;
    tailGroup.add(tailMesh);

    // 4 Sturdy Legs
    const legGeo = new THREE.CylinderGeometry(0.35, 0.4, 1.2, 7);
    leftArmGroup.position.set(-0.85, 0.6, 0.9);
    const flLeg = new THREE.Mesh(legGeo, matPrimary);
    flLeg.position.y = -0.5;
    leftArmGroup.add(flLeg);
    rootGroup.add(leftArmGroup);

    rightArmGroup.position.set(0.85, 0.6, 0.9);
    const frLeg = new THREE.Mesh(legGeo, matPrimary);
    frLeg.position.y = -0.5;
    rightArmGroup.add(frLeg);
    rootGroup.add(rightArmGroup);

    leftLegGroup.position.set(-0.85, 0.6, -0.9);
    const blLeg = new THREE.Mesh(legGeo, matPrimary);
    blLeg.position.y = -0.5;
    leftLegGroup.add(blLeg);
    rootGroup.add(leftLegGroup);

    rightLegGroup.position.set(0.85, 0.6, -0.9);
    const brLeg = new THREE.Mesh(legGeo, matPrimary);
    brLeg.position.y = -0.5;
    rightLegGroup.add(brLeg);
    rootGroup.add(rightLegGroup);
  }

  // =========================================================================
  // ARCHETYPE 4: THYREOPHORANS (Stegosaurus, Ankylosaurus, Doedicurus)
  // =========================================================================
  else if (config.archetype === 'thyreophoran') {
    const isStego = config.id === 'stego';
    const isAnky = config.id === 'ankylosaurus';

    bodyGroup.position.set(0, 1.1, 0);
    hudY = isStego ? 3.2 : 2.4;

    // Body
    const torsoGeo = new THREE.BoxGeometry(isAnky ? 1.8 : 1.4, 1.2, 2.4);
    const torso = new THREE.Mesh(torsoGeo, matPrimary);
    torso.castShadow = true;
    bodyGroup.add(torso);

    // Stegosaurus Dorsal Plates
    if (isStego) {
      const plateGeo = new THREE.BoxGeometry(0.08, 0.9, 0.7);
      for (let i = -1.0; i <= 1.0; i += 0.45) {
        const pLeft = new THREE.Mesh(plateGeo, matAccent);
        pLeft.position.set(-0.25, 0.9 + Math.sin(i * 2) * 0.2, i);
        pLeft.rotation.z = -0.15;
        bodyGroup.add(pLeft);

        const pRight = new THREE.Mesh(plateGeo, matAccent);
        pRight.position.set(0.25, 0.9 + Math.cos(i * 2) * 0.2, i + 0.2);
        pRight.rotation.z = 0.15;
        bodyGroup.add(pRight);
      }
    }

    // Ankylosaurus Spiked Carapace
    if (isAnky) {
      const spikeGeo = new THREE.ConeGeometry(0.16, 0.4, 5);
      for (let x = -0.8; x <= 0.8; x += 0.4) {
        for (let z = -0.8; z <= 0.8; z += 0.4) {
          const spike = new THREE.Mesh(spikeGeo, matAccent);
          spike.position.set(x, 0.65, z);
          bodyGroup.add(spike);
        }
      }
    }

    // Head
    neckHeadGroup.position.set(0, 0.1, 1.2);
    bodyGroup.add(neckHeadGroup);
    const headGeo = new THREE.BoxGeometry(0.6, 0.5, 0.8);
    const head = new THREE.Mesh(headGeo, matSecondary);
    head.position.set(0, -0.1, 0.4);
    neckHeadGroup.add(head);

    // Tail
    tailGroup.position.set(0, 0.1, -1.2);
    bodyGroup.add(tailGroup);

    const tailGeo = new THREE.BoxGeometry(0.5, 0.4, 1.8);
    const tailMesh = new THREE.Mesh(tailGeo, matPrimary);
    tailMesh.position.z = -0.9;
    tailGroup.add(tailMesh);

    // Stego Thagomizer (4 spikes)
    if (isStego) {
      const thagGeo = new THREE.ConeGeometry(0.1, 0.8, 5);
      const s1 = new THREE.Mesh(thagGeo, matBone);
      s1.position.set(-0.35, 0.2, -1.8);
      s1.rotation.set(0, 0, -Math.PI / 2.5);
      tailGroup.add(s1);

      const s2 = new THREE.Mesh(thagGeo, matBone);
      s2.position.set(0.35, 0.2, -1.8);
      s2.rotation.set(0, 0, Math.PI / 2.5);
      tailGroup.add(s2);
    }

    // Anky Tail Club
    if (isAnky) {
      const clubGeo = new THREE.SphereGeometry(0.45, 7, 7);
      const club = new THREE.Mesh(clubGeo, matBone);
      club.position.set(0, 0, -1.8);
      tailGroup.add(club);
    }

    // 4 Legs
    const legGeo = new THREE.CylinderGeometry(0.3, 0.35, 1.1, 7);
    leftArmGroup.position.set(-0.75, 0.55, 0.8);
    const flLeg = new THREE.Mesh(legGeo, matPrimary);
    flLeg.position.y = -0.45;
    leftArmGroup.add(flLeg);
    rootGroup.add(leftArmGroup);

    rightArmGroup.position.set(0.75, 0.55, 0.8);
    const frLeg = new THREE.Mesh(legGeo, matPrimary);
    frLeg.position.y = -0.45;
    rightArmGroup.add(frLeg);
    rootGroup.add(rightArmGroup);

    leftLegGroup.position.set(-0.75, 0.55, -0.8);
    const blLeg = new THREE.Mesh(legGeo, matPrimary);
    blLeg.position.y = -0.45;
    leftLegGroup.add(blLeg);
    rootGroup.add(leftLegGroup);

    rightLegGroup.position.set(0.75, 0.55, -0.8);
    const brLeg = new THREE.Mesh(legGeo, matPrimary);
    brLeg.position.y = -0.45;
    rightLegGroup.add(brLeg);
    rootGroup.add(rightLegGroup);
  }

  // =========================================================================
  // ARCHETYPE 5: HADROSAURS & AGILE BIPEDS (Parasaur, Pachy, Iguanodon)
  // =========================================================================
  else if (config.archetype === 'hadrosaur') {
    const isParasaur = config.id === 'parasaur';
    const isPachy = config.id === 'pachy';

    bodyGroup.position.set(0, 1.2, 0);
    hudY = 2.7;

    const torsoGeo = new THREE.BoxGeometry(1.0, 1.1, 2.0);
    const torso = new THREE.Mesh(torsoGeo, matPrimary);
    bodyGroup.add(torso);

    // Neck & Head
    neckHeadGroup.position.set(0, 0.5, 0.9);
    bodyGroup.add(neckHeadGroup);

    const neckGeo = new THREE.BoxGeometry(0.5, 0.8, 0.6);
    const neck = new THREE.Mesh(neckGeo, matPrimary);
    neck.position.set(0, 0.3, 0.2);
    neck.rotation.x = -Math.PI / 8;
    neckHeadGroup.add(neck);

    const headGeo = new THREE.BoxGeometry(0.55, 0.5, 0.8);
    const head = new THREE.Mesh(headGeo, matSecondary);
    head.position.set(0, 0.7, 0.5);
    neckHeadGroup.add(head);

    // Parasaur Backward Tubular Crest
    if (isParasaur) {
      const crestGeo = new THREE.CylinderGeometry(0.12, 0.22, 1.3, 7);
      const crest = new THREE.Mesh(crestGeo, matAccent);
      crest.position.set(0, 0.95, 0.0);
      crest.rotation.x = -Math.PI / 3;
      neckHeadGroup.add(crest);
    }

    // Pachycephalosaurus Dome Skull
    if (isPachy) {
      const domeGeo = new THREE.SphereGeometry(0.35, 7, 7);
      const dome = new THREE.Mesh(domeGeo, matBone);
      dome.position.set(0, 0.9, 0.5);
      neckHeadGroup.add(dome);
    }

    // Tail
    tailGroup.position.set(0, 0.2, -1.0);
    bodyGroup.add(tailGroup);
    const tailGeo = new THREE.ConeGeometry(0.4, 2.2, 6);
    const tailMesh = new THREE.Mesh(tailGeo, matPrimary);
    tailMesh.rotation.x = -Math.PI / 2.2;
    tailMesh.position.z = -1.1;
    tailGroup.add(tailMesh);

    // Legs
    const thighGeo = new THREE.BoxGeometry(0.4, 0.8, 0.5);
    const shinGeo = new THREE.BoxGeometry(0.25, 0.8, 0.3);

    leftLegGroup.position.set(-0.55, 0.9, -0.2);
    const lThigh = new THREE.Mesh(thighGeo, matPrimary);
    lThigh.position.y = -0.3;
    leftLegGroup.add(lThigh);
    const lShin = new THREE.Mesh(shinGeo, matSecondary);
    lShin.position.set(0, -0.8, 0.1);
    leftLegGroup.add(lShin);
    rootGroup.add(leftLegGroup);

    rightLegGroup.position.set(0.55, 0.9, -0.2);
    const rThigh = new THREE.Mesh(thighGeo, matPrimary);
    rThigh.position.y = -0.3;
    rightLegGroup.add(rThigh);
    const rShin = new THREE.Mesh(shinGeo, matSecondary);
    rShin.position.set(0, -0.8, 0.1);
    rightLegGroup.add(rShin);
    rootGroup.add(rightLegGroup);
  }

  // =========================================================================
  // ARCHETYPE 6: FLYERS / PTEROSAURS (Pteranodon, Quetzal)
  // =========================================================================
  else if (config.archetype === 'pterosaur') {
    const isQuetzal = config.id === 'quetzal';
    bodyGroup.position.set(0, 2.5, 0); // elevated
    hudY = 3.8;

    // Aerodynamic Body
    const torsoGeo = new THREE.BoxGeometry(0.6, 0.5, 1.4);
    const torso = new THREE.Mesh(torsoGeo, matPrimary);
    bodyGroup.add(torso);

    // Head with Long Beak & Crest
    neckHeadGroup.position.set(0, 0.2, 0.7);
    bodyGroup.add(neckHeadGroup);

    const headGeo = new THREE.BoxGeometry(0.35, 0.35, 0.6);
    const head = new THREE.Mesh(headGeo, matSecondary);
    neckHeadGroup.add(head);

    const beakGeo = new THREE.ConeGeometry(0.16, 1.2, 5);
    const beak = new THREE.Mesh(beakGeo, matAccent);
    beak.rotation.x = Math.PI / 2;
    beak.position.set(0, 0, 0.9);
    neckHeadGroup.add(beak);

    const crestGeo = new THREE.ConeGeometry(0.14, 1.0, 5);
    const crest = new THREE.Mesh(crestGeo, matAccent);
    crest.rotation.x = -Math.PI / 2.5;
    crest.position.set(0, 0.3, -0.5);
    neckHeadGroup.add(crest);

    // Broad Wings
    const wingSpan = isQuetzal ? 4.5 : 2.6;
    const wingGeo = new THREE.PlaneGeometry(wingSpan, 1.2, 4, 2);
    const wingMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(accentColor),
      side: THREE.DoubleSide,
      roughness: 0.6,
    });

    leftWingGroup.position.set(-0.3, 0.1, 0);
    const lWing = new THREE.Mesh(wingGeo, wingMat);
    lWing.rotation.set(Math.PI / 2, 0, -Math.PI / 2);
    lWing.position.x = -wingSpan / 2;
    leftWingGroup.add(lWing);
    bodyGroup.add(leftWingGroup);

    rightWingGroup.position.set(0.3, 0.1, 0);
    const rWing = new THREE.Mesh(wingGeo, wingMat);
    rWing.rotation.set(Math.PI / 2, 0, Math.PI / 2);
    rWing.position.x = wingSpan / 2;
    rightWingGroup.add(rWing);
    bodyGroup.add(rightWingGroup);
  }

  // =========================================================================
  // ARCHETYPE 7: SMALL AVIAN (Dodo)
  // =========================================================================
  else if (config.archetype === 'avian_small') {
    bodyGroup.position.set(0, 0.45, 0);
    hudY = 1.3;

    // Round Plump Body
    const torsoGeo = new THREE.SphereGeometry(0.35, 7, 7);
    const torso = new THREE.Mesh(torsoGeo, matPrimary);
    bodyGroup.add(torso);

    // Head and hooked beak
    neckHeadGroup.position.set(0, 0.3, 0.25);
    bodyGroup.add(neckHeadGroup);

    const headGeo = new THREE.SphereGeometry(0.2, 6, 6);
    const head = new THREE.Mesh(headGeo, matSecondary);
    neckHeadGroup.add(head);

    const beakGeo = new THREE.ConeGeometry(0.1, 0.35, 5);
    const beak = new THREE.Mesh(beakGeo, matAccent);
    beak.rotation.x = Math.PI / 2.3;
    beak.position.set(0, -0.05, 0.25);
    neckHeadGroup.add(beak);

    // Tiny Stubby Wings
    const wingGeo = new THREE.BoxGeometry(0.08, 0.2, 0.25);
    leftWingGroup.position.set(-0.35, 0.05, 0);
    const lWing = new THREE.Mesh(wingGeo, matSecondary);
    leftWingGroup.add(lWing);
    bodyGroup.add(leftWingGroup);

    rightWingGroup.position.set(0.35, 0.05, 0);
    const rWing = new THREE.Mesh(wingGeo, matSecondary);
    rightWingGroup.add(rWing);
    bodyGroup.add(rightWingGroup);

    // 2 Little Legs
    const legGeo = new THREE.CylinderGeometry(0.06, 0.06, 0.4, 5);
    leftLegGroup.position.set(-0.15, 0.3, 0);
    const lLeg = new THREE.Mesh(legGeo, matAccent);
    lLeg.position.y = -0.2;
    leftLegGroup.add(lLeg);
    rootGroup.add(leftLegGroup);

    rightLegGroup.position.set(0.15, 0.3, 0);
    const rLeg = new THREE.Mesh(legGeo, matAccent);
    rLeg.position.y = -0.2;
    rightLegGroup.add(rLeg);
    rootGroup.add(rightLegGroup);
  }

  // =========================================================================
  // ARCHETYPE 8: REPTILE & CROC / MAMMALS (Sarco, Titanoboa, Mammoth...)
  // =========================================================================
  else {
    // Mammal / Croc general sturdy quad/reptile setup
    const isMammoth = config.id === 'mammoth';
    const isCrocodile = config.id === 'sarcosuchus';

    bodyGroup.position.set(0, isMammoth ? 1.5 : 0.7, 0);
    hudY = isMammoth ? 3.8 : 2.0;

    const torsoGeo = new THREE.BoxGeometry(isMammoth ? 1.8 : 1.3, isMammoth ? 1.6 : 0.7, isMammoth ? 2.6 : 2.8);
    const torso = new THREE.Mesh(torsoGeo, matPrimary);
    bodyGroup.add(torso);

    neckHeadGroup.position.set(0, isMammoth ? 0.4 : 0.1, isMammoth ? 1.3 : 1.4);
    bodyGroup.add(neckHeadGroup);

    const headGeo = new THREE.BoxGeometry(isMammoth ? 1.0 : 0.8, isMammoth ? 0.9 : 0.4, isMammoth ? 1.2 : 1.5);
    const head = new THREE.Mesh(headGeo, matSecondary);
    neckHeadGroup.add(head);

    // Mammoth Curved Tusks & Trunk
    if (isMammoth) {
      const tuskGeo = new THREE.TorusGeometry(0.7, 0.1, 6, 12, Math.PI / 1.5);
      const lTusk = new THREE.Mesh(tuskGeo, matBone);
      lTusk.rotation.set(Math.PI / 2, 0, Math.PI / 4);
      lTusk.position.set(-0.5, -0.3, 0.8);
      neckHeadGroup.add(lTusk);

      const rTusk = new THREE.Mesh(tuskGeo, matBone);
      rTusk.rotation.set(Math.PI / 2, 0, -Math.PI / 4);
      rTusk.position.set(0.5, -0.3, 0.8);
      neckHeadGroup.add(rTusk);

      const trunkGeo = new THREE.CylinderGeometry(0.2, 0.35, 1.4, 7);
      const trunk = new THREE.Mesh(trunkGeo, matPrimary);
      trunk.position.set(0, -0.7, 0.7);
      trunk.rotation.x = Math.PI / 6;
      neckHeadGroup.add(trunk);
    }

    tailGroup.position.set(0, 0, isMammoth ? -1.3 : -1.4);
    bodyGroup.add(tailGroup);
    const tailGeo = new THREE.ConeGeometry(0.4, 2.0, 6);
    const tailMesh = new THREE.Mesh(tailGeo, matPrimary);
    tailMesh.rotation.x = -Math.PI / 2.2;
    tailMesh.position.z = -1.0;
    tailGroup.add(tailMesh);

    // Legs
    const legGeo = new THREE.CylinderGeometry(isMammoth ? 0.35 : 0.22, isMammoth ? 0.4 : 0.26, isMammoth ? 1.4 : 0.7, 7);
    leftArmGroup.position.set(-0.8, isMammoth ? 0.7 : 0.35, 0.9);
    const flLeg = new THREE.Mesh(legGeo, matPrimary);
    flLeg.position.y = -0.5;
    leftArmGroup.add(flLeg);
    rootGroup.add(leftArmGroup);

    rightArmGroup.position.set(0.8, isMammoth ? 0.7 : 0.35, 0.9);
    const frLeg = new THREE.Mesh(legGeo, matPrimary);
    frLeg.position.y = -0.5;
    rightArmGroup.add(frLeg);
    rootGroup.add(rightArmGroup);

    leftLegGroup.position.set(-0.8, isMammoth ? 0.7 : 0.35, -0.9);
    const blLeg = new THREE.Mesh(legGeo, matPrimary);
    blLeg.position.y = -0.5;
    leftLegGroup.add(blLeg);
    rootGroup.add(leftLegGroup);

    rightLegGroup.position.set(0.8, isMammoth ? 0.7 : 0.35, -0.9);
    const brLeg = new THREE.Mesh(legGeo, matPrimary);
    brLeg.position.y = -0.5;
    rightLegGroup.add(brLeg);
    rootGroup.add(rightLegGroup);
  }

  hudSprite.position.set(0, hudY, 0);

  const kinematics = getDinoKinematics(config);
  const targetPos = new THREE.Vector3();
  let targetRotY = 0;

  // The AI publishes geographic snapshots at a much lower frequency than the
  // renderer. Keep a short visual segment between snapshots so the creature
  // travels at a constant pace instead of accelerating toward a point, stopping,
  // and then starting again on the next simulation tick.
  const lastTargetPos = new THREE.Vector3().copy(targetPos);
  const movementStartPos = new THREE.Vector3();
  const movementEndPos = new THREE.Vector3();
  let movementStartTime = 0;
  let movementDuration = 0;
  let hasMovementSegment = false;

  // Base Y height for torso depending on archetype
  const baseTorsoY =
    config.archetype === 'sauropod'
      ? 3.2
      : config.archetype === 'theropod_large'
      ? 1.4
      : config.archetype === 'ceratopsian' || config.archetype === 'thyreophoran'
      ? 1.1
      : config.archetype === 'hadrosaur'
      ? 1.1
      : config.archetype === 'theropod_small'
      ? 0.8
      : config.archetype === 'avian_small'
      ? 0.45
      : 0.8;

  // =========================================================================
  // DYNAMIC THREE.JS PROCEDURAL ANIMATION & 60 FPS CONTINUOUS LOCOMOTION LOOP
  // =========================================================================
  const animate = (time: number, delta: number, biome: BiomeType = 'primeval_forest') => {
    const isDead = dino.isDead || dino.state === 'dead' || dino.hp <= 0;
    const isSleeping =
      dino.isUnconscious ||
      dino.state === 'sleeping' ||
      dino.torpor >= (dino.maxTorpor || 100) * 0.75;
    const isMotionLocked = isDead || isSleeping;

    // 1. Vitality & Fatigue State (Healthy / Tired / Crippled)
    let vitalState: DinoVitalState = 'healthy';
    if (dino.hp <= (dino.maxHp || 100) * 0.25) {
      vitalState = 'crippled'; // Abatido / Muito Ferido
    } else if (
      (dino.torpor && dino.torpor >= (dino.maxTorpor || 100) * 0.35) ||
      (dino.stamina !== undefined && dino.stamina <= (dino.maxStamina || 100) * 0.20)
    ) {
      vitalState = 'tired'; // Cansado / Sedado
    }

    // Dynamic base locomotion speed based on behavior, size growth, and vitality
    const growth = getDinoGrowthFactor(dino.level || 10, !!dino.isHerdLeader);
    const isHuntingOrRunning = dino.state === 'hunting' || dino.state === 'fleeing' || dino.state === 'attacking';
    let baseLocomotionSpeed = (isHuntingOrRunning ? kinematics.sprintSpeed : kinematics.walkSpeed) * growth.scaleMultiplier;

    if (vitalState === 'crippled') {
      baseLocomotionSpeed *= 0.35;
    } else if (vitalState === 'tired') {
      baseLocomotionSpeed *= 0.55;
    }

    // 2. Continuous Proportional Locomotion (Zero sliding sideways & zero teleport snapping)
    const distToTarget = Math.hypot(targetPos.x - group.position.x, targetPos.z - group.position.z);

    const isLocomotingState = dino.state === 'patrolling' || dino.state === 'hunting' || dino.state === 'fleeing';
    const serverSpeed = dino.currentSpeed !== undefined && dino.currentSpeed > 0
      ? dino.currentSpeed
      : (isLocomotingState ? (isHuntingOrRunning ? kinematics.sprintSpeed : kinematics.walkSpeed) : 0);

    if (distToTarget > 25.0) {
      // Coordinate jump / teleport: snap to target
      group.position.copy(targetPos);
    } else if (!isMotionLocked && distToTarget > 0.02) {
      const visualMoveSpeed = Math.max(serverSpeed, 0.8) * METER_SCALE;
      // Gentle catchup if lagging slightly behind server packet (up to 1.35x),
      // maintaining steady, uniform stride throughout the 300ms window without stopping:
      const catchupFactor = distToTarget > visualMoveSpeed * 0.35
        ? Math.min(1.35, distToTarget / (visualMoveSpeed * 0.30))
        : 1.0;

      const step = Math.min(distToTarget, visualMoveSpeed * catchupFactor * delta);
      const nx = (targetPos.x - group.position.x) / distToTarget;
      const nz = (targetPos.z - group.position.z) / distToTarget;

      group.position.x += nx * step;
      group.position.z += nz * step;

      // Always align target heading directly along the physical vector of travel!
      targetRotY = Math.atan2(nx, nz);
    }

    // Continuous, uninterrupted locomotion speed:
    // While the creature is in an active movement state (patrolling, hunting, fleeing),
    // keep its steady walk/run pace without dropping to 0 between intermediate waypoints!
    // When the server transitions to resting, grazing, attacking, or dead, speed drops to 0 -> graceful fade to idle.
    const isStationaryState = dino.state === 'grazing' || dino.state === 'resting' || dino.state === 'attacking' || isDead || isSleeping;
    const animLocomotionSpeed = !isStationaryState && !isMotionLocked && serverSpeed > 0 ? serverSpeed : 0;

    // 3. Smooth & Natural Heading Alignment (Damped Angular Turn)
    // Turns quickly and organically so the creature never slides sideways like a crab!
    let diffAngle = (targetRotY - group.rotation.y) % (Math.PI * 2);
    if (diffAngle > Math.PI) diffAngle -= Math.PI * 2;
    if (diffAngle < -Math.PI) diffAngle += Math.PI * 2;

    const turnRateMultiplier = vitalState === 'crippled' ? 0.5 : vitalState === 'tired' ? 0.75 : 1.0;
    const turnDamping = Math.min(1.0, kinematics.turnRate * 2.8 * turnRateMultiplier * delta);
    group.rotation.y += diffAngle * turnDamping;

    // 4. STRICT TERRAIN ELEVATION CLAMPING (Guarantees feet never clip below ground)
    const groundElev = getTerrainElevationAt(group.position.x, group.position.z, biome);
    const isFlyer = config.archetype === 'pterosaur';
    const altitude = isFlyer ? (dino.altitude || 14) + Math.sin(time * 1.5) * 1.2 : 0;
    
    // Dynamically upgrade to Rigged & Animated FBX Model as soon as cached
    if (!animatedInstance && arch && dinoAssetManager.isLoaded(arch)) {
      animatedInstance = dinoAssetManager.createInstance(dino);
      if (animatedInstance) {
        group.add(animatedInstance.group);
        rootGroup.visible = false;
      }
    }

    // Animate Rigged & Animated FBX Model if present
    if (animatedInstance) {
      if (isDead) {
        animatedInstance.group.rotation.z = -Math.PI / 2.0;
        animatedInstance.group.position.y = -0.35;
        group.position.y = groundElev + 0.12;
        hudSprite.position.set(0, hudY * 0.55, 0);
        return;
      }
      if (isSleeping) {
        animatedInstance.group.rotation.z = -Math.PI / 2.2;
        animatedInstance.group.position.y = -0.3;
        const breatheOffset = Math.sin(time * 0.8) * 0.02;
        group.position.y = groundElev + 0.15 + breatheOffset;
        hudSprite.position.set(0, hudY * 0.65, 0);
        return;
      }

      animatedInstance.group.rotation.z = 0;
      animatedInstance.group.position.y = 0;
      hudSprite.position.set(0, hudY, 0);
      group.position.y = groundElev + altitude + kinematics.groundOffset;

      const isCombatOrRun = (dino.state === 'hunting' || dino.state === 'fleeing') && vitalState === 'healthy';
      const isAttacking = dino.state === 'attacking' || !!((dino as any).isAttacking || (dino.lastDamageTaken && dino.lastDamageTaken > 0));

      animatedInstance.update(delta, animLocomotionSpeed, isCombatOrRun, isAttacking, vitalState);
      return;
    }

    if (isDead) {
      // Dead Carcass on Ground (ragdoll collapse)
      rootGroup.rotation.z = -Math.PI / 2.0;
      rootGroup.position.y = -0.35;
      group.position.y = groundElev + 0.12;
      leftLegGroup.rotation.x = 0;
      rightLegGroup.rotation.x = 0;
      leftArmGroup.rotation.x = 0;
      rightArmGroup.rotation.x = 0;
      neckHeadGroup.rotation.x = Math.PI / 3;
      neckHeadGroup.rotation.y = 0;
      jawGroup.rotation.x = 0;
      tailGroup.rotation.y = 0;
      tailGroup.rotation.x = 0;
      hudSprite.position.set(0, hudY * 0.55, 0);
      return;
    }

    if (isSleeping) {
      // Sleeping Posture on Ground (breathing slowly on side)
      rootGroup.rotation.z = -Math.PI / 2.2;
      rootGroup.position.y = -0.3;
      const breatheOffset = Math.sin(time * 0.8) * 0.02;
      group.position.y = groundElev + 0.15 + breatheOffset;
      leftLegGroup.rotation.x = 0.15;
      rightLegGroup.rotation.x = -0.15;
      leftArmGroup.rotation.x = 0.1;
      rightArmGroup.rotation.x = -0.1;
      neckHeadGroup.rotation.x = Math.PI / 3.8 + Math.sin(time * 0.8) * 0.02;
      neckHeadGroup.rotation.y = 0;
      jawGroup.rotation.x = 0;
      tailGroup.rotation.y = Math.sin(time * 0.4) * 0.05;
      hudSprite.position.set(0, hudY * 0.65, 0);
      return;
    }

    // Reset upright posture for living/active creatures
    rootGroup.rotation.z = 0;
    rootGroup.position.y = 0;
    hudSprite.position.set(0, hudY, 0);
    group.position.y = groundElev + altitude + kinematics.groundOffset;

    // 4. Stride Kinematics Proportionate to Creature Mass & Leg Length
    const isMovingProcedural = animLocomotionSpeed > 0.2;
    const effectiveSpeed = isMovingProcedural ? animLocomotionSpeed : 0;
    const strideFrequency = Math.max(0.7, (effectiveSpeed / kinematics.legScale) * 3.2);
    const animTime = time * strideFrequency;

    if (isMovingProcedural) {
      const legSwing = Math.sin(animTime) * 0.52;
      leftLegGroup.rotation.x = legSwing;
      rightLegGroup.rotation.x = -legSwing;
      leftArmGroup.rotation.x = -legSwing;
      rightArmGroup.rotation.x = legSwing;

      // Natural vertical bobbing
      bodyGroup.position.y = baseTorsoY + Math.sin(animTime * 2) * 0.03;
    } else {
      // Idle resting posture
      leftLegGroup.rotation.x = 0;
      rightLegGroup.rotation.x = 0;
      leftArmGroup.rotation.x = 0;
      rightArmGroup.rotation.x = 0;
      bodyGroup.position.y = baseTorsoY + Math.sin(time * 1.2) * 0.01;
    }

    // 5. Tail Counter-balancing Sway
    tailGroup.rotation.y = Math.sin(animTime * 0.6) * 0.32;
    tailGroup.rotation.x = Math.sin(animTime * 1.2) * 0.08;

    // 6. Wing Flapping for Aerial & Avian Species
    if (config.archetype === 'pterosaur') {
      const flapAngle = Math.sin(time * 7.5) * 0.65;
      leftWingGroup.rotation.z = flapAngle;
      rightWingGroup.rotation.z = -flapAngle;
    } else if (config.archetype === 'avian_small') {
      const flapAngle = Math.sin(time * 11.0) * 0.35;
      leftWingGroup.rotation.z = flapAngle;
      rightWingGroup.rotation.z = -flapAngle;
    }

    // 7. Behavioral Animations (Grazing, Roaring, Combat)
    if (dino.state === 'grazing') {
      neckHeadGroup.rotation.x = Math.PI / 4.2 + Math.sin(time * 1.8) * 0.06;
    } else if (dino.state === 'roaring' || dino.state === 'attacking') {
      neckHeadGroup.rotation.x = -Math.PI / 5 + Math.sin(time * 5.5) * 0.12;
      jawGroup.rotation.x = Math.PI / 4;
    } else {
      neckHeadGroup.rotation.x = Math.sin(time * 1.2) * 0.06;
      neckHeadGroup.rotation.y = Math.sin(time * 0.7) * 0.22;
      jawGroup.rotation.x = 0;
    }
  };

  const updateStats = (updatedDino: LiveDinosaur) => {
    dino.hp = updatedDino.hp;
    dino.maxHp = updatedDino.maxHp;
    dino.torpor = updatedDino.torpor;
    dino.maxTorpor = updatedDino.maxTorpor;
    dino.isUnconscious = updatedDino.isUnconscious;
    dino.isDead = updatedDino.isDead;
    dino.state = updatedDino.state;
    dino.isTamed = updatedDino.isTamed;
    dino.tameProgress = updatedDino.tameProgress;
    dino.currentSpeed = updatedDino.currentSpeed;
    updateHudCanvas(updatedDino);
  };

  const rebase = (deltaX: number, deltaZ: number) => {
    group.position.x += deltaX;
    group.position.z += deltaZ;
    targetPos.x += deltaX;
    targetPos.z += deltaZ;
    lastTargetPos.x += deltaX;
    lastTargetPos.z += deltaZ;
    movementStartPos.x += deltaX;
    movementStartPos.z += deltaZ;
    movementEndPos.x += deltaX;
    movementEndPos.z += deltaZ;
  };

  const dispose = () => {
    if (animatedInstance) {
      animatedInstance.mixer.stopAllAction();
    }
    hudTexture.dispose();
    hudMaterial.dispose();
    group.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        mesh.geometry.dispose();
        if (Array.isArray(mesh.material)) {
          mesh.material.forEach((m) => m.dispose());
        } else {
          mesh.material.dispose();
        }
      }
    });
  };

  let hitFlashTimer: NodeJS.Timeout | null = null;
  const flashHit = (isTorpor: boolean = false) => {
    if (animatedInstance) {
      animatedInstance.flashHit(isTorpor);
    }
    const flashColor = new THREE.Color(isTorpor ? '#c084fc' : '#ff2222');
    group.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        if (mesh.material && (mesh.material as any).emissive) {
          (mesh.material as any).emissive.copy(flashColor);
          (mesh.material as any).emissiveIntensity = 0.95;
        }
      }
    });
    if (hitFlashTimer) clearTimeout(hitFlashTimer);
    hitFlashTimer = setTimeout(() => {
      group.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const mesh = obj as THREE.Mesh;
          if (mesh.material && (mesh.material as any).emissive) {
            (mesh.material as any).emissive.setHex(0x000000);
            (mesh.material as any).emissiveIntensity = 0.0;
          }
        }
      });
    }, 160);
  };

  return {
    group,
    dino,
    config,
    kinematics,
    targetPos,
    get targetRotY() {
      return targetRotY;
    },
    set targetRotY(val: number) {
      targetRotY = val;
    },
    get animatedInstance() {
      return animatedInstance;
    },
    animate,
    updateStats,
    flashHit,
    rebase,
    dispose,
  };
}
