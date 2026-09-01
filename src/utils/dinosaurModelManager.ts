import * as THREE from 'three';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { LiveDinosaur } from '../types/dinosaur';
import { ARK_ISLAND_DINOSAURS } from '../data/arkDinosaurDatabase';

export type DinoBaseArchetype = 'trex' | 'sauropod' | 'ceratopsian' | 'stegosaur' | 'hadrosaur' | 'raptor';

interface CachedArchetype {
  root: THREE.Group;
  animations: THREE.AnimationClip[];
  animClips: {
    idle?: THREE.AnimationClip;
    walk?: THREE.AnimationClip;
    run?: THREE.AnimationClip;
    attack?: THREE.AnimationClip;
  };
}

export type DinoVitalState = 'healthy' | 'tired' | 'crippled';

export interface DinoAnimatedInstance {
  group: THREE.Group;
  mixer: THREE.AnimationMixer;
  actions: {
    idle?: THREE.AnimationAction;
    walk?: THREE.AnimationAction;
    run?: THREE.AnimationAction;
    attack?: THREE.AnimationAction;
  };
  currentActionName: 'idle' | 'walk' | 'run' | 'attack';
  update: (
    delta: number,
    speed: number,
    isHuntingOrRunning: boolean,
    isAttacking: boolean,
    vitalState?: DinoVitalState
  ) => void;
  playAttack: () => void;
  flashHit: (isTorpor?: boolean) => void;
}

const ARCHETYPE_FILES: Record<DinoBaseArchetype, string> = {
  trex: '/models/dinosaurs/Trex.fbx',
  sauropod: '/models/dinosaurs/Apatosaurus.fbx',
  ceratopsian: '/models/dinosaurs/Triceratops.fbx',
  stegosaur: '/models/dinosaurs/Stegosaurus.fbx',
  hadrosaur: '/models/dinosaurs/Parasaurolophus.fbx',
  raptor: '/models/dinosaurs/Velociraptor.fbx',
};

// Calibrated base scale factors matched to the 2.2x scale of the in-game player character (4.4m tall)
const ARCHETYPE_BASE_SCALES: Record<DinoBaseArchetype, number> = {
  trex: 0.0031 * 2.2,         // ~21m length, 10m height (imposing apex predator towering over players)
  sauropod: 0.0038 * 2.2,     // ~41m length, 10m shoulder height (colossal sauropod)
  ceratopsian: 0.0028 * 2.2,  // ~14m length, 11m frill height (heavily armored prehistoric tank)
  stegosaur: 0.0031 * 2.2,    // ~15.6m length, 7.2m plate height
  hadrosaur: 0.0055 * 2.2,    // ~14.2m length, 7.0m height
  raptor: 0.0020 * 2.2,       // ~5.6m length, 2.7m height (tall chest/eye-level swift pack hunters)
};

export interface DinoGrowthFactor {
  scaleMultiplier: number;
  stageName: string;
  badge: string;
}

/**
 * Calculates level-based growth and life-stage scale:
 * - Level 1 - 10: Hatchling / Juvenile (Filhote) [0.65x - 0.87x]
 * - Level 11 - 35: Full Prime Adult (Adulto) [0.90x - 1.12x]
 * - Level 36 - 60+: Elder / Alpha / Matriarch (Ancião / Alfa) [1.15x - 1.40x]
 */
export function getDinoGrowthFactor(level: number = 10, isLeader: boolean = false): DinoGrowthFactor {
  if (isLeader) {
    return {
      scaleMultiplier: 1.35,
      stageName: 'Alfa',
      badge: '👑 Alfa',
    };
  }
  if (level <= 10) {
    const progress = Math.max(0, Math.min(1, (level - 1) / 9));
    return {
      scaleMultiplier: 0.65 + progress * 0.22,
      stageName: 'Filhote',
      badge: '🍼 Filhote',
    };
  } else if (level <= 35) {
    const progress = Math.max(0, Math.min(1, (level - 10) / 25));
    return {
      scaleMultiplier: 0.90 + progress * 0.22,
      stageName: 'Adulto',
      badge: '✨ Adulto',
    };
  } else {
    const progress = Math.max(0, Math.min(1, (level - 35) / 25));
    return {
      scaleMultiplier: 1.15 + progress * 0.25,
      stageName: 'Ancião',
      badge: '⚡ Ancião',
    };
  }
}

export interface SpeciesColorPalette {
  body: string;       // Main dorsal hide / scaly leather
  underbelly: string; // Underbelly / lower jaw / chest
  accents: string;    // Stripes / plates / crest / frill
  features: string;   // Horns / teeth / claws / spikes
  mouth: string;      // Mouth interior / gums
  eyes: string;       // Eyes / pupils
}

