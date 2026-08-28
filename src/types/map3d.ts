import * as THREE from 'three';

export type RoadCategory =
  | 'motorway'
  | 'primary'
  | 'secondary'
  | 'tertiary'
  | 'residential'
  | 'footway'
  | 'path'
  | 'cycleway'
  | 'service';

export type TerrainCategory =
  | 'water'
  | 'river'
  | 'lake'
  | 'park'
  | 'forest'
  | 'grass'
  | 'sand'
  | 'beach'
  | 'rock'
  | 'urban'
  | 'residential'
  | 'commercial';

export interface MapRoadSegment {
  id: string;
  name?: string;
  category: RoadCategory;
  points: { lat: number; lng: number }[];
  width: number; // in meters
  isBridge?: boolean;
  isTunnel?: boolean;
}

export interface MapTerrainPolygon {
  id: string;
  name?: string;
  category: TerrainCategory;
  points: { lat: number; lng: number }[]; // outer polygon ring
  elevation?: number;
}

export interface MapBuildingPolygon {
  id: string;
  name?: string;
  points: { lat: number; lng: number }[];
  height: number; // in meters
}

export interface MapFeatureSet {
  roads: MapRoadSegment[];
  terrains: MapTerrainPolygon[];
  buildings?: MapBuildingPolygon[];
  commercialPOIs?: { id: string; name: string; type: string; lat: number; lng: number; rating: number }[];
  centerLat: number;
  centerLng: number;
  radiusMeters: number;
  source: 'osm' | 'procedural';
  timestamp: number;
  dominantTerrain: TerrainCategory;
}

export interface Map3DMeshGroup {
  group: THREE.Group;
  waterMeshes: THREE.Mesh[];
  roadMeshes: THREE.Mesh[];
  terrainMeshes: THREE.Mesh[];
  buildingMeshes?: THREE.Mesh[];
  decorations: THREE.Object3D[];
  featureSet: MapFeatureSet;
  dispose: () => void;
  animate: (time: number) => void;
  updateGroundTexture?: (canvas: HTMLCanvasElement) => void;
}
