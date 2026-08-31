import * as THREE from 'three';
import {
  Map3DMeshGroup,
  MapFeatureSet,
  MapRoadSegment,
  MapTerrainPolygon,
} from '../types/map3d';
import { BiomeType } from '../types/game';

export const METER_SCALE = 0.38; // 1 meter = 0.38 Three.js scene units

let activeElevationModel: {
  centerLat: number;
  centerLng: number;
  centerElevation: number;
  samples: NonNullable<MapFeatureSet['elevationSamples']>;
} | null = null;

export function setActiveElevationModel(
  features: MapFeatureSet,
  projectionCenterLat: number = features.centerLat,
  projectionCenterLng: number = features.centerLng
): void {
  const samples = features.elevationSamples || [];
  if (samples.length === 0) {
    activeElevationModel = null;
    return;
  }
  const centerSample = [...samples].sort((a, b) =>
    Math.hypot(a.lat - features.centerLat, a.lng - features.centerLng) -
    Math.hypot(b.lat - features.centerLat, b.lng - features.centerLng)
  )[0];
  activeElevationModel = {
    centerLat: projectionCenterLat,
    centerLng: projectionCenterLng,
    centerElevation: centerSample.elevationMeters,
    samples,
  };
}

// Continuous Topographic Elevation Function for Realistic 3D Terrain Relevo
export function getTerrainElevationAt(
  x: number,
  z: number,
  biome: BiomeType = 'primeval_forest'
): number {
  // Multi-octave natural smooth terrain topography
  const h1 = Math.sin(x * 0.018 + 1.2) * Math.cos(z * 0.018 + 0.7) * 2.6;
  const h2 = Math.sin(x * 0.042 - z * 0.035) * 1.1;
  const h3 = Math.cos(x * 0.08 + z * 0.08) * 0.35;

  let multiplier = 1.0;
  if (biome === 'tundra_peaks' || biome === 'volcanic_crags') {
    multiplier = 1.5; // Mountainous ridges
  } else if (biome === 'coastal_shallows' || biome === 'swamp_marsh') {
    multiplier = 0.45; // Gentle coastal plains
  }

  const proceduralElevation = (h1 + h2 + h3) * multiplier;
  if (!activeElevationModel) return proceduralElevation;

  const lat = activeElevationModel.centerLat - z / METER_SCALE / 111000;
  const lng = activeElevationModel.centerLng + x / METER_SCALE /
    (111320 * Math.max(0.2, Math.cos((activeElevationModel.centerLat * Math.PI) / 180)));
  const nearest = activeElevationModel.samples
    .map((sample) => ({
      sample,
      distanceSq: Math.max(1e-12, (sample.lat - lat) ** 2 + (sample.lng - lng) ** 2),
    }))
    .sort((a, b) => a.distanceSq - b.distanceSq)
    .slice(0, 4);
  const totalWeight = nearest.reduce((sum, entry) => sum + 1 / entry.distanceSq, 0);
  const elevationMeters = nearest.reduce(
    (sum, entry) => sum + entry.sample.elevationMeters / entry.distanceSq,
    0
  ) / totalWeight;
  const realRelief = (elevationMeters - activeElevationModel.centerElevation) * 0.1;
  return realRelief + proceduralElevation * 0.3;
}

// Project GPS (lat, lng) to Three.js Local (x, z) coordinates centered at (centerLat, centerLng)
export function projectGpsTo3D(
  lat: number,
  lng: number,
  centerLat: number,
  centerLng: number
): { x: number; z: number } {
  const rad = Math.PI / 180;
  const metersPerLat = 111000;
  const metersPerLng = 111320 * Math.cos(centerLat * rad || 1);

  const x = (lng - centerLng) * metersPerLng * METER_SCALE;
  const z = -(lat - centerLat) * metersPerLat * METER_SCALE;
  return { x, z };
}