export function getSpeciesColorPalette(speciesId: string, dino?: LiveDinosaur): SpeciesColorPalette {
  const pCustom = dino?.primaryColor;
  const sCustom = dino?.secondaryColor;

  const defaultPalettes: Record<string, SpeciesColorPalette> = {
    t_rex: {
      body: pCustom || '#6b5744',
      underbelly: sCustom || '#c2a88a',
      accents: '#3b2a1a',
      features: '#e5e5e5',
      mouth: '#b91c1c',
      eyes: '#18181b',
    },
    giga: {
      body: pCustom || '#332f2c',
      underbelly: sCustom || '#574f49',
      accents: '#991b1b',
      features: '#d4d4d4',
      mouth: '#7f1d1d',
      eyes: '#ea580c',
    },
    spino: {
      body: pCustom || '#0e7490',
      underbelly: sCustom || '#67e8f9',
      accents: '#155e75',
      features: '#e2e8f0',
      mouth: '#b91c1c',
      eyes: '#083344',
    },
    carno: {
      body: pCustom || '#b91c1c',
      underbelly: sCustom || '#fbbf24',
      accents: '#1c1917',
      features: '#292524',
      mouth: '#dc2626',
      eyes: '#451a03',
    },
    allosaurus: {
      body: pCustom || '#64748b',
      underbelly: sCustom || '#cbd5e1',
      accents: '#c2410c',
      features: '#e5e5e5',
      mouth: '#b91c1c',
      eyes: '#1e293b',
    },
    baryonyx: {
      body: pCustom || '#3f6212',
      underbelly: sCustom || '#bef264',
      accents: '#166534',
      features: '#e2e8f0',
      mouth: '#b91c1c',
      eyes: '#064e3b',
    },
    bronto: {
      body: pCustom || '#57534e',
      underbelly: sCustom || '#a8a29e',
      accents: '#3f3f46',
      features: '#d6d3d1',
      mouth: '#be123c',
      eyes: '#27272a',
    },
    diplodocus: {
      body: pCustom || '#78716c',
      underbelly: sCustom || '#d6d3d1',
      accents: '#52525b',
      features: '#e5e5e5',
      mouth: '#be123c',
      eyes: '#27272a',
    },
    trike: {
      body: pCustom || '#64748b',
      underbelly: sCustom || '#cbd5e1',
      accents: '#d97706',
      features: '#f5f5f4',
      mouth: '#dc2626',
      eyes: '#0f172a',
    },
    pachy: {
      body: pCustom || '#92400e',
      underbelly: sCustom || '#fde68a',
      accents: '#713f12',
      features: '#fafaf9',
      mouth: '#dc2626',
      eyes: '#18181b',
    },
    stego: {
      body: pCustom || '#4d7c0f',
      underbelly: sCustom || '#bef264',
      accents: '#c2410c',
      features: '#facc15',
      mouth: '#b91c1c',
      eyes: '#1e293b',
    },
    ankylosaurus: {
      body: pCustom || '#78350f',
      underbelly: sCustom || '#fde047',
      accents: '#3f3f46',
      features: '#27272a',
      mouth: '#b91c1c',
      eyes: '#18181b',
    },
    doedicurus: {
      body: pCustom || '#6b7280',
      underbelly: sCustom || '#e5e7eb',
      accents: '#374151',
      features: '#18181b',
      mouth: '#b91c1c',
      eyes: '#1f2937',
    },
    parasaur: {
      body: pCustom || '#65a30d',
      underbelly: sCustom || '#d9f99d',
      accents: '#dc2626',
      features: '#f5f5f4',
      mouth: '#b91c1c',
      eyes: '#14532d',
    },
    iguanodon: {
      body: pCustom || '#3f6212',
      underbelly: sCustom || '#d9f99d',
      accents: '#15803d',
      features: '#fafaf9',
      mouth: '#b91c1c',
      eyes: '#14532d',
    },
    therizinosaurus: {
      body: pCustom || '#854d0e',
      underbelly: sCustom || '#fef08a',
      accents: '#0f766e',
      features: '#09090b',
      mouth: '#b91c1c',
      eyes: '#18181b',
    },
    raptor: {
      body: pCustom || '#b45309',
      underbelly: sCustom || '#fef3c7',
      accents: '#1c1917',
      features: '#09090b',
      mouth: '#dc2626',
      eyes: '#eab308',
    },
    dilophosaurus: {
      body: pCustom || '#15803d',
      underbelly: sCustom || '#86efac',
      accents: '#ef4444',
      features: '#18181b',
      mouth: '#dc2626',
      eyes: '#f59e0b',
    },
    compsognathus: {
      body: pCustom || '#a16207',
      underbelly: sCustom || '#fef08a',
      accents: '#451a03',
      features: '#1c1917',
      mouth: '#ef4444',
      eyes: '#0f172a',
    },
  };

  return defaultPalettes[speciesId] || {
    body: pCustom || '#64748b',
    underbelly: sCustom || '#cbd5e1',
    accents: '#334155',
    features: '#e2e8f0',
    mouth: '#b91c1c',
    eyes: '#0f172a',
  };
}

