import * as THREE from 'three';
import { CharacterAppearance, ArmorStyleType, HairStyleType, HeldToolType } from '../types/game';

export interface Character3DModel {
  root: THREE.Group;
  headGroup: THREE.Group;
  torsoGroup: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  capeMesh?: THREE.Mesh;
  toolHolder: THREE.Group;
  updateAppearance: (appearance: CharacterAppearance) => void;
  animate: (delta: number, isMoving: boolean, isGathering: boolean) => void;
}

// Material cache helpers for clean performance
function createMat(color: string | number, roughness = 0.5, metalness = 0.1): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color: new THREE.Color(color),
    roughness,
    metalness,
    flatShading: true,
  });
}

export function build3DCharacter(initialAppearance: CharacterAppearance): Character3DModel {
  const root = new THREE.Group();
  root.name = 'player_character_root';

  // Master pivot offset so feet touch ground (Y=0)
  const masterGroup = new THREE.Group();
  masterGroup.position.y = 0.9;
  root.add(masterGroup);

  // --- Pelvis / Lower Body Anchor ---
  const pelvisGroup = new THREE.Group();
  masterGroup.add(pelvisGroup);

  // --- Torso & Chest ---
  const torsoGroup = new THREE.Group();
  masterGroup.add(torsoGroup);

  const torsoGeo = new THREE.BoxGeometry(0.55, 0.65, 0.32);
  const torsoMat = createMat(initialAppearance.shirtColor, 0.7, 0.1);
  const torsoMesh = new THREE.Mesh(torsoGeo, torsoMat);
  torsoMesh.castShadow = true;
  torsoMesh.receiveShadow = true;
  torsoMesh.position.y = 0.32;
  torsoGroup.add(torsoMesh);

  // Belt & Buckle
  const beltGeo = new THREE.BoxGeometry(0.57, 0.12, 0.34);
  const beltMat = createMat('#1c1917', 0.8, 0.2);
  const beltMesh = new THREE.Mesh(beltGeo, beltMat);
  beltMesh.position.y = 0.06;
  torsoGroup.add(beltMesh);

  const buckleGeo = new THREE.BoxGeometry(0.14, 0.12, 0.36);
  const buckleMat = createMat('#eab308', 0.3, 0.7);
  const buckleMesh = new THREE.Mesh(buckleGeo, buckleMat);
  buckleMesh.position.y = 0.06;
  torsoGroup.add(buckleMesh);

  // Armor Plate Overlay
  const armorOverlayGeo = new THREE.BoxGeometry(0.58, 0.45, 0.35);
  const armorMat = createMat('#94a3b8', 0.4, 0.5);
  const armorMesh = new THREE.Mesh(armorOverlayGeo, armorMat);
  armorMesh.position.y = 0.42;
  torsoGroup.add(armorMesh);

  // --- Head & Face ---
  const headGroup = new THREE.Group();
  headGroup.position.y = 0.82;
  masterGroup.add(headGroup);

  const headGeo = new THREE.BoxGeometry(0.42, 0.42, 0.4);
  const skinMat = createMat(initialAppearance.skinColor, 0.6, 0.05);
  const headMesh = new THREE.Mesh(headGeo, skinMat);
  headMesh.castShadow = true;
  headGroup.add(headMesh);

  // Eyes
  const eyeGeo = new THREE.BoxGeometry(0.08, 0.08, 0.05);
  const eyePupilMat = createMat('#0f172a', 0.1, 0.1);
  
  const leftEye = new THREE.Mesh(eyeGeo, eyePupilMat);
  leftEye.position.set(-0.11, 0.02, 0.21);
  headGroup.add(leftEye);

  const rightEye = new THREE.Mesh(eyeGeo, eyePupilMat);
  rightEye.position.set(0.11, 0.02, 0.21);
  headGroup.add(rightEye);

  // Eyebrows / Expression
  const browGeo = new THREE.BoxGeometry(0.12, 0.04, 0.04);
  const browMat = createMat(initialAppearance.hairColor, 0.8, 0.1);
  const leftBrow = new THREE.Mesh(browGeo, browMat);
  leftBrow.position.set(-0.11, 0.09, 0.22);
  leftBrow.rotation.z = -0.1;
  headGroup.add(leftBrow);

  const rightBrow = new THREE.Mesh(browGeo, browMat);
  rightBrow.position.set(0.11, 0.09, 0.22);
  rightBrow.rotation.z = 0.1;
  headGroup.add(rightBrow);

  // Hair Group Holder
  const hairGroup = new THREE.Group();
  headGroup.add(hairGroup);

  // Headgear Holder
  const headgearGroup = new THREE.Group();
  headGroup.add(headgearGroup);

  // --- Limbs: Arms ---
  const leftArm = new THREE.Group();
  leftArm.position.set(-0.38, 0.6, 0);
  masterGroup.add(leftArm);

  const rightArm = new THREE.Group();
  rightArm.position.set(0.38, 0.6, 0);
  masterGroup.add(rightArm);

  // Arm Geometry & Meshes
  const armGeo = new THREE.BoxGeometry(0.18, 0.58, 0.2);
  const leftArmMesh = new THREE.Mesh(armGeo, torsoMat);
  leftArmMesh.position.y = -0.25;
  leftArmMesh.castShadow = true;
  leftArm.add(leftArmMesh);

  const rightArmMesh = new THREE.Mesh(armGeo, torsoMat);
  rightArmMesh.position.y = -0.25;
  rightArmMesh.castShadow = true;
  rightArm.add(rightArmMesh);

  // Hand / Gauntlet
  const handGeo = new THREE.BoxGeometry(0.16, 0.16, 0.18);
  const leftHand = new THREE.Mesh(handGeo, skinMat);
  leftHand.position.y = -0.56;
  leftArm.add(leftHand);

  const rightHand = new THREE.Mesh(handGeo, skinMat);
  rightHand.position.y = -0.56;
  rightArm.add(rightHand);

  // Shoulder Pauldrons
  const pauldronGeo = new THREE.BoxGeometry(0.24, 0.16, 0.26);
  const pauldronMat = createMat('#64748b', 0.4, 0.5);
  const leftPauldron = new THREE.Mesh(pauldronGeo, pauldronMat);
  leftPauldron.position.set(0, 0.02, 0);
  leftArm.add(leftPauldron);

  const rightPauldron = new THREE.Mesh(pauldronGeo, pauldronMat);
  rightPauldron.position.set(0, 0.02, 0);
  rightArm.add(rightPauldron);

  // Tool Holder in right hand
  const toolHolder = new THREE.Group();
  toolHolder.position.set(0, -0.56, 0.08);
  rightArm.add(toolHolder);

  // --- Limbs: Legs ---
  const leftLeg = new THREE.Group();
  leftLeg.position.set(-0.16, 0, 0);
  masterGroup.add(leftLeg);

  const rightLeg = new THREE.Group();
  rightLeg.position.set(0.16, 0, 0);
  masterGroup.add(rightLeg);

  const legGeo = new THREE.BoxGeometry(0.22, 0.55, 0.22);
  const pantsMat = createMat(initialAppearance.pantsColor, 0.8, 0.1);

  const leftLegMesh = new THREE.Mesh(legGeo, pantsMat);
  leftLegMesh.position.y = -0.28;
  leftLegMesh.castShadow = true;
  leftLeg.add(leftLegMesh);

  const rightLegMesh = new THREE.Mesh(legGeo, pantsMat);
  rightLegMesh.position.y = -0.28;
  rightLegMesh.castShadow = true;
  rightLeg.add(rightLegMesh);

  // Boots
  const bootGeo = new THREE.BoxGeometry(0.24, 0.26, 0.3);
  const bootMat = createMat('#292524', 0.7, 0.2);

  const leftBoot = new THREE.Mesh(bootGeo, bootMat);
  leftBoot.position.set(0, -0.68, 0.03);
  leftLeg.add(leftBoot);

  const rightBoot = new THREE.Mesh(bootGeo, bootMat);
  rightBoot.position.set(0, -0.68, 0.03);
  rightLeg.add(rightBoot);

  // --- Cape ---
  const capeGroup = new THREE.Group();
  capeGroup.position.set(0, 0.62, -0.18);
  masterGroup.add(capeGroup);

  const capeGeo = new THREE.BoxGeometry(0.5, 0.9, 0.04);
  const capeMat = createMat(initialAppearance.capeColor, 0.8, 0.1);
  const capeMesh = new THREE.Mesh(capeGeo, capeMat);
  capeMesh.position.set(0, -0.45, -0.05);
  capeMesh.rotation.x = 0.15;
  capeGroup.add(capeMesh);

  // --- Backpack ---
  const backpackGroup = new THREE.Group();
  backpackGroup.position.set(0, 0.35, -0.22);
  masterGroup.add(backpackGroup);

  const packGeo = new THREE.BoxGeometry(0.42, 0.44, 0.24);
  const packMat = createMat(initialAppearance.backpackColor, 0.8, 0.1);
  const packMesh = new THREE.Mesh(packGeo, packMat);
  backpackGroup.add(packMesh);

  // Sleeping bag roll on top of backpack
  const rollGeo = new THREE.CylinderGeometry(0.1, 0.1, 0.5, 8);
  const rollMat = createMat('#15803d', 0.8, 0.1);
  const rollMesh = new THREE.Mesh(rollGeo, rollMat);
  rollMesh.rotation.z = Math.PI / 2;
  rollMesh.position.set(0, 0.28, 0);
  backpackGroup.add(rollMesh);

  // Helper to build hair
  function buildHair(style: HairStyleType, color: string) {
    while (hairGroup.children.length > 0) {
      hairGroup.remove(hairGroup.children[0]);
    }

    if (style === 'bald') return;

    const hairMat = createMat(color, 0.8, 0.1);

    if (style === 'spiky') {
      // Top cap
      const capGeo = new THREE.BoxGeometry(0.46, 0.18, 0.44);
      const cap = new THREE.Mesh(capGeo, hairMat);
      cap.position.y = 0.22;
      hairGroup.add(cap);

      // Multiple spikes
      const spikeGeo = new THREE.ConeGeometry(0.09, 0.25, 4);
      for (let i = -1; i <= 1; i++) {
        for (let j = -1; j <= 1; j++) {
          const spike = new THREE.Mesh(spikeGeo, hairMat);
          spike.position.set(i * 0.12, 0.34, j * 0.1);
          spike.rotation.x = j * 0.2;
          spike.rotation.z = -i * 0.2;
          hairGroup.add(spike);
        }
      }
    } else if (style === 'long') {
      const topGeo = new THREE.BoxGeometry(0.46, 0.16, 0.44);
      const top = new THREE.Mesh(topGeo, hairMat);
      top.position.y = 0.22;
      hairGroup.add(top);

      // Back mane
      const backGeo = new THREE.BoxGeometry(0.46, 0.65, 0.15);
      const back = new THREE.Mesh(backGeo, hairMat);
      back.position.set(0, -0.1, -0.22);
      hairGroup.add(back);

      // Side fringes
      const sideGeo = new THREE.BoxGeometry(0.1, 0.45, 0.35);
      const leftSide = new THREE.Mesh(sideGeo, hairMat);
      leftSide.position.set(-0.24, -0.05, 0.05);
      hairGroup.add(leftSide);

      const rightSide = new THREE.Mesh(sideGeo, hairMat);
      rightSide.position.set(0.24, -0.05, 0.05);
      hairGroup.add(rightSide);
    } else if (style === 'braids') {
      const topGeo = new THREE.BoxGeometry(0.46, 0.16, 0.44);
      const top = new THREE.Mesh(topGeo, hairMat);
      top.position.y = 0.22;
      hairGroup.add(top);

      // Two front braids
      const braidGeo = new THREE.CylinderGeometry(0.06, 0.04, 0.6, 6);
      const leftBraid = new THREE.Mesh(braidGeo, hairMat);
      leftBraid.position.set(-0.22, -0.15, 0.16);
      hairGroup.add(leftBraid);

      const rightBraid = new THREE.Mesh(braidGeo, hairMat);
      rightBraid.position.set(0.22, -0.15, 0.16);
      hairGroup.add(rightBraid);
    } else if (style === 'ponytail') {
      const topGeo = new THREE.BoxGeometry(0.46, 0.16, 0.44);
      const top = new THREE.Mesh(topGeo, hairMat);
      top.position.y = 0.22;
      hairGroup.add(top);

      // Tail in back
      const tailGeo = new THREE.CylinderGeometry(0.08, 0.03, 0.5, 6);
      const tail = new THREE.Mesh(tailGeo, hairMat);
      tail.position.set(0, 0.15, -0.32);
      tail.rotation.x = -0.6;
      hairGroup.add(tail);
    } else if (style === 'helmet') {
      const helmMat = createMat('#64748b', 0.3, 0.8);
      const helmGeo = new THREE.BoxGeometry(0.48, 0.46, 0.46);
      const helm = new THREE.Mesh(helmGeo, helmMat);
      helm.position.y = 0.04;
      hairGroup.add(helm);

      // Horns
      const hornGeo = new THREE.ConeGeometry(0.08, 0.35, 5);
      const hornMat = createMat('#eab308', 0.4, 0.6);
      const leftHorn = new THREE.Mesh(hornGeo, hornMat);
      leftHorn.position.set(-0.28, 0.25, 0);
      leftHorn.rotation.z = 0.7;
      hairGroup.add(leftHorn);

      const rightHorn = new THREE.Mesh(hornGeo, hornMat);
      rightHorn.position.set(0.28, 0.25, 0);
      rightHorn.rotation.z = -0.7;
      hairGroup.add(rightHorn);
    } else {
      // Short default
      const capGeo = new THREE.BoxGeometry(0.46, 0.2, 0.44);
      const cap = new THREE.Mesh(capGeo, hairMat);
      cap.position.y = 0.2;
      hairGroup.add(cap);

      const fringeGeo = new THREE.BoxGeometry(0.44, 0.08, 0.12);
      const fringe = new THREE.Mesh(fringeGeo, hairMat);
      fringe.position.set(0, 0.16, 0.22);
      hairGroup.add(fringe);
    }
  }

  // Helper to build tools/weapons
  function buildTool(tool: HeldToolType) {
    while (toolHolder.children.length > 0) {
      toolHolder.remove(toolHolder.children[0]);
    }

    if (tool === 'none') return;

    if (tool === 'pickaxe') {
      // Shaft
      const shaftGeo = new THREE.CylinderGeometry(0.04, 0.04, 0.9, 6);
      const shaftMat = createMat('#78350f', 0.8, 0.1);
      const shaft = new THREE.Mesh(shaftGeo, shaftMat);
      shaft.rotation.x = Math.PI / 2;
      shaft.position.z = 0.2;
      toolHolder.add(shaft);

      // Curved Pick Head
      const headGeo = new THREE.BoxGeometry(0.65, 0.08, 0.12);
      const headMat = createMat('#0284c7', 0.2, 0.8);
      const pickHead = new THREE.Mesh(headGeo, headMat);
      pickHead.position.set(0, 0, 0.6);
      toolHolder.add(pickHead);
    } else if (tool === 'axe') {
      const shaftGeo = new THREE.CylinderGeometry(0.04, 0.04, 0.85, 6);
      const shaftMat = createMat('#78350f', 0.8, 0.1);
      const shaft = new THREE.Mesh(shaftGeo, shaftMat);
      shaft.rotation.x = Math.PI / 2;
      shaft.position.z = 0.2;
      toolHolder.add(shaft);

      // Axe Blade
      const bladeGeo = new THREE.BoxGeometry(0.35, 0.06, 0.28);
      const bladeMat = createMat('#e2e8f0', 0.2, 0.9);
      const blade = new THREE.Mesh(bladeGeo, bladeMat);
      blade.position.set(0.12, 0, 0.55);
      toolHolder.add(blade);
    } else if (tool === 'sword') {
      // Hilt
      const hiltGeo = new THREE.CylinderGeometry(0.035, 0.035, 0.3, 6);
      const hiltMat = createMat('#1c1917', 0.7, 0.3);
      const hilt = new THREE.Mesh(hiltGeo, hiltMat);
      hilt.rotation.x = Math.PI / 2;
      toolHolder.add(hilt);

      // Crossguard
      const guardGeo = new THREE.BoxGeometry(0.35, 0.06, 0.06);
      const guardMat = createMat('#eab308', 0.3, 0.8);
      const guard = new THREE.Mesh(guardGeo, guardMat);
      guard.position.set(0, 0, 0.15);
      toolHolder.add(guard);

      // Blade
      const bladeGeo = new THREE.BoxGeometry(0.12, 0.03, 1.0);
      const bladeMat = createMat('#f8fafc', 0.1, 0.95);
      const blade = new THREE.Mesh(bladeGeo, bladeMat);
      blade.position.set(0, 0, 0.65);
      toolHolder.add(blade);
    } else if (tool === 'staff') {
      const staffGeo = new THREE.CylinderGeometry(0.04, 0.04, 1.4, 6);
      const staffMat = createMat('#3b0764', 0.6, 0.3);
      const staff = new THREE.Mesh(staffGeo, staffMat);
      staff.rotation.x = Math.PI / 2;
      staff.position.z = 0.2;
      toolHolder.add(staff);

      // Glowing Orb
      const orbGeo = new THREE.IcosahedronGeometry(0.14, 1);
      const orbMat = new THREE.MeshStandardMaterial({
        color: 0xc084fc,
        emissive: 0x9333ea,
        emissiveIntensity: 0.8,
        roughness: 0.2,
      });
      const orb = new THREE.Mesh(orbGeo, orbMat);
      orb.position.set(0, 0, 0.88);
      toolHolder.add(orb);
    } else if (tool === 'fishing_rod') {
      const rodGeo = new THREE.CylinderGeometry(0.02, 0.04, 1.6, 6);
      const rodMat = createMat('#d97706', 0.7, 0.2);
      const rod = new THREE.Mesh(rodGeo, rodMat);
      rod.rotation.x = Math.PI / 3;
      rod.position.set(0, 0.3, 0.4);
      toolHolder.add(rod);
    }
  }

  // Update appearance method
  function updateAppearance(app: CharacterAppearance) {
    skinMat.color.set(app.skinColor);
    torsoMat.color.set(app.shirtColor);
    pantsMat.color.set(app.pantsColor);
    browMat.color.set(app.hairColor);

    // Armor styling
    if (app.armorStyle === 'cloth') {
      armorMesh.visible = false;
      pauldronMat.color.set(app.shirtColor);
    } else if (app.armorStyle === 'leather') {
      armorMesh.visible = true;
      armorMat.color.set('#78350f');
      pauldronMat.color.set('#92400e');
    } else if (app.armorStyle === 'iron_plate') {
      armorMesh.visible = true;
      armorMat.color.set('#94a3b8');
      pauldronMat.color.set('#cbd5e1');
    } else if (app.armorStyle === 'dragon_armor') {
      armorMesh.visible = true;
      armorMat.color.set('#991b1b');
      pauldronMat.color.set('#ea580c');
    } else {
      armorMesh.visible = true;
      armorMat.color.set('#64748b');
      pauldronMat.color.set('#94a3b8');
    }

    // Cape
    capeGroup.visible = app.hasCape;
    capeMat.color.set(app.capeColor);

    // Backpack
    backpackGroup.visible = app.hasBackpack;
    packMat.color.set(app.backpackColor);

    // Hair
    buildHair(app.hairStyle, app.hairColor);

    // Tool
    buildTool(app.heldTool);

    // Scale
    const s = app.scale || 1.0;
    masterGroup.scale.set(s, s, s);
  }

  // Apply initial
  updateAppearance(initialAppearance);

  // Animation controller variables
  let animTime = 0;
  let gatherTime = 0;

  function animate(delta: number, isMoving: boolean, isGathering: boolean) {
    animTime += delta * 6.0;

    if (isGathering) {
      gatherTime += delta * 9.0;
      const swing = Math.sin(gatherTime);
      rightArm.rotation.x = -1.2 + swing * 0.9;
      rightArm.rotation.z = -0.2;
      torsoGroup.rotation.x = Math.max(0, swing * 0.2);
      headGroup.rotation.x = Math.max(0, swing * 0.15);
      
      // Stop moving legs when gathering
      leftLeg.rotation.x = 0;
      rightLeg.rotation.x = 0;
      leftArm.rotation.x = 0.2;
    } else if (isMoving) {
      // Walk Cycle
      const legSwing = Math.sin(animTime);
      leftLeg.rotation.x = legSwing * 0.65;
      rightLeg.rotation.x = -legSwing * 0.65;

      leftArm.rotation.x = -legSwing * 0.55;
      rightArm.rotation.x = legSwing * 0.55;

      // Natural bobbing
      masterGroup.position.y = 0.9 + Math.abs(Math.sin(animTime * 2)) * 0.08;
      torsoGroup.rotation.y = Math.sin(animTime) * 0.08;
      torsoGroup.rotation.z = Math.sin(animTime) * 0.04;

      // Cape wave
      if (capeMesh) {
        capeMesh.rotation.x = 0.35 + Math.sin(animTime * 2) * 0.15;
      }
    } else {
      // Idle Breathing Cycle
      const breath = Math.sin(animTime * 0.4);
      leftLeg.rotation.x = 0;
      rightLeg.rotation.x = 0;
      leftArm.rotation.x = breath * 0.05;
      rightArm.rotation.x = -breath * 0.05;
      masterGroup.position.y = 0.9 + breath * 0.02;
      headGroup.position.y = 0.82 + breath * 0.01;
      
      if (capeMesh) {
        capeMesh.rotation.x = 0.15 + breath * 0.05;
      }
    }
  }

  return {
    root,
    headGroup,
    torsoGroup,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    capeMesh,
    toolHolder,
    updateAppearance,
    animate,
  };
}
