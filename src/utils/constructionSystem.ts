import { ConstructionBlock, ConstructionPieceType } from '../types/game';
import { MapFeatureSet } from '../types/map3d';

export const CONSTRUCTION_BLOCK_SIZE_METERS = 2.8;
export const CONSTRUCTION_MAX_LEVEL = 48;
export const CONSTRUCTION_MAX_HEIGHT_BLOCKS = 32;
export const CONSTRUCTION_MIN_FOUNDATION_LEVEL = -16;
export const CONSTRUCTION_MAX_HORIZONTAL_SUPPORT = 4;
export const FOUNDATION_TERRAIN_TOLERANCE_METERS = 1.4;
export const CONSTRUCTION_REINFORCEMENT_INTERVAL = 8;

export interface SnappedConstructionPosition {
  lat: number;
  lng: number;
  gridX: number;
  gridZ: number;
  level: number;
}

export interface FoundationLevelResolution {
  valid: boolean;
  level: number;
  residualMeters: number;
  reason?: string;
}

export function resolveFoundationTerrainLevel(
  groundHeightMeters: number,
  structureDatumMeters: number,
  adjacentLevels: number[]
): FoundationLevelResolution {
  const rawLevel = Math.round(
    (groundHeightMeters - structureDatumMeters) / CONSTRUCTION_BLOCK_SIZE_METERS
  );
  const residualMeters = Math.abs(
    structureDatumMeters + rawLevel * CONSTRUCTION_BLOCK_SIZE_METERS - groundHeightMeters
  );
  if (rawLevel < CONSTRUCTION_MIN_FOUNDATION_LEVEL || rawLevel > CONSTRUCTION_MAX_LEVEL) {
    return { valid: false, level: rawLevel, residualMeters, reason: 'O desnível excede os limites estruturais da fundação.' };
  }
  if (adjacentLevels.length > 0 && Math.min(...adjacentLevels.map((level) => Math.abs(level - rawLevel))) > 1) {
    return { valid: false, level: rawLevel, residualMeters, reason: 'Inclinação abrupta: avance com degraus de uma fundação por vez.' };
  }
  if (residualMeters > FOUNDATION_TERRAIN_TOLERANCE_METERS) {
    return { valid: false, level: rawLevel, residualMeters, reason: 'A fundação ficaria enterrada ou suspensa além da tolerância.' };
  }
  return { valid: true, level: rawLevel, residualMeters };
}

function metersPerLng(lat: number): number {
  return 111320 * Math.max(0.2, Math.cos((lat * Math.PI) / 180));
}

export function offsetMeters(
  originLat: number,
  originLng: number,
  lat: number,
  lng: number
): { x: number; z: number } {
  return {
    x: (lng - originLng) * metersPerLng(originLat),
    z: (lat - originLat) * 111000,
  };
}

export function snapConstructionPosition(
  lat: number,
  lng: number,
  level: number,
  blocks: ConstructionBlock[]
): SnappedConstructionPosition {
  const safeLevel = Math.max(
    CONSTRUCTION_MIN_FOUNDATION_LEVEL,
    Math.min(CONSTRUCTION_MAX_LEVEL, Math.round(level))
  );
  if (blocks.length === 0) {
    return { lat, lng, gridX: 0, gridZ: 0, level: safeLevel };
  }

  const origin = blocks[0];
  const offset = offsetMeters(origin.lat, origin.lng, lat, lng);
  const gridX = Math.round(offset.x / CONSTRUCTION_BLOCK_SIZE_METERS);
  const gridZ = Math.round(offset.z / CONSTRUCTION_BLOCK_SIZE_METERS);

  return {
    lat: origin.lat + (gridZ * CONSTRUCTION_BLOCK_SIZE_METERS) / 111000,
    lng: origin.lng + (gridX * CONSTRUCTION_BLOCK_SIZE_METERS) / metersPerLng(origin.lat),
    gridX,
    gridZ,
    level: safeLevel,
  };
}

function pointToSegmentDistanceMeters(
  lat: number,
  lng: number,
  a: { lat: number; lng: number },
  b: { lat: number; lng: number }
): number {
  const scaleLng = metersPerLng(lat);
  const ax = (a.lng - lng) * scaleLng;
  const az = (a.lat - lat) * 111000;
  const bx = (b.lng - lng) * scaleLng;
  const bz = (b.lat - lat) * 111000;
  const vx = bx - ax;
  const vz = bz - az;
  const lengthSq = vx * vx + vz * vz;
  if (lengthSq === 0) return Math.hypot(ax, az);
  const t = Math.max(0, Math.min(1, -(ax * vx + az * vz) / lengthSq));
  return Math.hypot(ax + vx * t, az + vz * t);
}

export function isConstructionOnRoad(
  position: Pick<SnappedConstructionPosition, 'lat' | 'lng'>,
  features: MapFeatureSet | null
): boolean {
  if (!features) return false;
  const blockRadius = Math.SQRT2 * (CONSTRUCTION_BLOCK_SIZE_METERS / 2);
  return features.roads.some((road) => {
    const forbiddenDistance = road.width / 2 + blockRadius + 0.35;
    for (let index = 0; index < road.points.length - 1; index += 1) {
      if (
        pointToSegmentDistanceMeters(
          position.lat,
          position.lng,
          road.points[index],
          road.points[index + 1]
        ) <= forbiddenDistance
      ) {
        return true;
      }
    }
    return false;
  });
}