export type PatternType = 'rajas' | 'pintas' | 'manchas' | 'dorsal_band';

export interface DinoPatternGenome {
  patternType: PatternType;
  patternName: string;
  hueShift: number;
  saturationShift: number;
  lightnessShift: number;
  stripeDensity: number;
  spotCount: number;
  spotRadius: number;
  seed: number;
}

export function shiftHslColor(hex: string, hDeg: number, sRatio: number, lRatio: number): string {
  const c = new THREE.Color(hex);
  const hsl = { h: 0, s: 0, l: 0 };
  c.getHSL(hsl);
  hsl.h = (hsl.h + hDeg / 360 + 1) % 1;
  hsl.s = Math.max(0, Math.min(1, hsl.s + sRatio));
  hsl.l = Math.max(0.08, Math.min(0.92, hsl.l + lRatio));
  c.setHSL(hsl.h, hsl.s, hsl.l);
  return '#' + c.getHexString();
}

/**
 * Deterministically derives an individual pattern genome (rajas, pintas, manchas)
 * and age-toned coloration for each individual dinosaur, acting like a unique fingerprint.
 */
export function getDinoPatternGenome(dino: LiveDinosaur): DinoPatternGenome {
  const idStr = dino.id || 'dino_0';
  let hash = 0;
  for (let i = 0; i < idStr.length; i++) {
    hash = (hash << 5) - hash + idStr.charCodeAt(i);
    hash |= 0;
  }
  const rng = (offset: number) => {
    const x = Math.sin(Math.abs(hash) + offset) * 10000;
    return x - Math.floor(x);
  };

  const patternTypes: PatternType[] = ['rajas', 'pintas', 'manchas', 'dorsal_band'];
  const patternNames: Record<PatternType, string> = {
    rajas: 'Rajas Tigradas',
    pintas: 'Pintas Salpicadas',
    manchas: 'Manchas Camufladas',
    dorsal_band: 'Faixa Dorsal',
  };

  const patternType = patternTypes[Math.floor(rng(1) * patternTypes.length)];

  // Natural Age / Life Cycle influences on skin coloration
  const level = dino.level || 10;
  let ageLightness = 0;
  let ageSaturation = 0;
  if (level <= 10) {
    // Filhote: lighter pastel juvenile camouflage
    ageLightness = 0.10 + rng(2) * 0.06;
    ageSaturation = -0.08;
  } else if (level <= 35) {
    // Adulto: high vibrant natural contrast
    ageSaturation = 0.06;
  } else {
    // Ancião / Alfa: grizzled weathered darker hide
    ageLightness = -0.08 - rng(3) * 0.05;
    ageSaturation = -0.04;
  }

  return {
    patternType,
    patternName: patternNames[patternType],
    hueShift: (rng(4) - 0.5) * 32, // -16 to +16 deg organic variation
    saturationShift: (rng(5) - 0.5) * 0.22 + ageSaturation,
    lightnessShift: (rng(6) - 0.5) * 0.16 + ageLightness,
    stripeDensity: Math.floor(5 + rng(7) * 7), // 5 to 12 stripes
    spotCount: Math.floor(25 + rng(8) * 35),   // 25 to 60 spots
    spotRadius: 4 + rng(9) * 6,               // 4 to 10 px
    seed: Math.abs(hash),
  };
}

/**
 * Generates seamless cylindrical UVs on geometries lacking UV attributes
 */
function ensureCylindricalUVs(geometry: THREE.BufferGeometry): void {
  if (geometry.attributes.uv) return;
  geometry.computeBoundingBox();
  const box = geometry.boundingBox || new THREE.Box3();
  const minY = box.min.y;
  const height = Math.max(0.001, box.max.y - minY);

  const pos = geometry.attributes.position;
  const uvs = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);

    uvs[i * 2] = (Math.atan2(x, z) / (Math.PI * 2) + 0.5) % 1;
    uvs[i * 2 + 1] = Math.max(0, Math.min(1, (y - minY) / height));
  }
  geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
}