// Biome Color & Material Palette for 3D Terrain
export function getBiomeTerrainPalette(biome: BiomeType) {
  switch (biome) {
    case 'volcanic_crags':
      return {
        groundColor: 0x1f1614,
        groundRoughness: 0.92,
        roadColor: 0x543a31, // Scorched volcanic dirt path
        roadBorderColor: 0x2b1d18,
        roadHighlightColor: 0x6e4e42,
        curbColor: 0x78350f,
        grassColor: 0x451a03,
        waterColor: 0xd97706, // Lava
        waterOpacity: 0.9,
        waterEmissive: 0xb45309,
        accentColor: 0xf97316,
        treeTrunkColor: 0x26140d,
        treeFoliageColors: [0x78350f, 0x9a3412, 0xc2410c],
        rockColors: [0x44403c, 0x292524, 0x57534e],
        oreColor: 0xf97316,
      };
    case 'tundra_peaks':
      return {
        groundColor: 0x1e293b,
        groundRoughness: 0.85,
        roadColor: 0x605c6e, // Rocky slate dirt / frozen trail
        roadBorderColor: 0x383542,
        roadHighlightColor: 0x7d778f,
        curbColor: 0x64748b,
        grassColor: 0x0284c7,
        waterColor: 0x0ea5e9, // Freezing ice-water
        waterOpacity: 0.85,
        waterEmissive: 0x0369a1,
        accentColor: 0x38bdf8,
        treeTrunkColor: 0x334155,
        treeFoliageColors: [0x0369a1, 0x0284c7, 0x38bdf8],
        rockColors: [0x475569, 0x334155, 0x64748b],
        oreColor: 0x38bdf8,
      };
    case 'coastal_shallows':
      return {
        groundColor: 0x24201d,
        groundRoughness: 0.88,
        roadColor: 0xb58c5a, // Warm sandy dirt trail
        roadBorderColor: 0x694d2d,
        roadHighlightColor: 0xcfb284,
        curbColor: 0xa8a29e,
        grassColor: 0xb45309,
        waterColor: 0x06b6d4, // Tropical cyan
        waterOpacity: 0.8,
        waterEmissive: 0x0891b2,
        accentColor: 0x22d3ee,
        treeTrunkColor: 0x573919,
        treeFoliageColors: [0x16a34a, 0x15803d, 0x65a30d],
        rockColors: [0x78716c, 0xa8a29e, 0x57534e],
        oreColor: 0xfbbf24,
      };
    case 'ancient_ruins':
      return {
        groundColor: 0x181424,
        groundRoughness: 0.88,
        roadColor: 0x635773, // Ancient stone & dirt walkway
        roadBorderColor: 0x382f42,
        roadHighlightColor: 0x7f7094,
        curbColor: 0x9333ea,
        grassColor: 0x581c87,
        waterColor: 0xa855f7, // Arcane ether
        waterOpacity: 0.85,
        waterEmissive: 0x7e22ce,
        accentColor: 0xc084fc,
        treeTrunkColor: 0x3b0764,
        treeFoliageColors: [0x7e22ce, 0x9333ea, 0xa855f7],
        rockColors: [0x3b0764, 0x581c87, 0x4c1d95],
        oreColor: 0xc084fc,
      };
    case 'redwood_highlands':
      return {
        groundColor: 0x1c1917,
        groundRoughness: 0.88,
        roadColor: 0x8a4628, // Red clay & pine needle trail
        roadBorderColor: 0x4f2311,
        roadHighlightColor: 0xa85e3b,
        curbColor: 0x78716c,
        grassColor: 0x15803d,
        waterColor: 0x0284c7,
        waterOpacity: 0.85,
        waterEmissive: 0x0369a1,
        accentColor: 0x4ade80,
        treeTrunkColor: 0x7c2d12,
        treeFoliageColors: [0x166534, 0x15803d, 0x14532d],
        rockColors: [0x57534e, 0x44403c, 0x292524],
        oreColor: 0xf59e0b,
      };
    case 'primeval_forest':
    default:
      return {
        groundColor: 0x142618,
        groundRoughness: 0.88,
        roadColor: 0x8c5d35, // Rich warm brown dirt path
        roadBorderColor: 0x4e311a, // Dark rich damp soil shoulder
        roadHighlightColor: 0xa67448, // Worn center dirt track
        curbColor: 0x71717a,
        grassColor: 0x1b5e2a, // Lush green RPG grass
        waterColor: 0x0284c7,
        waterOpacity: 0.82,
        waterEmissive: 0x0284c7,
        accentColor: 0x22c55e,
        treeTrunkColor: 0x451a03,
        treeFoliageColors: [0x15803d, 0x16a34a, 0x166534, 0x65a30d],
        rockColors: [0x57534e, 0x44403c, 0x6b7280],
        oreColor: 0xeab308,
      };
  }
}

