import * as THREE from 'three';
import {
  Map3DMeshGroup,
  MapFeatureSet,
  MapRoadSegment,
  MapTerrainPolygon,
} from '../types/map3d';
import { BiomeType } from '../types/game';

export const METER_SCALE = 0.38; // 1 meter = 0.38 Three.js scene units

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
        roadColor: 0x18181b,
        curbColor: 0x78350f,
        grassColor: 0x451a03,
        waterColor: 0xd97706, // Lava
        waterOpacity: 0.9,
        waterEmissive: 0xb45309,
        accentColor: 0xf97316,
        gridColor: 'rgba(249, 115, 22, 0.22)',
        contourColor: 'rgba(251, 146, 60, 0.14)',
        borderColor: '#ea580c',
      };
    case 'tundra_peaks':
      return {
        groundColor: 0x1e293b,
        groundRoughness: 0.85,
        roadColor: 0x334155,
        curbColor: 0x64748b,
        grassColor: 0x0284c7,
        waterColor: 0x0ea5e9, // Freezing ice-water
        waterOpacity: 0.85,
        waterEmissive: 0x0369a1,
        accentColor: 0x38bdf8,
        gridColor: 'rgba(56, 189, 248, 0.22)',
        contourColor: 'rgba(125, 211, 252, 0.14)',
        borderColor: '#0284c7',
      };
    case 'coastal_shallows':
      return {
        groundColor: 0x292524,
        groundRoughness: 0.88,
        roadColor: 0x3f3f46,
        curbColor: 0xa8a29e,
        grassColor: 0xb45309,
        waterColor: 0x06b6d4, // Tropical cyan
        waterOpacity: 0.8,
        waterEmissive: 0x0891b2,
        accentColor: 0x22d3ee,
        gridColor: 'rgba(34, 211, 238, 0.22)',
        contourColor: 'rgba(103, 232, 249, 0.14)',
        borderColor: '#0891b2',
      };
    case 'ancient_ruins':
      return {
        groundColor: 0x181424,
        groundRoughness: 0.88,
        roadColor: 0x2e2540,
        curbColor: 0x9333ea,
        grassColor: 0x581c87,
        waterColor: 0xa855f7, // Arcane ether
        waterOpacity: 0.85,
        waterEmissive: 0x7e22ce,
        accentColor: 0xc084fc,
        gridColor: 'rgba(192, 132, 252, 0.22)',
        contourColor: 'rgba(216, 180, 254, 0.14)',
        borderColor: '#9333ea',
      };
    case 'redwood_highlands':
      return {
        groundColor: 0x1c1917,
        groundRoughness: 0.88,
        roadColor: 0x292524,
        curbColor: 0x78716c,
        grassColor: 0x15803d,
        waterColor: 0x0284c7,
        waterOpacity: 0.85,
        waterEmissive: 0x0369a1,
        accentColor: 0x4ade80,
        gridColor: 'rgba(74, 222, 128, 0.22)',
        contourColor: 'rgba(134, 239, 172, 0.14)',
        borderColor: '#16a34a',
      };
    case 'primeval_forest':
    default:
      return {
        groundColor: 0x122316,
        groundRoughness: 0.88,
        roadColor: 0x27272a,
        curbColor: 0x71717a,
        grassColor: 0x166534,
        waterColor: 0x0284c7,
        waterOpacity: 0.82,
        waterEmissive: 0x0284c7,
        accentColor: 0x22c55e,
        gridColor: 'rgba(34, 197, 94, 0.22)',
        contourColor: 'rgba(74, 222, 128, 0.14)',
        borderColor: '#22c55e',
      };
  }
}

