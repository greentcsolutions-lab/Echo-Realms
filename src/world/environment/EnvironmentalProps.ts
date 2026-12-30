import * as THREE from 'three';
import { createStylizedBarkTexture } from './StylizedAssets';

/**
 * Phase 2.3 — stylized environmental props.
 * Low-poly, deliberately readable silhouettes; 1 world unit = 1 meter.
 * Props are decorative only in this phase. Collision is handled later.
 */
export type PropMaterials = {
  wood: THREE.MeshStandardMaterial;
  woodLight: THREE.MeshStandardMaterial;
  bark: THREE.MeshStandardMaterial;
  leaf: THREE.MeshStandardMaterial;
  leafLight: THREE.MeshStandardMaterial;
  rock: THREE.MeshStandardMaterial;
  rockLight: THREE.MeshStandardMaterial;
  metal: THREE.MeshStandardMaterial;
  ember: THREE.MeshStandardMaterial;
  ground: THREE.MeshStandardMaterial;
};

export function createPropMaterials(): PropMaterials {
  // Reuse the exact painted bark texture used by the oak trunk and tree stump.
  // Different restrained tints preserve variation without introducing a second
  // wood texture language.
  const barkTexture=createStylizedBarkTexture();
  const make = (color: string, roughness = 0.94) =>
    new THREE.MeshStandardMaterial({
      color, map: barkTexture, roughness, metalness: 0
    });
  const plain = (color: string, roughness = 0.92) =>
    new THREE.MeshStandardMaterial({ color, roughness, metalness: 0 });
  return {
    wood: make('#805638',0.96),
    woodLight: make('#a4774e',0.96),
    bark: make('#805638',0.98),
    leaf: plain('#426b4b'),
    leafLight: plain('#8cae61'),
    rock: plain('#56666a'),
    rockLight: plain('#879b99'),
    metal: plain('#34474b', 0.65),
    ember: new THREE.MeshStandardMaterial({ color: '#ff9b42', emissive: '#e65b16', emissiveIntensity: 1.7, roughness: 0.55 }),
    ground: plain('#34483d'),
  };
}

function addMesh(group: THREE.Group, geometry: THREE.BufferGeometry, material: THREE.Material, position: [number,number,number], rotation?: [number,number,number]) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(...position);
  if (rotation) mesh.rotation.set(...rotation);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
}


function box(group: THREE.Group, material: THREE.Material, position: [number,number,number], size: [number,number,number], rotation?: [number,number,number]) {
  return addMesh(group, new THREE.BoxGeometry(...size), material, position, rotation);
}

/** Angular boulder with a broad, stable ground contact and a distinct top plane. */
export function createBoulder(variant: 'small'|'large' = 'large', mats=createPropMaterials()) {
  const g = new THREE.Group();
  g.name = `prop-boulder-${variant}`;
  const scale = variant === 'large' ? 1 : 0.62;
  const stone = addMesh(g, new THREE.DodecahedronGeometry(1, 0), mats.rock, [0,0.62*scale,0]);
  stone.scale.set(0.9*scale,0.65*scale,0.78*scale);
  stone.rotation.set(0.16,0.38,0.08);
  const cap = addMesh(g, new THREE.DodecahedronGeometry(1, 0), mats.rockLight, [0.08*scale,0.92*scale,-0.08*scale]);
  cap.scale.set(0.48*scale,0.22*scale,0.46*scale);
  cap.rotation.set(0.1,0.6,0.04);
  return g;
}

/** Stylized dead tree: dark trunk and unmistakable branching silhouette. */
export function createDeadTree(mats=createPropMaterials()) {
  const g = new THREE.Group();
  g.name = 'prop-dead-tree';
  addMesh(g,new THREE.CylinderGeometry(0.22,0.38,3.2,6),mats.bark,[0,1.6,0],[0,0,-0.08]);
  addMesh(g,new THREE.CylinderGeometry(0.11,0.2,1.65,5),mats.wood,[0.48,2.35,0],[0,0,-0.72]);
  addMesh(g,new THREE.CylinderGeometry(0.1,0.18,1.35,5),mats.bark,[-0.42,2.55,0.02],[0,0,0.68]);
  addMesh(g,new THREE.CylinderGeometry(0.08,0.14,1.1,5),mats.wood,[0.12,3.25,0.04],[0,0,-0.22]);
  addMesh(g,new THREE.CylinderGeometry(0.07,0.12,0.95,5),mats.bark,[-0.85,3.05,0.02],[0,0,0.9]);
  return g;
}