/**
 * Procedurally generates an organic dinosaur leather texture with unique rajas, pintas, or manchas
 */
function createOrganicDinoTexture(genome: DinoPatternGenome, palette: SpeciesColorPalette): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    // 1. Biological Counter-shaded gradient (dorsal spine at top, pale belly at bottom)
    const baseGrad = ctx.createLinearGradient(0, 0, 0, size);
    baseGrad.addColorStop(0, palette.body);
    baseGrad.addColorStop(0.65, palette.body);
    baseGrad.addColorStop(1, palette.underbelly);
    ctx.fillStyle = baseGrad;
    ctx.fillRect(0, 0, size, size);

    // 2. Micro-pebble reptilian leather scale texture
    ctx.fillStyle = 'rgba(0, 0, 0, 0.035)';
    for (let py = 0; py < size; py += 4) {
      for (let px = 0; px < size; px += 4) {
        if ((px + py) % 8 === 0) {
          ctx.fillRect(px, py, 2, 2);
        }
      }
    }

    const rng = (offset: number) => {
      const x = Math.sin(genome.seed + offset) * 10000;
      return x - Math.floor(x);
    };

    // 3. Unique Individual Fingerprint Patterns (Rajas, Pintas, Manchas, Faixa Dorsal)
    if (genome.patternType === 'rajas') {
      // Tiger stripes / vertical wavy bands
      ctx.strokeStyle = palette.accents;
      ctx.fillStyle = palette.accents;
      const stripeCount = genome.stripeDensity;
      const step = size / stripeCount;

      for (let s = 0; s < stripeCount; s++) {
        const xBase = s * step + step * 0.5;
        const width = 4 + rng(s * 3) * 8;
        ctx.beginPath();
        const startY = 10 + rng(s * 5) * 30;
        const endY = size * 0.75 + rng(s * 7) * 40;
        ctx.lineWidth = width;
        ctx.lineCap = 'round';

        ctx.moveTo(xBase, startY);
        const cp1x = xBase + (rng(s * 11) - 0.5) * 35;
        const cp1y = startY + (endY - startY) * 0.4;
        const cp2x = xBase + (rng(s * 13) - 0.5) * 35;
        const cp2y = startY + (endY - startY) * 0.7;
        ctx.bezierCurveTo(cp1x, cp1y, cp2x, cp2y, xBase, endY);
        ctx.stroke();
      }
    } else if (genome.patternType === 'pintas') {
      // Clustered leopard / cheetah / reptilian rosette spots
      ctx.fillStyle = palette.accents;
      const spotCount = genome.spotCount;

      for (let p = 0; p < spotCount; p++) {
        const sx = rng(p * 7) * size;
        const sy = 15 + rng(p * 11) * (size * 0.72);
        const sRad = genome.spotRadius * (0.6 + rng(p * 13) * 0.8);

        ctx.beginPath();
        ctx.ellipse(
          sx,
          sy,
          sRad,
          sRad * (0.7 + rng(p * 17) * 0.5),
          rng(p * 19) * Math.PI,
          0,
          Math.PI * 2
        );
        ctx.fill();

        // Inner rosette ring highlight on larger spots
        if (sRad > 7 && rng(p * 23) > 0.45) {
          ctx.fillStyle = palette.body;
          ctx.beginPath();
          ctx.arc(sx, sy, sRad * 0.45, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = palette.accents;
        }
      }
    } else if (genome.patternType === 'manchas') {
      // Camouflage blotches / mottled patches
      ctx.fillStyle = palette.accents;
      const patchCount = Math.floor(12 + rng(1) * 10);

      for (let m = 0; m < patchCount; m++) {
        const mx = rng(m * 9) * size;
        const my = 20 + rng(m * 15) * (size * 0.65);
        const mRadX = 14 + rng(m * 21) * 22;
        const mRadY = 10 + rng(m * 25) * 16;
        const rot = rng(m * 29) * Math.PI;

        ctx.beginPath();
        ctx.ellipse(mx, my, mRadX, mRadY, rot, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      // Faixa dorsal + chevrons nos flancos
      ctx.fillStyle = palette.accents;
      ctx.fillRect(0, 0, size, 38);

      ctx.strokeStyle = palette.accents;
      ctx.lineWidth = 6;
      ctx.lineCap = 'round';
      for (let c = 0; c < 8; c++) {
        const cx = (c + 0.5) * (size / 8);
        ctx.beginPath();
        ctx.moveTo(cx - 12, 36);
        ctx.lineTo(cx, 72);
        ctx.lineTo(cx + 12, 36);
        ctx.stroke();
      }
    }
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  return texture;
}

export function getSpeciesBaseArchetype(speciesId: string): DinoBaseArchetype | null {
  switch (speciesId) {
    // Large Apex Theropods (T-Rex, Giga, Spino, Carno, Allosaurus, Baryonyx)
    case 't_rex':
    case 'giga':
    case 'spino':
    case 'carno':
    case 'allosaurus':
    case 'baryonyx':
      return 'trex';

    // Sauropods (Bronto, Diplodocus)
    case 'bronto':
    case 'diplodocus':
      return 'sauropod';

    // Ceratopsians & Bone-Headed (Trike, Pachy)
    case 'trike':
    case 'pachy':
      return 'ceratopsian';

    // Armored & Plated (Stego, Ankylosaurus, Doedicurus)
    case 'stego':
    case 'ankylosaurus':
    case 'doedicurus':
      return 'stegosaur';

    // Hadrosaurs & Agile Biped/Quadruped Herbivores (Parasaur, Iguanodon, Therizinosaurus)
    case 'parasaur':
    case 'iguanodon':
    case 'therizinosaurus':
      return 'hadrosaur';

    // Small Agile Theropods & Raptors (Raptor, Dilophosaurus, Compy)
    case 'raptor':
    case 'dilophosaurus':
    case 'compsognathus':
      return 'raptor';

    default:
      return null;
  }
}

class DinoAssetManager {
  private cache = new Map<DinoBaseArchetype, CachedArchetype>();
  private loadingPromises = new Map<DinoBaseArchetype, Promise<CachedArchetype>>();
  private loader = new FBXLoader();

  /**
   * Preload all 6 FBX dinosaur models into memory
   */
  public async preloadAll(): Promise<void> {
    const archetypes: DinoBaseArchetype[] = ['trex', 'sauropod', 'ceratopsian', 'stegosaur', 'hadrosaur', 'raptor'];
    await Promise.all(archetypes.map((arch) => this.loadArchetype(arch)));
    console.log('[DinoAssetManager] All 6 animated dinosaur base models preloaded successfully.');
  }

  public isLoaded(arch: DinoBaseArchetype): boolean {
    return this.cache.has(arch);
  }

  /**
   * Asynchronously loads and parses an FBX archetype template
   */
  public async loadArchetype(arch: DinoBaseArchetype): Promise<CachedArchetype> {
    if (this.cache.has(arch)) {
      return this.cache.get(arch)!;
    }
    if (this.loadingPromises.has(arch)) {
      return this.loadingPromises.get(arch)!;
    }

    const loadPromise = new Promise<CachedArchetype>((resolve, reject) => {
      const url = ARCHETYPE_FILES[arch];
      this.loader.load(
        url,
        (fbx) => {
          // Normalize orientation and compute shadow properties
          fbx.traverse((child) => {
            if ((child as THREE.Mesh).isMesh) {
              const mesh = child as THREE.Mesh;
              mesh.castShadow = true;
              mesh.receiveShadow = true;
              if (mesh.material) {
                const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
                mats.forEach((m) => {
                  if (m instanceof THREE.MeshStandardMaterial) {
                    m.roughness = 0.7;
                    m.metalness = 0.05;
                  }
                });
              }
            }
          });

          // Catalog available animations
          const animClips: CachedArchetype['animClips'] = {};
          fbx.animations.forEach((clip) => {
            const name = clip.name.toLowerCase();
            if (name.includes('idle')) animClips.idle = clip;
            else if (name.includes('walk')) animClips.walk = clip;
            else if (name.includes('run')) animClips.run = clip;
            else if (name.includes('attack')) animClips.attack = clip;
          });

          // Fallback if specific clip name is slightly different
          if (!animClips.idle && fbx.animations[0]) animClips.idle = fbx.animations[0];
          if (!animClips.walk && fbx.animations[1]) animClips.walk = fbx.animations[1];
          if (!animClips.run && animClips.walk) animClips.run = animClips.walk;
          if (!animClips.attack && fbx.animations[2]) animClips.attack = fbx.animations[2];

          const cached: CachedArchetype = {
            root: fbx,
            animations: fbx.animations,
            animClips,
          };

          this.cache.set(arch, cached);
          this.loadingPromises.delete(arch);
          resolve(cached);
        },
        undefined,
        (err) => {
          console.error(`[DinoAssetManager] Failed to load FBX for ${arch} from ${url}:`, err);
          this.loadingPromises.delete(arch);
          reject(err);
        }
      );
    });

    this.loadingPromises.set(arch, loadPromise);
    return loadPromise;
  }

  /**
   * Instantiate and morph a dinosaur instance from its base archetype
   */
  public createInstance(dino: LiveDinosaur): DinoAnimatedInstance | null {
    const arch = getSpeciesBaseArchetype(dino.speciesId);
    if (!arch) return null;

    const cached = this.cache.get(arch);
    if (!cached) return null;

    // Deep clone rigged skeleton using Three SkeletonUtils
    const cloned = SkeletonUtils.clone(cached.root) as THREE.Group;
    const mixer = new THREE.AnimationMixer(cloned);

    // Setup Animation Actions
    const actions: DinoAnimatedInstance['actions'] = {};
    if (cached.animClips.idle) {
      actions.idle = mixer.clipAction(cached.animClips.idle);
      actions.idle.play();
    }
    if (cached.animClips.walk) {
      actions.walk = mixer.clipAction(cached.animClips.walk);
    }
    if (cached.animClips.run) {
      actions.run = mixer.clipAction(cached.animClips.run);
    }
    if (cached.animClips.attack) {
      actions.attack = mixer.clipAction(cached.animClips.attack);
      actions.attack.setLoop(THREE.LoopOnce, 1);
      actions.attack.clampWhenFinished = false;
    }

    // 1. Calculate age & growth factor based on level / herd leader
    const growth = getDinoGrowthFactor(dino.level || 10, !!dino.isHerdLeader);

    // 2. Apply initial unit conversion from FBX centimeters to realistic game meters + growth multiplier
    const config = ARK_ISLAND_DINOSAURS[dino.speciesId];
    const baseScale = ARCHETYPE_BASE_SCALES[arch];
    const parentScale = dino.scale || config?.scale || 1.0;
    const normalizedScale = (baseScale / parentScale) * growth.scaleMultiplier;
    cloned.scale.set(normalizedScale, normalizedScale, normalizedScale);

    // 3. Apply Species-Specific Morphology & Dimensions (horns, crests, sail)
    this.applySpeciesMorphology(cloned, dino.speciesId, dino);

    // 4. Replace raw pitch-black shiny Phong materials with rich, matte MeshStandardMaterial scaly leather
    const matsToFlash: THREE.MeshStandardMaterial[] = [];
    this.applyDinosaurMaterials(cloned, dino.speciesId, dino, matsToFlash);

    let currentActionName: 'idle' | 'walk' | 'run' | 'attack' = 'idle';
    let isAttackingLocal = false;

    const playAction = (nextName: 'idle' | 'walk' | 'run' | 'attack', fadeDuration = 0.28) => {
      if (currentActionName === nextName && !isAttackingLocal) return;
      const prevAction = actions[currentActionName];
      const nextAction = actions[nextName];

      if (nextAction) {
        if (prevAction && prevAction !== nextAction) {
          prevAction.fadeOut(fadeDuration);
        }
        nextAction.enabled = true;
        nextAction.setEffectiveWeight(1.0);
        if (nextName === 'attack') {
          // Attack is a one-shot strike: reset and play
          nextAction.reset().fadeIn(fadeDuration).play();
        } else {
          // Locomotion & Idle: seamlessly blend in without resetting gait to frame 0!
          if (!nextAction.isRunning()) {
            nextAction.play();
          }
          nextAction.fadeIn(fadeDuration);
        }
        currentActionName = nextName;
      }
    };

    const update = (
      delta: number,
      speed: number,
      isHuntingOrRunning: boolean,
      isAttacking: boolean,
      vitalState: DinoVitalState = 'healthy'
    ) => {
      if (isAttacking && actions.attack && !isAttackingLocal) {
        isAttackingLocal = true;
        playAction('attack', 0.12);
        actions.attack.reset().play();
      }

      if (isAttackingLocal) {
        if (actions.attack && !actions.attack.isRunning()) {
          isAttackingLocal = false;
        }
      }

      if (!isAttackingLocal) {
        if (speed < 0.20) {
          // STRICT IDLE: When stationary (speed < 0.2 m/s), ALWAYS play idle!
          // Never run or walk while standing still, regardless of AI state!
          playAction('idle', 0.25);
          if (actions.idle) {
            actions.idle.timeScale = 1.0;
          }
          cloned.rotation.z = 0;
        } else if (vitalState === 'crippled') {
          // Abatido: Limping, slow, agonizing struggle (HP <= 25%)
          playAction('walk', 0.25);
          if (actions.walk) {
            actions.walk.timeScale = Math.max(0.25, (speed / 2.8) * 0.45);
          }
          cloned.rotation.z = -0.15; // Body tilts injured
        } else if (vitalState === 'tired') {
          // Cansado: Sluggish, heavy breathing, dragging feet (low stamina / drowsy torpor)
          playAction('walk', 0.22);
          if (actions.walk) {
            actions.walk.timeScale = Math.max(0.40, (speed / 2.8) * 0.65);
          }
          cloned.rotation.z = 0;
        } else if (isHuntingOrRunning && speed > 3.6) {
          // Correndo: ONLY play run animation if creature is in a sprint state AND physical speed is genuinely sprinting (> 3.6 m/s)!
          playAction('run', 0.18);
          if (actions.run) {
            // Smaller swift theropods (raptor archetype) take faster, crisper strides per meter traveled
            const isSwiftSmall = arch === 'raptor';
            const baseStrideRef = isSwiftSmall ? 4.6 : 6.2;
            actions.run.timeScale = Math.max(0.75, Math.min(2.4, speed / baseStrideRef));
          }
          cloned.rotation.z = 0;
        } else {
          // Andando: Natural steady locomotion proportionate to physical speed
          playAction('walk', 0.2);
          if (actions.walk) {
            const isSwiftSmall = arch === 'raptor';
            const baseStrideRef = isSwiftSmall ? 2.0 : 2.6;
            actions.walk.timeScale = Math.max(0.55, Math.min(1.8, speed / baseStrideRef));
          }
          cloned.rotation.z = 0;
        }
      }

      mixer.update(delta);
    };

    const playAttack = () => {
      if (actions.attack) {
        isAttackingLocal = true;
        playAction('attack', 0.1);
        actions.attack.reset().play();
      }
    };

    const flashHit = (isTorpor = false) => {
      const flashColor = isTorpor ? new THREE.Color(0xa855f7) : new THREE.Color(0xff2222);
      matsToFlash.forEach((m) => {
        m.emissive = flashColor;
        m.emissiveIntensity = 0.9;
      });
      setTimeout(() => {
        matsToFlash.forEach((m) => {
          m.emissive = new THREE.Color(0x000000);
          m.emissiveIntensity = 0.0;
        });
      }, 160);
    };

    return {
      group: cloned,
      mixer,
      actions,
      currentActionName,
      update,
      playAttack,
      flashHit,
    };
  }

  /**
   * Replaces raw FBX materials with matte, tactile reptilian leather and species-accurate palettes
   */
  private applyDinosaurMaterials(
    group: THREE.Group,
    speciesId: string,
    dino: LiveDinosaur,
    matsToFlash: THREE.MeshStandardMaterial[]
  ): void {
    const rawPalette = getSpeciesColorPalette(speciesId, dino);
    const genome = getDinoPatternGenome(dino);

    // Apply individual organic genome tone shifts (hue, saturation, lightness variations)
    const palette: SpeciesColorPalette = {
      body: shiftHslColor(rawPalette.body, genome.hueShift, genome.saturationShift, genome.lightnessShift),
      underbelly: shiftHslColor(rawPalette.underbelly, genome.hueShift * 0.7, genome.saturationShift * 0.8, genome.lightnessShift + 0.06),
      accents: shiftHslColor(rawPalette.accents, -genome.hueShift * 0.5, genome.saturationShift + 0.08, genome.lightnessShift - 0.04),
      features: rawPalette.features,
      mouth: rawPalette.mouth,
      eyes: rawPalette.eyes,
    };

    // Procedurally synthesize unique individual pattern texture (rajas, pintas, manchas, dorsal band)
    const organicPatternTexture = createOrganicDinoTexture(genome, palette);

    group.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const mesh = child as THREE.Mesh;
        if (mesh.geometry) {
          ensureCylindricalUVs(mesh.geometry);
        }

        if (mesh.material) {
          const oldMats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
          const newMats = oldMats.map((oldMat) => {
            const matName = (oldMat.name || '').toLowerCase();
            let colorHex = palette.body;
            let roughness = 0.90; // Completely matte scaly leather, zero shiny plastic reflection
            let applyPatternMap = false;

            if (matName.includes('black') || matName.includes('eye') || matName.includes('pupil')) {
              if (matName.includes('eye') || matName.includes('pupil')) {
                colorHex = palette.eyes;
                roughness = 0.25; // Subtle natural eye gloss
              } else {
                colorHex = palette.features;
                roughness = 0.70;
              }
            } else if (
              matName.includes('yellow') ||
              matName.includes('teeth') ||
              matName.includes('horn') ||
              matName.includes('white') ||
              matName.includes('bone')
            ) {
              colorHex = palette.features;
              roughness = 0.65;
            } else if (matName.includes('red') || matName.includes('mouth') || matName.includes('tongue')) {
              colorHex = speciesId === 'parasaur' || speciesId === 'dilophosaurus' ? palette.accents : palette.mouth;
              roughness = 0.50;
            } else if (
              matName.includes('light') ||
              matName.includes('belly') ||
              matName.includes('under') ||
              matName.includes('material')
            ) {
              colorHex = palette.underbelly;
              roughness = 0.93;
            } else if (matName.includes('dark') || matName.includes('purple') || matName.includes('stripe')) {
              colorHex = palette.accents;
              roughness = 0.88;
              applyPatternMap = true;
            } else {
              // Main dorsal body leather
              colorHex = palette.body;
              roughness = 0.90;
              applyPatternMap = true;
            }

            const standardMat = new THREE.MeshStandardMaterial({
              name: oldMat.name,
              color: new THREE.Color(colorHex),
              map: applyPatternMap ? organicPatternTexture : null,
              roughness,
              metalness: 0.0,
              flatShading: true, // Low-poly faceted reptilian scaly leather
            });

            matsToFlash.push(standardMat);
            return standardMat;
          });

          mesh.material = Array.isArray(mesh.material) ? newMats : newMats[0];
          mesh.castShadow = true;
          mesh.receiveShadow = true;
        }
      }
    });
  }

  /**
   * Derives species variations by morphing scale, colors, and anatomical features
   */
  private applySpeciesMorphology(group: THREE.Group, speciesId: string, dino: LiveDinosaur): void {
    const config = ARK_ISLAND_DINOSAURS[speciesId];
    const secondaryColor = dino.secondaryColor || config?.secondaryColor;

    // Procedural Anatomical Adjustments & Attachments
    switch (speciesId) {
      case 'giga': {
        // Giganotosaurus: 22% larger apex, menacing posture
        group.scale.multiplyScalar(1.22);
        break;
      }

      case 'spino': {
        // Spinosaurus: Scale 1.1x + Massive Dorsal Sail along the spine
        group.scale.multiply(new THREE.Vector3(1.12, 1.1, 1.18));
        const sailGeo = new THREE.CylinderGeometry(8, 18, 320, 8);
        const sailMat = new THREE.MeshStandardMaterial({
          color: new THREE.Color(secondaryColor || '#06b6d4'),
          roughness: 0.6,
        });
        const sail = new THREE.Mesh(sailGeo, sailMat);
        sail.position.set(0, 220, -40);
        sail.rotation.x = Math.PI / 2.3;
        sail.scale.set(1.0, 0.8, 1.6);
        group.add(sail);
        break;
      }

      case 'carno': {
        // Carnotaurus: 76% size of Rex, agile sprint proportions (compact skull, slender legs)
        group.scale.multiply(new THREE.Vector3(0.76, 0.80, 0.84));
        break;
      }

      case 'allosaurus': {
        // Allosaurus: 92% scale, sleek crests
        group.scale.multiply(new THREE.Vector3(0.92, 0.92, 0.95));
        break;
      }

      case 'baryonyx': {
        // Baryonyx: Elongated snout, 85% scale
        group.scale.multiply(new THREE.Vector3(0.85, 0.85, 0.92));
        break;
      }

      case 'diplodocus': {
        // Diplodocus: 88% scale, whip-like long tail
        group.scale.multiply(new THREE.Vector3(0.88, 0.88, 0.92));
        break;
      }

      case 'bronto': {
        // Brontosaurus: 1.12x colossal stature
        group.scale.multiplyScalar(1.12);
        break;
      }

      case 'pachy': {
        // Pachycephalosaurus: Compact bipedal dome-head proportions
        group.scale.multiply(new THREE.Vector3(0.68, 0.70, 0.72));
        break;
      }

      case 'ankylosaurus': {
        // Ankylosaurus: Wide flattened tank proportions
        group.scale.multiply(new THREE.Vector3(1.25, 0.75, 0.95));
        break;
      }

      case 'doedicurus': {
        // Doedicurus: Globular armored rounded proportions
        group.scale.multiply(new THREE.Vector3(1.15, 0.85, 0.85));
        break;
      }

      case 'therizinosaurus': {
        // Therizinosaurus: Tall towering posture with broad arms
        group.scale.multiply(new THREE.Vector3(1.08, 1.10, 1.05));
        break;
      }

      case 'dilophosaurus': {
        // Dilophosaurus: Agile slender theropod proportions (78%)
        group.scale.multiplyScalar(0.78);
        break;
      }

      case 'compsognathus': {
        // Compy: Miniature size (38%), lightning fast
        group.scale.multiplyScalar(0.38);
        break;
      }

      default:
        break;
    }
  }
}

export const dinoAssetManager = new DinoAssetManager();