// Generate Procedural High-Detail Organic Biome Ground Texture with Subtle Topography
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

    // 2. Procedural terrain micro-texture (noise patches)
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

    // 3. Delicate Topographical Elevation Contour Curves (Curvas de Nível)
    ctx.lineWidth = 1.0;
    ctx.strokeStyle = palette.contourColor;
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

    // 4. Subtle Tactical Coordinate Grid Lines
    const gridSize = 160;
    ctx.lineWidth = 0.8;
    ctx.strokeStyle = palette.gridColor;

    for (let x = gridSize; x < 2048; x += gridSize) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, 2048);
      ctx.stroke();

      // Coordinate Labels
      ctx.fillStyle = palette.accentColor ? '#' + palette.accentColor.toString(16).padStart(6, '0') : '#d97706';
      ctx.font = 'bold 13px monospace';
      ctx.globalAlpha = 0.45;
      const colLetter = String.fromCharCode(65 + Math.floor(x / gridSize) - 1);
      ctx.fillText(`SECTOR ${colLetter}`, x + 6, 32);
      ctx.fillText(`${Math.round((x - 1024) * 0.4)}m`, x + 6, 2020);
      ctx.globalAlpha = 1.0;
    }

    for (let y = gridSize; y < 2048; y += gridSize) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(2048, y);
      ctx.stroke();

      // Row Labels
      ctx.fillStyle = '#94a3b8';
      ctx.font = 'bold 12px monospace';
      ctx.globalAlpha = 0.4;
      const rowNum = Math.floor(y / gridSize);
      ctx.fillText(`LAT-0${rowNum}`, 18, y - 6);
      ctx.globalAlpha = 1.0;
    }

    // 5. Subtle Outer Cartographic Border Frame
    ctx.lineWidth = 8;
    ctx.strokeStyle = 'rgba(217, 119, 6, 0.4)';
    ctx.strokeRect(20, 20, 2008, 2008);

    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgba(254, 240, 138, 0.3)';
    ctx.strokeRect(32, 32, 1984, 1984);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  return texture;
}

// Generate 3D Ribbon Mesh for a Road Segment with curbs and markings
function createRoadRibbonMesh(
  road: MapRoadSegment,
  centerLat: number,
  centerLng: number,
  palette: ReturnType<typeof getBiomeTerrainPalette>
): THREE.Group {
  const roadGroup = new THREE.Group();
  roadGroup.name = `3d_road_${road.id}`;

  const pts3D: { x: number; z: number }[] = [];
  road.points.forEach((pt) => {
    pts3D.push(projectGpsTo3D(pt.lat, pt.lng, centerLat, centerLng));
  });

  if (pts3D.length < 2) return roadGroup;

  // Filter out duplicate or overly tight points
  const cleanPts: { x: number; z: number }[] = [pts3D[0]];
  for (let i = 1; i < pts3D.length; i++) {
    const prev = cleanPts[cleanPts.length - 1];
    const curr = pts3D[i];
    const distSq = Math.pow(curr.x - prev.x, 2) + Math.pow(curr.z - prev.z, 2);
    if (distSq > 0.25) {
      cleanPts.push(curr);
    }
  }

  if (cleanPts.length < 2) return roadGroup;

  const halfWidth = ((road.width || 4.2) * METER_SCALE) / 2;
  const isFootway = road.category === 'footway' || road.category === 'path';
  const isMajor = road.category === 'primary' || road.category === 'motorway' || road.category === 'secondary';

  // Build vertices and indices for ribbon geometry
  const vertices: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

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

    // Left vertex
    const leftX = curr.x + normX * halfWidth;
    const leftZ = curr.z + normZ * halfWidth;
    // Right vertex
    const rightX = curr.x - normX * halfWidth;
    const rightZ = curr.z - normZ * halfWidth;

    const roadY = isFootway ? 0.08 : 0.12;

    vertices.push(leftX, roadY, leftZ);
    vertices.push(rightX, roadY, rightZ);

    uvs.push(0, accumulatedDist * 0.2);
    uvs.push(1, accumulatedDist * 0.2);

    if (i < cleanPts.length - 1) {
      const baseIdx = i * 2;
      indices.push(baseIdx, baseIdx + 1, baseIdx + 2);
      indices.push(baseIdx + 1, baseIdx + 3, baseIdx + 2);
    }
  }

  const roadGeo = new THREE.BufferGeometry();
  roadGeo.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  roadGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  roadGeo.setIndex(indices);
  roadGeo.computeVertexNormals();

  const roadMat = new THREE.MeshStandardMaterial({
    color: isFootway ? 0x78716c : palette.roadColor,
    roughness: isFootway ? 0.95 : 0.7,
    metalness: 0.08,
  });

  const roadMesh = new THREE.Mesh(roadGeo, roadMat);
  roadMesh.receiveShadow = true;
  roadGroup.add(roadMesh);

  // Add Street Marking along center line for major roads
  if (isMajor && cleanPts.length > 2) {
    const markVertices: number[] = [];
    const markIndices: number[] = [];
    const markHalfW = halfWidth * 0.1;

    for (let i = 0; i < cleanPts.length; i++) {
      const curr = cleanPts[i];
      let dirX = 0, dirZ = 0;
      if (i < cleanPts.length - 1) {
        dirX = cleanPts[i + 1].x - curr.x;
        dirZ = cleanPts[i + 1].z - curr.z;
      } else {
        dirX = curr.x - cleanPts[i - 1].x;
        dirZ = curr.z - cleanPts[i - 1].z;
      }
      const len = Math.sqrt(dirX * dirX + dirZ * dirZ) || 1;
      const normX = (-dirZ / len) * markHalfW;
      const normZ = (dirX / len) * markHalfW;

      markVertices.push(curr.x + normX, 0.14, curr.z + normZ);
      markVertices.push(curr.x - normX, 0.14, curr.z - normZ);

      if (i < cleanPts.length - 1) {
        const b = i * 2;
        markIndices.push(b, b + 1, b + 2);
        markIndices.push(b + 1, b + 3, b + 2);
      }
    }

    const markGeo = new THREE.BufferGeometry();
    markGeo.setAttribute('position', new THREE.Float32BufferAttribute(markVertices, 3));
    markGeo.setIndex(markIndices);
    markGeo.computeVertexNormals();

    const markMat = new THREE.MeshBasicMaterial({
      color: 0xfacc15,
      transparent: true,
      opacity: 0.9,
    });
    const markMesh = new THREE.Mesh(markGeo, markMat);
    roadGroup.add(markMesh);
  }

  // Decorative Street Lanterns / Posts along major roads (spaced ~35m apart)
  if (isMajor && cleanPts.length >= 3) {
    for (let i = 1; i < cleanPts.length - 1; i += 3) {
      const curr = cleanPts[i];
      const next = cleanPts[i + 1];
      const dirX = next.x - curr.x;
      const dirZ = next.z - curr.z;
      const len = Math.sqrt(dirX * dirX + dirZ * dirZ) || 1;
      const normX = -dirZ / len;
      const normZ = dirX / len;

      const lampDist = halfWidth + 0.8;
      const lampPos = {
        x: curr.x + normX * lampDist,
        z: curr.z + normZ * lampDist,
      };

      const lampGroup = new THREE.Group();
      lampGroup.position.set(lampPos.x, 0, lampPos.z);

      // Post
      const postGeo = new THREE.CylinderGeometry(0.1, 0.14, 2.6, 6);
      const postMat = new THREE.MeshStandardMaterial({ color: 0x27272a, roughness: 0.5 });
      const postMesh = new THREE.Mesh(postGeo, postMat);
      postMesh.position.y = 1.3;
      lampGroup.add(postMesh);

      // Lantern Glass / Light
      const bulbGeo = new THREE.DodecahedronGeometry(0.26);
      const bulbMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
      const bulbMesh = new THREE.Mesh(bulbGeo, bulbMat);
      bulbMesh.position.y = 2.6;
      lampGroup.add(bulbMesh);

      roadGroup.add(lampGroup);
    }
  }

  return roadGroup;
}