function hasVerticalGroundConnection(block: ConstructionBlock, blocks: ConstructionBlock[]): boolean {
  if (block.pieceType === 'foundation') return true;
  if (block.level === 0) return block.pieceType === 'pillar' || !block.pieceType;
  let level = block.level - 1;
  while (level >= CONSTRUCTION_MIN_FOUNDATION_LEVEL) {
    const below = blocks.find((candidate) =>
      candidate.gridX === block.gridX && candidate.gridZ === block.gridZ && candidate.level === level
    );
    if (!below) return false;
    if (below.pieceType === 'foundation') return true;
    if (level === 0 && (below.pieceType === 'pillar' || !below.pieceType)) return true;
    level -= 1;
  }
  return false;
}

export function hasConstructionSupport(
  position: Pick<SnappedConstructionPosition, 'gridX' | 'gridZ' | 'level'>,
  pieceType: ConstructionPieceType,
  blocks: ConstructionBlock[]
): boolean {
  if (pieceType === 'foundation') return true;
  if (pieceType === 'pillar' && position.level === 0) return true;

  const directlyBelow = blocks.find((block) =>
    block.gridX === position.gridX && block.gridZ === position.gridZ && block.level === position.level - 1
  );
  if (directlyBelow) return true;
  if (position.level <= 0) return false;

  const visited = new Set<string>([`${position.gridX}:${position.gridZ}`]);
  const queue: Array<{ x: number; z: number; distance: number }> = [
    { x: position.gridX, z: position.gridZ, distance: 0 },
  ];
  for (let cursor = 0; cursor < queue.length; cursor += 1) {
    const current = queue[cursor];
    if (current.distance >= CONSTRUCTION_MAX_HORIZONTAL_SUPPORT) continue;
    for (const [x, z] of [
      [current.x + 1, current.z],
      [current.x - 1, current.z],
      [current.x, current.z + 1],
      [current.x, current.z - 1],
    ] as Array<[number, number]>) {
      const key = `${x}:${z}`;
      if (visited.has(key)) continue;
      visited.add(key);
      const neighbour = blocks.find((block) =>
        block.gridX === x && block.gridZ === z && block.level === position.level
      );
      if (!neighbour) continue;
      if (hasVerticalGroundConnection(neighbour, blocks)) return true;
      queue.push({ x, z, distance: current.distance + 1 });
    }
  }
  return false;
}

export function hasRequiredHeightReinforcement(
  position: Pick<SnappedConstructionPosition, 'gridX' | 'gridZ' | 'level'>,
  blocks: ConstructionBlock[]
): boolean {
  const foundationsBelow = blocks
    .filter((block) =>
      block.pieceType === 'foundation' &&
      Math.abs(block.gridX - position.gridX) + Math.abs(block.gridZ - position.gridZ) <=
        CONSTRUCTION_MAX_HORIZONTAL_SUPPORT &&
      block.level < position.level
    )
    .sort((a, b) => b.level - a.level);
  const baseLevel = foundationsBelow[0]?.level ?? 0;
  const relativeHeight = position.level - baseLevel;
  if (relativeHeight <= CONSTRUCTION_REINFORCEMENT_INTERVAL) return true;

  for (
    let checkpoint = baseLevel + CONSTRUCTION_REINFORCEMENT_INTERVAL;
    checkpoint < position.level;
    checkpoint += CONSTRUCTION_REINFORCEMENT_INTERVAL
  ) {
    const columnPiece = blocks.some((block) =>
      block.gridX === position.gridX && block.gridZ === position.gridZ && block.level === checkpoint
    );
    const lateralBrace = blocks.some((block) =>
      block.level === checkpoint &&
      Math.abs(block.gridX - position.gridX) + Math.abs(block.gridZ - position.gridZ) === 1 &&
      (block.pieceType === 'beam' || block.pieceType === 'block' || !block.pieceType)
    );
    if (!columnPiece || !lateralBrace) return false;
  }
  return true;
}

export function pruneUnsupportedConstruction(blocks: ConstructionBlock[]): ConstructionBlock[] {
  let stable = [...blocks];
  let changed = true;
  while (changed) {
    changed = false;
    const next = stable.filter((block) => {
      if (!block.pieceType && block.level === 0) return true;
      const supported = hasConstructionSupport(
        block,
        block.pieceType || 'block',
        stable.filter((candidate) => candidate.id !== block.id)
      );
      const reinforced = !block.pieceType || block.pieceType === 'foundation' ||
        hasRequiredHeightReinforcement(block, stable.filter((candidate) => candidate.id !== block.id));
      if (!supported || !reinforced) changed = true;
      return supported && reinforced;
    });
    stable = next;
  }
  return stable;
}