// Generate Procedural Organic Dirt Path Canvas Texture
function createDirtPathTexture(
  mainColorHex: number,
  borderColorHex: number,
  highlightColorHex: number
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    const mainStr = '#' + mainColorHex.toString(16).padStart(6, '0');
    const borderStr = '#' + borderColorHex.toString(16).padStart(6, '0');
    const highlightStr = '#' + highlightColorHex.toString(16).padStart(6, '0');

    // 1. Base Soil Fill
    ctx.fillStyle = mainStr;
    ctx.fillRect(0, 0, 512, 512);

    // 2. Grainy Mottled Earth Texture
    const imgData = ctx.getImageData(0, 0, 512, 512);
    const data = imgData.data;
    for (let i = 0; i < data.length; i += 4) {
      const noise = (Math.random() - 0.5) * 32;
      data[i] = Math.min(255, Math.max(0, data[i] + noise));
      data[i + 1] = Math.min(255, Math.max(0, data[i + 1] + noise * 0.85));
      data[i + 2] = Math.min(255, Math.max(0, data[i + 2] + noise * 0.7));
    }
    ctx.putImageData(imgData, 0, 0);

    // 3. Worn Cart Wheel Ruts & Earthen Borders
    const grad = ctx.createLinearGradient(0, 0, 512, 0);
    grad.addColorStop(0, borderStr);
    grad.addColorStop(0.12, 'rgba(0, 0, 0, 0.35)');
    grad.addColorStop(0.3, highlightStr);
    grad.addColorStop(0.5, 'rgba(0, 0, 0, 0.15)');
    grad.addColorStop(0.7, highlightStr);
    grad.addColorStop(0.88, 'rgba(0, 0, 0, 0.35)');
    grad.addColorStop(1, borderStr);

    ctx.globalAlpha = 0.55;
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 512);
    ctx.globalAlpha = 1.0;

    // 4. Trail Pebbles and Small Stones
    ctx.fillStyle = 'rgba(235, 215, 190, 0.4)';
    for (let p = 0; p < 120; p++) {
      const px = Math.random() * 512;
      const py = Math.random() * 512;
      const rad = 1.2 + Math.random() * 2.8;
      ctx.beginPath();
      ctx.arc(px, py, rad, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(1, 4);
  return texture;
}

// Generate Procedural High-Detail Organic Biome Ground Texture with Subtle Topography Contours
function createCartographicMapTexture(
  biome: BiomeType,
  palette: ReturnType<typeof getBiomeTerrainPalette>
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 2048;
  canvas.height = 2048;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    // 1. Base Biome Ground Fill
    const hexStr = '#' + palette.groundColor.toString(16).padStart(6, '0');
    ctx.fillStyle = hexStr;
    ctx.fillRect(0, 0, 2048, 2048);

    // 2. Procedural terrain micro-texture
    const imgData = ctx.getImageData(0, 0, 2048, 2048);
    const data = imgData.data;
    for (let i = 0; i < data.length; i += 4) {
      const noise = (Math.random() - 0.5) * 16;
      data[i] = Math.min(255, Math.max(0, data[i] + noise));
      data[i + 1] = Math.min(255, Math.max(0, data[i + 1] + noise));
      data[i + 2] = Math.min(255, Math.max(0, data[i + 2] + noise));
    }
    ctx.putImageData(imgData, 0, 0);

    // Subtle dark gradient vignette around edges of the world
    const grad = ctx.createRadialGradient(1024, 1024, 400, 1024, 1024, 1400);
    grad.addColorStop(0, 'rgba(255, 255, 255, 0.03)');
    grad.addColorStop(0.7, 'rgba(0, 0, 0, 0.15)');
    grad.addColorStop(1, 'rgba(0, 0, 0, 0.65)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 2048, 2048);

    // 3. Delicate Topographical Elevation Contour Curves
    ctx.lineWidth = 1.0;
    ctx.strokeStyle = 'rgba(74, 222, 128, 0.12)';
    for (let r = 120; r <= 1350; r += 75) {
      ctx.beginPath();
      for (let angle = 0; angle <= Math.PI * 2; angle += 0.04) {
        const noise = Math.sin(angle * 5 + r * 0.01) * 24 + Math.cos(angle * 3) * 14;
        const rad = r + noise;
        const px = 1024 + Math.cos(angle) * rad;
        const py = 1024 + Math.sin(angle) * rad;
        if (angle === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.stroke();
    }

    // 4. Organic Flora & Ground Texture Patches
    const accentHex = palette.accentColor ? '#' + palette.accentColor.toString(16).padStart(6, '0') : '#22c55e';
    ctx.fillStyle = accentHex;
    ctx.globalAlpha = 0.08;
    for (let i = 0; i < 40; i++) {
      const rx = 100 + Math.random() * 1848;
      const ry = 100 + Math.random() * 1848;
      const rad = 25 + Math.random() * 60;
      ctx.beginPath();
      ctx.arc(rx, ry, rad, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1.0;
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  return texture;
}

// Generate 3D Ribbon Mesh for Real Roads mapped smoothly across Topographic Elevation
function createRoadRibbonMesh(
  road: MapRoadSegment,
  centerLat: number,
  centerLng: number,
  palette: ReturnType<typeof getBiomeTerrainPalette>,
  biome: BiomeType
): THREE.Group {
  const roadGroup = new THREE.Group();
  roadGroup.name = `3d_dirt_road_${road.id}`;

  const pts3D: { x: number; z: number }[] = [];
  road.points.forEach((pt) => {
    pts3D.push(projectGpsTo3D(pt.lat, pt.lng, centerLat, centerLng));
  });

  if (pts3D.length < 2) return roadGroup;

  // Filter points for smooth ribbon interpolation
  const cleanPts: { x: number; z: number }[] = [pts3D[0]];
  for (let i = 1; i < pts3D.length; i++) {
    const prev = cleanPts[cleanPts.length - 1];
    const curr = pts3D[i];
    const distSq = Math.pow(curr.x - prev.x, 2) + Math.pow(curr.z - prev.z, 2);
    if (distSq > 0.15) {
      cleanPts.push(curr);
    }
  }

  if (cleanPts.length < 2) return roadGroup;

  const isFootway = road.category === 'footway' || road.category === 'path';
  const isMajor = road.category === 'primary' || road.category === 'motorway' || road.category === 'secondary';

  // Road widths in 3D scene units
  const roadBaseWidthMeters = isFootway ? 3.2 : isMajor ? 8.4 : 5.6;
  const halfWidth = Math.max(0.65, (roadBaseWidthMeters * METER_SCALE) / 2);
  const shoulderHalfWidth = halfWidth * 1.35;

  // 1. Build Shoulder Underbed (Dark soil transition)
  const shoulderVerts: number[] = [];
  const shoulderIndices: number[] = [];

  // 2. Build Main Dirt Road
  const roadVerts: number[] = [];
  const roadUvs: number[] = [];
  const roadIndices: number[] = [];

  let accumulatedDist = 0;

  for (let i = 0; i < cleanPts.length; i++) {
    const curr = cleanPts[i];
    let dirX = 0;
    let dirZ = 0;

    if (i < cleanPts.length - 1) {
      const next = cleanPts[i + 1];
      dirX = next.x - curr.x;
      dirZ = next.z - curr.z;
    } else {
      const prev = cleanPts[i - 1];
      dirX = curr.x - prev.x;
      dirZ = curr.z - prev.z;
    }

    const len = Math.sqrt(dirX * dirX + dirZ * dirZ) || 1;
    dirX /= len;
    dirZ /= len;

    // Normal perpendicular vector (-dirZ, dirX)
    const normX = -dirZ;
    const normZ = dirX;

    if (i > 0) {
      const prev = cleanPts[i - 1];
      accumulatedDist += Math.sqrt(Math.pow(curr.x - prev.x, 2) + Math.pow(curr.z - prev.z, 2));
    }

    // Sample terrain elevation at this point
    const baseElev = getTerrainElevationAt(curr.x, curr.z, biome);

    // --- Shoulder Geometry ---
    const sLeftX = curr.x + normX * shoulderHalfWidth;
    const sLeftZ = curr.z + normZ * shoulderHalfWidth;
    const sRightX = curr.x - normX * shoulderHalfWidth;
    const sRightZ = curr.z - normZ * shoulderHalfWidth;

    // Elevation layering: Shoulder slightly above base terrain, road clearly elevated
    const sLeftY = getTerrainElevationAt(sLeftX, sLeftZ, biome) + 0.12;
    const sRightY = getTerrainElevationAt(sRightX, sRightZ, biome) + 0.12;

    shoulderVerts.push(sLeftX, sLeftY, sLeftZ);
    shoulderVerts.push(sRightX, sRightY, sRightZ);

    // --- Main Dirt Road Geometry ---
    const rLeftX = curr.x + normX * halfWidth;
    const rLeftZ = curr.z + normZ * halfWidth;
    const rRightX = curr.x - normX * halfWidth;
    const rRightZ = curr.z - normZ * halfWidth;

    const rLeftY = getTerrainElevationAt(rLeftX, rLeftZ, biome) + 0.22;
    const rRightY = getTerrainElevationAt(rRightX, rRightZ, biome) + 0.22;

    roadVerts.push(rLeftX, rLeftY, rLeftZ);
    roadVerts.push(rRightX, rRightY, rRightZ);

    // UV coordinates
    const vCoord = accumulatedDist * 0.14;
    roadUvs.push(0, vCoord);
    roadUvs.push(1, vCoord);

    if (i < cleanPts.length - 1) {
      const baseIdx = i * 2;
      shoulderIndices.push(baseIdx, baseIdx + 1, baseIdx + 2);
      shoulderIndices.push(baseIdx + 1, baseIdx + 3, baseIdx + 2);

      roadIndices.push(baseIdx, baseIdx + 1, baseIdx + 2);
      roadIndices.push(baseIdx + 1, baseIdx + 3, baseIdx + 2);
    }
  }

  // Shoulder Mesh
  const shoulderGeo = new THREE.BufferGeometry();
  shoulderGeo.setAttribute('position', new THREE.Float32BufferAttribute(shoulderVerts, 3));
  shoulderGeo.setIndex(shoulderIndices);
  shoulderGeo.computeVertexNormals();

  const shoulderMat = new THREE.MeshStandardMaterial({
    color: palette.roadBorderColor,
    roughness: 0.95,
    metalness: 0.02,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const shoulderMesh = new THREE.Mesh(shoulderGeo, shoulderMat);
  shoulderMesh.renderOrder = 4;
  shoulderMesh.receiveShadow = true;
  roadGroup.add(shoulderMesh);

  // Main Dirt Road Mesh
  const dirtTexture = createDirtPathTexture(
    palette.roadColor,
    palette.roadBorderColor,
    palette.roadHighlightColor
  );

  const roadGeo = new THREE.BufferGeometry();
  roadGeo.setAttribute('position', new THREE.Float32BufferAttribute(roadVerts, 3));
  roadGeo.setAttribute('uv', new THREE.Float32BufferAttribute(roadUvs, 2));
  roadGeo.setIndex(roadIndices);
  roadGeo.computeVertexNormals();

  const roadMat = new THREE.MeshStandardMaterial({
    map: dirtTexture,
    roughness: 0.92,
    metalness: 0.04,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });

  const roadMesh = new THREE.Mesh(roadGeo, roadMat);
  roadMesh.renderOrder = 5;
  roadMesh.receiveShadow = true;
  roadGroup.add(roadMesh);

  // Rustic Timber Lantern Posts along roadsides
  if (cleanPts.length >= 3) {
    const stepInterval = isMajor ? 4 : 6;
    for (let i = 1; i < cleanPts.length - 1; i += stepInterval) {
      const curr = cleanPts[i];
      const next = cleanPts[i + 1];
      const dirX = next.x - curr.x;
      const dirZ = next.z - curr.z;
      const len = Math.sqrt(dirX * dirX + dirZ * dirZ) || 1;
      const normX = -dirZ / len;
      const normZ = dirX / len;

      const side = i % 2 === 0 ? 1 : -1;
      const lanternOffset = shoulderHalfWidth + 0.6;
      const lanternX = curr.x + normX * lanternOffset * side;
      const lanternZ = curr.z + normZ * lanternOffset * side;
      const lanternY = getTerrainElevationAt(lanternX, lanternZ, biome);

      const postGroup = new THREE.Group();
      postGroup.position.set(lanternX, lanternY, lanternZ);

      // Wooden Timber Post
      const timberGeo = new THREE.CylinderGeometry(0.1, 0.14, 2.0, 5);
      const timberMat = new THREE.MeshStandardMaterial({ color: 0x452210, roughness: 0.9 });
      const timberMesh = new THREE.Mesh(timberGeo, timberMat);
      timberMesh.position.y = 1.0;
      postGroup.add(timberMesh);

      // Warm Amber Lantern
      const torchGeo = new THREE.DodecahedronGeometry(0.2, 0);
      const torchMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b });
      const torchMesh = new THREE.Mesh(torchGeo, torchMat);
      torchMesh.position.y = 2.05;
      postGroup.add(torchMesh);

      roadGroup.add(postGroup);
    }
  }

  return roadGroup;
}

// Generate 3D Stylized Foliage / Tree Group for Real Green Areas (Parques / Florestas / Matas)
function create3DTree(
  x: number,
  z: number,
  biome: BiomeType,
  palette: ReturnType<typeof getBiomeTerrainPalette>,
  scaleFactor: number = 1.0
): THREE.Group {
  const treeGroup = new THREE.Group();
  const groundY = getTerrainElevationAt(x, z, biome);
  treeGroup.position.set(x, groundY, z);
  treeGroup.scale.set(scaleFactor, scaleFactor, scaleFactor);

  // Trunk
  const trunkGeo = new THREE.CylinderGeometry(0.2, 0.32, 1.8, 6);
  const trunkMat = new THREE.MeshStandardMaterial({
    color: palette.treeTrunkColor || 0x451a03,
    roughness: 0.9,
  });
  const trunk = new THREE.Mesh(trunkGeo, trunkMat);
  trunk.position.y = 0.9;
  trunk.castShadow = true;
  trunk.receiveShadow = true;
  treeGroup.add(trunk);

  // Canopy with randomized layers
  const foliageColors = palette.treeFoliageColors || [0x15803d, 0x16a34a, 0x166534];
  const color1 = foliageColors[Math.floor(Math.random() * foliageColors.length)];
  const color2 = foliageColors[Math.floor(Math.random() * foliageColors.length)];

  // Lower Canopy Tier
  const lowerFoliageGeo = new THREE.DodecahedronGeometry(1.4, 0);
  const lowerMat = new THREE.MeshStandardMaterial({
    color: color1,
    roughness: 0.85,
    flatShading: true,
  });
  const lowerMesh = new THREE.Mesh(lowerFoliageGeo, lowerMat);
  lowerMesh.position.y = 2.2;
  lowerMesh.scale.set(1.1, 0.9, 1.1);
  lowerMesh.castShadow = true;
  treeGroup.add(lowerMesh);

  // Upper Canopy Tier
  const upperFoliageGeo = new THREE.DodecahedronGeometry(1.0, 0);
  const upperMat = new THREE.MeshStandardMaterial({
    color: color2,
    roughness: 0.85,
    flatShading: true,
  });
  const upperMesh = new THREE.Mesh(upperFoliageGeo, upperMat);
  upperMesh.position.y = 3.2;
  upperMesh.scale.set(0.9, 1.0, 0.9);
  upperMesh.castShadow = true;
  treeGroup.add(upperMesh);

  return treeGroup;
}

// Generate 3D Rock Outcrop & Mineral Vein for Real Stone / Mining Areas (Pedreiras / Montanhas)
function create3DRockCluster(
  x: number,
  z: number,
  biome: BiomeType,
  palette: ReturnType<typeof getBiomeTerrainPalette>,
  scaleFactor: number = 1.0
): THREE.Group {
  const rockGroup = new THREE.Group();
  const groundY = getTerrainElevationAt(x, z, biome);
  rockGroup.position.set(x, groundY, z);
  rockGroup.scale.set(scaleFactor, scaleFactor, scaleFactor);

  const rockColors = palette.rockColors || [0x57534e, 0x44403c, 0x6b7280];
  const rockColor = rockColors[Math.floor(Math.random() * rockColors.length)];

  const rockMat = new THREE.MeshStandardMaterial({
    color: rockColor,
    roughness: 0.88,
    metalness: 0.15,
    flatShading: true,
  });

  // Main Boulder
  const mainBoulderGeo = new THREE.DodecahedronGeometry(1.1, 0);
  const mainBoulder = new THREE.Mesh(mainBoulderGeo, rockMat);
  mainBoulder.position.y = 0.6;
  mainBoulder.scale.set(1.4, 0.9, 1.2);
  mainBoulder.rotation.set(Math.random() * 0.4, Math.random() * Math.PI, Math.random() * 0.3);
  mainBoulder.castShadow = true;
  mainBoulder.receiveShadow = true;
  rockGroup.add(mainBoulder);

  // Secondary Flanking Rock
  const sideRockGeo = new THREE.DodecahedronGeometry(0.7, 0);
  const sideRock = new THREE.Mesh(sideRockGeo, rockMat);
  sideRock.position.set(0.9, 0.35, -0.4);
  sideRock.scale.set(1.1, 0.8, 0.9);
  sideRock.rotation.set(0.3, 0.5, -0.2);
  sideRock.castShadow = true;
  rockGroup.add(sideRock);

  // Glowing Ore Vein Crystal Accent
  const oreGeo = new THREE.ConeGeometry(0.25, 0.7, 5);
  const oreMat = new THREE.MeshStandardMaterial({
    color: palette.oreColor || 0xeab308,
    emissive: palette.oreColor || 0xeab308,
    emissiveIntensity: 0.6,
    roughness: 0.3,
    metalness: 0.7,
    flatShading: true,
  });
  const oreCrystal = new THREE.Mesh(oreGeo, oreMat);
  oreCrystal.position.set(-0.3, 0.95, 0.4);
  oreCrystal.rotation.set(0.4, 0.2, -0.5);
  rockGroup.add(oreCrystal);

  return rockGroup;
}

// Generate 3D Terrain Polygons (Parks, Forests, Rivers, Water Bodies)
function createTerrainPolygonMesh(
  polygon: MapTerrainPolygon,
  centerLat: number,
  centerLng: number,
  palette: ReturnType<typeof getBiomeTerrainPalette>,
  biome: BiomeType
): {
  mesh: THREE.Mesh;
  isWater: boolean;
  decorations?: THREE.Object3D[];
} | null {
  const pts3D: { x: number; z: number }[] = [];
  polygon.points.forEach((pt) => {
    pts3D.push(projectGpsTo3D(pt.lat, pt.lng, centerLat, centerLng));
  });

  if (pts3D.length < 3) return null;

  const isWater =
    polygon.category === 'water' ||
    polygon.category === 'river' ||
    polygon.category === 'lake';

  const isParkOrForest =
    polygon.category === 'park' ||
    polygon.category === 'forest' ||
    polygon.category === 'grass';

  const isDryTerrain =
    polygon.category === 'sand' ||
    polygon.category === 'beach';

  const isRockOrMountain =
    polygon.category === 'rock' ||
    polygon.category === 'urban' ||
    polygon.category === 'residential';

  // Calculate polygon center
  let avgX = 0;
  let avgZ = 0;
  pts3D.forEach((p) => {
    avgX += p.x;
    avgZ += p.z;
  });
  avgX /= pts3D.length;
  avgZ /= pts3D.length;

  const shape = new THREE.Shape();
  shape.moveTo(pts3D[0].x, pts3D[0].z);
  for (let i = 1; i < pts3D.length; i++) {
    shape.lineTo(pts3D[i].x, pts3D[i].z);
  }
  shape.closePath();

  const shapeGeo = new THREE.ShapeGeometry(shape);
  shapeGeo.rotateX(Math.PI / 2);

  // Deform shape vertices to match topographic elevation
  const posAttr = shapeGeo.attributes.position;
  for (let i = 0; i < posAttr.count; i++) {
    const vx = posAttr.getX(i);
    const vz = posAttr.getZ(i);
    const elev = getTerrainElevationAt(vx, vz, biome);
    // Water slightly recessed, park/grass sits flat directly on base ground (+0.02)
    posAttr.setY(i, isWater ? elev - 0.22 : elev + 0.02);
  }
  shapeGeo.computeVertexNormals();

  const terrainColor = isWater
    ? palette.waterColor
    : isDryTerrain
    ? 0xc79a58
    : polygon.category === 'rock'
    ? 0x6f6b64
    : palette.grassColor;
  const material = new THREE.MeshStandardMaterial({
    color: terrainColor,
    roughness: isWater ? 0.1 : 0.88,
    metalness: isWater ? 0.35 : 0.04,
    transparent: isWater,
    opacity: isWater ? palette.waterOpacity : 0.95,
    emissive: isWater ? palette.waterEmissive : 0x000000,
    emissiveIntensity: isWater ? 0.35 : 0.0,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: isWater ? 1 : 0,
    polygonOffsetUnits: isWater ? 1 : 0,
  });

  const mesh = new THREE.Mesh(shapeGeo, material);
  mesh.renderOrder = isWater ? 2 : 1; // Lower than road shoulders (4) and roads (5)
  mesh.receiveShadow = !isWater;
  mesh.name = `3d_terrain_${polygon.id}`;

  const decorations: THREE.Object3D[] = [];

  // Transpose Green Areas to Dense Trees & Flora
  if (isParkOrForest) {
    const densityMultiplier = polygon.category === 'forest' ? 2.5 : 1.4;
    const treeCount = Math.min(28, Math.max(5, Math.floor(pts3D.length * densityMultiplier)));
    for (let k = 0; k < treeCount; k++) {
      const angle = (k / treeCount) * Math.PI * 2 + (k % 3) * 0.4;
      const radius = 5 + (k % 4) * 4.5;
      const treeX = avgX + Math.cos(angle) * radius;
      const treeZ = avgZ + Math.sin(angle) * radius;
      const scale = 0.8 + (k % 3) * 0.35;

      const tree = create3DTree(treeX, treeZ, biome, palette, scale);
      decorations.push(tree);
    }
  }

  // Transpose Stone / Mountain / Quarry Areas to 3D Rock Outcrops & Ores
  if (isRockOrMountain && pts3D.length >= 4) {
    const rockCount = Math.min(6, Math.max(2, Math.floor(pts3D.length * 0.6)));
    for (let k = 0; k < rockCount; k++) {
      const angle = (k / rockCount) * Math.PI * 2;
      const radius = 4 + (k % 3) * 3;
      const rx = avgX + Math.cos(angle) * radius;
      const rz = avgZ + Math.sin(angle) * radius;
      const scale = 0.9 + (k % 2) * 0.4;

      const rock = create3DRockCluster(rx, rz, biome, palette, scale);
      decorations.push(rock);
    }
  }

  return { mesh, isWater, decorations };
}

// Build the entire 3D Map Reconstruction Mesh System
export function build3DMapTerrain(
  featureSet: MapFeatureSet,
  centerLat: number,
  centerLng: number,
  biome: BiomeType = 'primeval_forest'
): Map3DMeshGroup {
  setActiveElevationModel(featureSet, centerLat, centerLng);
  const rootGroup = new THREE.Group();
  rootGroup.name = '3D_MAP_RECONSTRUCTION_ROOT';

  const palette = getBiomeTerrainPalette(biome);
  const waterMeshes: THREE.Mesh[] = [];
  const roadMeshes: THREE.Mesh[] = [];
  const terrainMeshes: THREE.Mesh[] = [];
  const buildingMeshes: THREE.Mesh[] = [];
  const decorations: THREE.Object3D[] = [];

  // 1. High-Detail Subdivided Topographic Base Ground Mesh (160x160 grid for grand seamless landscapes)
  const planeSize = Math.max(featureSet.radiusMeters * 2.2, 3400) * METER_SCALE;
  const segments = 160;
  const baseGeo = new THREE.PlaneGeometry(planeSize, planeSize, segments, segments);

  // Apply continuous elevation function to every vertex
  const posAttr = baseGeo.attributes.position;
  for (let i = 0; i < posAttr.count; i++) {
    const vx = posAttr.getX(i);
    const vy = posAttr.getY(i);
    // Note: PlaneGeometry is in XY plane initially; rotation.x = -PI/2 maps Y to -Z
    const elevation = getTerrainElevationAt(vx, -vy, biome);
    posAttr.setZ(i, elevation);
  }
  baseGeo.computeVertexNormals();

  const cartoTexture = createCartographicMapTexture(biome, palette);
  const baseMat = new THREE.MeshStandardMaterial({
    map: cartoTexture,
    roughness: palette.groundRoughness,
    metalness: 0.04,
    flatShading: true,
  });

  const baseGroundMesh = new THREE.Mesh(baseGeo, baseMat);
  baseGroundMesh.rotation.x = -Math.PI / 2;
  baseGroundMesh.receiveShadow = true;
  baseGroundMesh.name = '3d_base_ground_plane';
  rootGroup.add(baseGroundMesh);
  terrainMeshes.push(baseGroundMesh);

  // Outer Horizon Ground Skirt (Blends smoothly into infinite distance and fog)
  const skirtGeo = new THREE.RingGeometry(planeSize * 0.49, planeSize * 1.8, 64);
  const skirtMat = new THREE.MeshStandardMaterial({
    color: palette.groundColor,
    roughness: 0.95,
    metalness: 0.0,
    flatShading: true,
  });
  const skirtMesh = new THREE.Mesh(skirtGeo, skirtMat);
  skirtMesh.rotation.x = -Math.PI / 2;
  skirtMesh.position.y = -0.3;
  rootGroup.add(skirtMesh);

  // 2. Reconstruct 3D Terrain Polygons (Green Areas -> Trees, Stone Areas -> Mines/Rocks, Water -> Lakes/Rivers)
  featureSet.terrains.forEach((poly) => {
    const result = createTerrainPolygonMesh(poly, centerLat, centerLng, palette, biome);
    if (!result) return;

    rootGroup.add(result.mesh);
    if (result.isWater) {
      waterMeshes.push(result.mesh);
    } else {
      terrainMeshes.push(result.mesh);
    }

    if (result.decorations) {
      result.decorations.forEach((dec) => {
        rootGroup.add(dec);
        decorations.push(dec);
      });
    }
  });

  // Also scatter organic trees and rock outcroppings in natural landscape around the map
  const naturalScatters = 64;
  for (let s = 0; s < naturalScatters; s++) {
    const angle = (s / naturalScatters) * Math.PI * 2 + Math.sin(s) * 0.5;
    const dist = 18 + (s % 10) * 24 + Math.cos(s * 2) * 12;
    const nx = Math.cos(angle) * dist;
    const nz = Math.sin(angle) * dist;

    if (s % 3 === 0) {
      // Rock outcrop with mineral ore
      const rock = create3DRockCluster(nx, nz, biome, palette, 0.85 + (s % 2) * 0.35);
      rootGroup.add(rock);
      decorations.push(rock);
    } else {
      // Lush Tree
      const tree = create3DTree(nx, nz, biome, palette, 0.85 + (s % 4) * 0.3);
      rootGroup.add(tree);
      decorations.push(tree);
    }
  }

  // 3. Reconstruct Real Roads as 3D Ribbon Paths conforming to Topographic Hills
  featureSet.roads.forEach((road) => {
    const roadGroup = createRoadRibbonMesh(road, centerLat, centerLng, palette, biome);
    rootGroup.add(roadGroup);
    roadGroup.children.forEach((child) => {
      if (child instanceof THREE.Mesh) {
        roadMeshes.push(child);
      }
    });
  });

  // 4. Horizon Boundary Horizon Glow Ring
  const ringGeo = new THREE.RingGeometry(planeSize * 0.47, planeSize * 0.5, 64);
  const ringMat = new THREE.MeshBasicMaterial({
    color: palette.accentColor,
    transparent: true,
    opacity: 0.3,
    side: THREE.DoubleSide,
  });
  const ringMesh = new THREE.Mesh(ringGeo, ringMat);
  ringMesh.rotation.x = -Math.PI / 2;
  ringMesh.position.y = 0.15;
  rootGroup.add(ringMesh);

  // 5. Water Animation & Disposals
  const animate = (time: number) => {
    // Water shimmer and subtle wave oscillation
    waterMeshes.forEach((mesh, idx) => {
      mesh.position.y = Math.sin(time * 2.2 + idx * 1.5) * 0.03;
      if (mesh.material instanceof THREE.MeshStandardMaterial) {
        mesh.material.emissiveIntensity = 0.3 + Math.sin(time * 1.8 + idx) * 0.15;
      }
    });

    // Gentle sway of trees and flora
    decorations.forEach((dec, idx) => {
      if (dec instanceof THREE.Group) {
        dec.rotation.y = Math.sin(time * 0.9 + idx) * 0.04;
      }
    });
  };

  let currentGroundTexture: THREE.CanvasTexture = cartoTexture;

  const updateGroundTexture = (canvas: HTMLCanvasElement) => {
    try {
      const newTexture = new THREE.CanvasTexture(canvas);
      newTexture.wrapS = THREE.ClampToEdgeWrapping;
      newTexture.wrapT = THREE.ClampToEdgeWrapping;
      newTexture.needsUpdate = true;

      baseGroundMesh.material = new THREE.MeshStandardMaterial({
        map: newTexture,
        roughness: 0.9,
        metalness: 0.02,
        flatShading: true,
      });

      currentGroundTexture.dispose();
      currentGroundTexture = newTexture;
    } catch (e) {
      console.warn('Failed to update ground texture:', e);
    }
  };

  const dispose = () => {
    currentGroundTexture.dispose();
    rootGroup.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        if (Array.isArray(obj.material)) {
          obj.material.forEach((m) => m.dispose());
        } else {
          obj.material.dispose();
        }
      }
    });
    rootGroup.clear();
  };

  return {
    group: rootGroup,
    waterMeshes,
    roadMeshes,
    terrainMeshes,
    buildingMeshes,
    decorations,
    featureSet,
    dispose,
    animate,
    updateGroundTexture,
  };
}