// Generate 3D Terrain Polygons (Parks, Forests, Rivers, Water Bodies, Plazas)
function createTerrainPolygonMesh(
  polygon: MapTerrainPolygon,
  centerLat: number,
  centerLng: number,
  palette: ReturnType<typeof getBiomeTerrainPalette>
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

  const shape = new THREE.Shape();
  shape.moveTo(pts3D[0].x, pts3D[0].z);
  for (let i = 1; i < pts3D.length; i++) {
    shape.lineTo(pts3D[i].x, pts3D[i].z);
  }
  shape.closePath();

  const isWater =
    polygon.category === 'water' ||
    polygon.category === 'river' ||
    polygon.category === 'lake';

  const isParkOrForest =
    polygon.category === 'park' ||
    polygon.category === 'forest' ||
    polygon.category === 'grass';

  const isUrbanOrPlaza =
    polygon.category === 'urban' ||
    polygon.category === 'residential' ||
    polygon.category === 'commercial';

  let fillColor = palette.grassColor;
  let elevationY = 0.05;
  let opacity = 1.0;
  let emissive = 0x000000;

  if (isWater) {
    fillColor = palette.waterColor;
    elevationY = -0.15;
    opacity = palette.waterOpacity;
    emissive = palette.waterEmissive;
  } else if (isParkOrForest) {
    fillColor = palette.grassColor;
    elevationY = 0.06;
  } else if (isUrbanOrPlaza) {
    fillColor = 0x3f3f46;
    elevationY = 0.04;
  }

  const shapeGeo = new THREE.ShapeGeometry(shape);
  shapeGeo.rotateX(Math.PI / 2);

  const material = new THREE.MeshStandardMaterial({
    color: fillColor,
    roughness: isWater ? 0.1 : 0.85,
    metalness: isWater ? 0.3 : 0.05,
    transparent: isWater,
    opacity: opacity,
    emissive: emissive,
    emissiveIntensity: isWater ? 0.35 : 0.0,
    side: THREE.DoubleSide,
  });

  const mesh = new THREE.Mesh(shapeGeo, material);
  mesh.position.y = elevationY;
  mesh.receiveShadow = !isWater;
  mesh.name = `3d_terrain_${polygon.id}`;

  const decorations: THREE.Object3D[] = [];

  // Add decorative trees & wildflowers in park/forest polygons
  if (isParkOrForest && pts3D.length >= 4) {
    let avgX = 0, avgZ = 0;
    pts3D.forEach((p) => { avgX += p.x; avgZ += p.z; });
    avgX /= pts3D.length;
    avgZ /= pts3D.length;

    for (let k = 0; k < 6; k++) {
      const angle = (k / 6) * Math.PI * 2;
      const radius = 6 + (k % 3) * 4;
      const decX = avgX + Math.cos(angle) * radius;
      const decZ = avgZ + Math.sin(angle) * radius;

      const treeGroup = new THREE.Group();
      treeGroup.position.set(decX, elevationY, decZ);

      // Low-poly tree trunk
      const trunkGeo = new THREE.CylinderGeometry(0.18, 0.26, 1.4, 5);
      const trunkMat = new THREE.MeshStandardMaterial({ color: 0x451a03, roughness: 0.9 });
      const trunkMesh = new THREE.Mesh(trunkGeo, trunkMat);
      trunkMesh.position.y = 0.7;
      treeGroup.add(trunkMesh);

      // Low-poly foliage
      const foliageGeo = new THREE.DodecahedronGeometry(1.2 + (k % 2) * 0.4, 0);
      const foliageMat = new THREE.MeshStandardMaterial({
        color: k % 2 === 0 ? 0x15803d : 0x16a34a,
        roughness: 0.85,
        flatShading: true,
      });
      const foliageMesh = new THREE.Mesh(foliageGeo, foliageMat);
      foliageMesh.position.y = 2.0;
      treeGroup.add(foliageMesh);

      decorations.push(treeGroup);
    }
  }

  return { mesh, isWater, decorations };
}