export function isPositionBlockedByConstruction(
  lat: number,
  lng: number,
  blocks: ConstructionBlock[],
  entityRadiusMeters = 0.55
): boolean {
  return blocks.some((block) => {
    const type = block.pieceType;
    const blocksWalkingHeight = !type
      ? block.level === 0
      : type === 'foundation'
      ? false
      : block.level <= 1;
    if (!blocksWalkingHeight) return false;
    const delta = offsetMeters(block.lat, block.lng, lat, lng);
    const halfX = type === 'pillar'
      ? CONSTRUCTION_BLOCK_SIZE_METERS * 0.15
      : type === 'beam' && block.rotation === 90
      ? CONSTRUCTION_BLOCK_SIZE_METERS * 0.14
      : CONSTRUCTION_BLOCK_SIZE_METERS / 2;
    const halfZ = type === 'pillar'
      ? CONSTRUCTION_BLOCK_SIZE_METERS * 0.15
      : type === 'beam' && block.rotation !== 90
      ? CONSTRUCTION_BLOCK_SIZE_METERS * 0.14
      : CONSTRUCTION_BLOCK_SIZE_METERS / 2;
    return Math.abs(delta.x) < halfX + entityRadiusMeters && Math.abs(delta.z) < halfZ + entityRadiusMeters;
  });
}

export function isPathBlockedByConstruction(
  fromLat: number,
  fromLng: number,
  toLat: number,
  toLng: number,
  blocks: ConstructionBlock[],
  paddingMeters = 0.15
): boolean {
  return blocks.some((block) => {
    const type = block.pieceType;
    const blocksSight = !type ? block.level === 0 : type !== 'foundation' && block.level <= 1;
    if (!blocksSight) return false;
    const start = offsetMeters(block.lat, block.lng, fromLat, fromLng);
    const end = offsetMeters(block.lat, block.lng, toLat, toLng);
    const halfX = (type === 'pillar'
      ? CONSTRUCTION_BLOCK_SIZE_METERS * 0.15
      : type === 'beam' && block.rotation === 90
      ? CONSTRUCTION_BLOCK_SIZE_METERS * 0.14
      : CONSTRUCTION_BLOCK_SIZE_METERS / 2) + paddingMeters;
    const halfZ = (type === 'pillar'
      ? CONSTRUCTION_BLOCK_SIZE_METERS * 0.15
      : type === 'beam' && block.rotation !== 90
      ? CONSTRUCTION_BLOCK_SIZE_METERS * 0.14
      : CONSTRUCTION_BLOCK_SIZE_METERS / 2) + paddingMeters;
    let near = 0;
    let far = 1;
    for (const [origin, delta, halfSize] of [
      [start.x, end.x - start.x, halfX],
      [start.z, end.z - start.z, halfZ],
    ] as Array<[number, number, number]>) {
      if (Math.abs(delta) < 1e-8) {
        if (origin < -halfSize || origin > halfSize) return false;
        continue;
      }
      const t1 = (-halfSize - origin) / delta;
      const t2 = (halfSize - origin) / delta;
      near = Math.max(near, Math.min(t1, t2));
      far = Math.min(far, Math.max(t1, t2));
      if (near > far) return false;
    }
    return far >= 0 && near <= 1;
  });
}

export function isInsideClosedConstruction(
  lat: number,
  lng: number,
  blocks: ConstructionBlock[]
): boolean {
  const walls = blocks.filter((block) =>
    (!block.pieceType && block.level === 0) || (block.pieceType === 'block' && block.level === 1)
  );
  if (walls.length < 8) return false;
  const origin = blocks[0];
  const point = offsetMeters(origin.lat, origin.lng, lat, lng);
  const pointX = Math.round(point.x / CONSTRUCTION_BLOCK_SIZE_METERS);
  const pointZ = Math.round(point.z / CONSTRUCTION_BLOCK_SIZE_METERS);
  const occupied = new Set(walls.map((block) => `${block.gridX}:${block.gridZ}`));
  if (occupied.has(`${pointX}:${pointZ}`)) return false;

  const xs = walls.map((block) => block.gridX);
  const zs = walls.map((block) => block.gridZ);
  const minX = Math.min(...xs) - 1;
  const maxX = Math.max(...xs) + 1;
  const minZ = Math.min(...zs) - 1;
  const maxZ = Math.max(...zs) + 1;
  if (maxX - minX > 160 || maxZ - minZ > 160) return false;
  if (pointX <= minX || pointX >= maxX || pointZ <= minZ || pointZ >= maxZ) return false;

  const exterior = new Set<string>();
  const queue: Array<[number, number]> = [[minX, minZ]];
  exterior.add(`${minX}:${minZ}`);
  for (let cursor = 0; cursor < queue.length; cursor += 1) {
    const [x, z] = queue[cursor];
    for (const [nx, nz] of [[x + 1, z], [x - 1, z], [x, z + 1], [x, z - 1]] as Array<[number, number]>) {
      const key = `${nx}:${nz}`;
      if (nx < minX || nx > maxX || nz < minZ || nz > maxZ || occupied.has(key) || exterior.has(key)) continue;
      exterior.add(key);
      queue.push([nx, nz]);
    }
  }

  return !exterior.has(`${pointX}:${pointZ}`);
}