/** Compact shrub with a chunky, readable three-lobed canopy. */
export function createShrub(mats=createPropMaterials()) {
  const g = new THREE.Group();
  g.name = 'prop-shrub';
  const a=addMesh(g,new THREE.IcosahedronGeometry(0.62,0),mats.leaf,[0,0.55,0]); a.scale.set(1.2,0.8,0.95);
  addMesh(g,new THREE.IcosahedronGeometry(0.42,0),mats.leafLight,[-0.38,0.72,0.08]);
  addMesh(g,new THREE.IcosahedronGeometry(0.38,0),mats.leaf,[0.4,0.7,-0.08]);
  return g;
}

/** Reinforced wooden supply crate, 1 m footprint. */
export function createCrate(mats=createPropMaterials()) {
  const g = new THREE.Group();
  g.name = 'prop-crate';
  box(g,mats.wood,[0,0.5,0],[1,1,1]);
  for (const x of [-0.38,0.38]) {
    box(g,mats.woodLight,[x,0.5,0.515],[0.12,0.94,0.045]);
    box(g,mats.woodLight,[x,0.5,-0.515],[0.12,0.94,0.045]);
  }
  for (const z of [-0.38,0.38]) {
    box(g,mats.woodLight,[0,0.5,z],[0.94,0.12,0.045]);
  }
  box(g,mats.metal,[0,0.5,0.55],[0.12,0.12,0.035]);
  return g;
}

/** Faceted barrel with dark hoops and a lighter wooden top. */
export function createBarrel(mats=createPropMaterials()) {
  const g = new THREE.Group();
  g.name = 'prop-barrel';
  addMesh(g,new THREE.CylinderGeometry(0.48,0.48,1.15,10,1),mats.wood,[0,0.575,0]);
  for (const y of [0.28,0.86]) {
    addMesh(g,new THREE.CylinderGeometry(0.505,0.505,0.09,10),mats.metal,[0,y,0]);
  }
  addMesh(g,new THREE.CylinderGeometry(0.4,0.4,0.035,10),mats.woodLight,[0,1.17,0]);
  return g;
}

/** Stone brazier with a warm, emissive flame focal point. */
export function createBrazier(mats=createPropMaterials()) {
  const g = new THREE.Group();
  g.name = 'prop-brazier';
  addMesh(g,new THREE.CylinderGeometry(0.34,0.48,0.72,8),mats.rock,[0,0.36,0]);
  addMesh(g,new THREE.CylinderGeometry(0.52,0.42,0.16,8),mats.rockLight,[0,0.78,0]);
  addMesh(g,new THREE.ConeGeometry(0.25,0.78,6),mats.ember,[0,1.22,0]);
  const glow = new THREE.PointLight('#ff8b38', 5, 7, 2);
  glow.position.set(0,1.5,0);
  g.add(glow);
  return g;
}

/** Fallen log: useful as a large environmental silhouette or later obstacle. */
export function createFallenLog(mats=createPropMaterials()) {
  const g = new THREE.Group();
  g.name = 'prop-fallen-log';
  addMesh(g,new THREE.CylinderGeometry(0.34,0.42,3.2,7),mats.bark,[0,0.38,0],[0,0,Math.PI/2]);
  addMesh(g,new THREE.CylinderGeometry(0.28,0.28,0.06,7),mats.woodLight,[1.62,0.38,0],[0,0,Math.PI/2]);
  return g;
}

/** Preview lineup only. Later world assembly places props contextually. */
export function createEnvironmentalPropPreview() {
  const root = new THREE.Group();
  root.name = 'phase-2.3-environmental-props-preview';
  const mats = createPropMaterials();
  const entries: Array<[THREE.Group,number,number,number,number]> = [
    [createDeadTree(mats),-7,0,-4,0.12],
    [createBoulder('large',mats),-4,0,-4,0.3],
    [createBoulder('small',mats),-2,0,-4,-0.2],
    [createShrub(mats),0,0,-4,0.4],
    [createCrate(mats),2.2,0,-4,0.12],
    [createBarrel(mats),4.2,0,-4,0],
    [createBrazier(mats),6.3,0,-4,0],
    [createFallenLog(mats),-3,0,-7,0.45],
  ];
  for (const [prop,x,y,z,rotation] of entries) {
    prop.position.set(x,y,z);
    prop.rotation.y=rotation;
    root.add(prop);
  }
  return root;
}