// Generate 3D Floating District / Landmark Label Sprite
function create3DLandmarkBillboard(text: string, subtitle: string, posX: number, posZ: number): THREE.Object3D {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 140;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    // Backdrop Badge
    ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
    ctx.beginPath();
    ctx.roundRect(10, 10, 492, 120, 24);
    ctx.fill();

    // Border
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#f59e0b';
    ctx.stroke();

    // Inner Glow Line
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = '#fde68a';
    ctx.beginPath();
    ctx.roundRect(16, 16, 480, 108, 18);
    ctx.stroke();

    // Title
    ctx.font = 'bold 36px serif, "Cinzel", "Segoe UI"';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fbbf24';
    ctx.shadowColor = '#000000';
    ctx.shadowBlur = 6;
    ctx.fillText(text, 256, 62);

    // Subtitle
    ctx.font = 'bold 20px monospace, sans-serif';
    ctx.fillStyle = '#94a3b8';
    ctx.shadowBlur = 3;
    ctx.fillText(subtitle, 256, 102);
  }

  const texture = new THREE.CanvasTexture(canvas);
  const spriteMat = new THREE.SpriteMaterial({
    map: texture,
    transparent: true,
    depthTest: false,
  });
  const sprite = new THREE.Sprite(spriteMat);
  sprite.scale.set(18, 4.8, 1);
  sprite.position.set(posX, 14, posZ);
  sprite.name = `landmark_billboard_${text}`;
  return sprite;
}

