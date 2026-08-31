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

export interface MapElevationSample {
  lat: number;
  lng: number;
  elevationMeters: number;
}

export type GeographicZoneType = 'valley' | 'dense_forest' | 'desert' | 'highland';

export interface MapGeographicZone {
  id: string;
  type: GeographicZoneType;
  lat: number;
  lng: number;
  radiusMeters: number;
  elevationMeters?: number;
  slope?: number;
  source: 'elevation' | 'osm' | 'procedural';
}

export interface MapFeatureSet {
  roads: MapRoadSegment[];
  terrains: MapTerrainPolygon[];
  buildings?: MapBuildingPolygon[];
  commercialPOIs?: { id: string; name: string; type: string; lat: number; lng: number; rating: number }[];
  elevationSamples?: MapElevationSample[];
  geographicZones?: MapGeographicZone[];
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