// Build the entire 3D Map Reconstruction Mesh System
export function build3DMapTerrain(
  featureSet: MapFeatureSet,
  centerLat: number,
  centerLng: number,
  biome: BiomeType = 'primeval_forest'
): Map3DMeshGroup {
  const rootGroup = new THREE.Group();
  rootGroup.name = '3D_MAP_RECONSTRUCTION_ROOT';

  const palette = getBiomeTerrainPalette(biome);
  const waterMeshes: THREE.Mesh[] = [];
  const roadMeshes: THREE.Mesh[] = [];
  const terrainMeshes: THREE.Mesh[] = [];
  const decorations: THREE.Object3D[] = [];

  // 1. High-Detail Textured Cartographic Base Ground Plane
  const planeSize = Math.max(featureSet.radiusMeters * 3.4, 750) * METER_SCALE;
  const segments = 64;
  const baseGeo = new THREE.PlaneGeometry(planeSize, planeSize, segments, segments);

  // Subtle procedural elevation contours
  const posAttr = baseGeo.attributes.position;
  for (let i = 0; i < posAttr.count; i++) {
    const vx = posAttr.getX(i);
    const vy = posAttr.getY(i);
    const elevation = Math.sin(vx * 0.03) * Math.cos(vy * 0.03) * 0.45 + Math.sin(vx * 0.06 + vy * 0.06) * 0.2;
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

  // 2. Reconstruct 3D Terrain Polygons (Parks, Forests, Rivers, Water Bodies, Plazas)
  featureSet.terrains.forEach((poly) => {
    const result = createTerrainPolygonMesh(poly, centerLat, centerLng, palette);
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

    // Add 3D Floating District Label for major zones
    if (poly.points.length >= 3 && poly.name) {
      const p0 = projectGpsTo3D(poly.points[0].lat, poly.points[0].lng, centerLat, centerLng);
      const sub = poly.category === 'park' ? '🌲 ZONA VERDE' : poly.category === 'water' ? '💧 ÁREA AQUÁTICA' : '🏛️ DISTRITO';
      const labelSprite = create3DLandmarkBillboard(poly.name, sub, p0.x, p0.z);
      rootGroup.add(labelSprite);
      decorations.push(labelSprite);
    }
  });

  // 3. Reconstruct 3D Extruded Roads & Footpaths
  featureSet.roads.forEach((road) => {
    const roadGroup = createRoadRibbonMesh(road, centerLat, centerLng, palette);
    rootGroup.add(roadGroup);
    roadGroup.children.forEach((child) => {
      if (child instanceof THREE.Mesh) {
        roadMeshes.push(child);
      }
    });

    // Add street label on major avenues
    if (road.name && (road.category === 'primary' || road.category === 'motorway') && road.points.length >= 2) {
      const midIdx = Math.floor(road.points.length / 2);
      const midPt = projectGpsTo3D(road.points[midIdx].lat, road.points[midIdx].lng, centerLat, centerLng);
      const roadLabel = create3DLandmarkBillboard(road.name, '🛣️ VIA PRINCIPAL', midPt.x, midPt.z);
      rootGroup.add(roadLabel);
      decorations.push(roadLabel);
    }
  });

  // 4. Cartographic 3D Horizon Boundary Ring & Outer Coordinate Grid
  const ringGeo = new THREE.RingGeometry(planeSize * 0.47, planeSize * 0.5, 64);
  const ringMat = new THREE.MeshBasicMaterial({
    color: palette.accentColor,
    transparent: true,
    opacity: 0.35,
    side: THREE.DoubleSide,
  });
  const ringMesh = new THREE.Mesh(ringGeo, ringMat);
  ringMesh.rotation.x = -Math.PI / 2;
  ringMesh.position.y = 0.08;
  rootGroup.add(ringMesh);

  // 5. Water Animation & Disposals
  const animate = (time: number) => {
    // Water shimmer and subtle wave oscillation
    waterMeshes.forEach((mesh, idx) => {
      mesh.position.y = -0.15 + Math.sin(time * 2.2 + idx * 1.5) * 0.04;
      if (mesh.material instanceof THREE.MeshStandardMaterial) {
        mesh.material.emissiveIntensity = 0.3 + Math.sin(time * 1.8 + idx) * 0.15;
      }
    });

    // Gentle sway of park decorations
    decorations.forEach((dec, idx) => {
      if (dec instanceof THREE.Group) {
        dec.rotation.y = Math.sin(time * 1.2 + idx) * 0.05;
      }
    });
  };

  const dispose = () => {
    cartoTexture.dispose();
    rootGroup.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        if (Array.isArray(obj.material)) {
          obj.material.forEach((m) => m.dispose());
        } else {
          obj.material.dispose();
        }
      } else if (obj instanceof THREE.Sprite) {
        if (obj.material.map) obj.material.map.dispose();
        obj.material.dispose();
      }
    });
    rootGroup.clear();
  };

  return {
    group: rootGroup,
    waterMeshes,
    roadMeshes,
    terrainMeshes,
    decorations,
    featureSet,
    dispose,
    animate,
  };
}
