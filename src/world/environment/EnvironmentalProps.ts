import * as THREE from 'three';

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
  // A restrained hand-painted wood grain: a warm base with a few long,
  // low-contrast strokes. Cylinder UVs run along the length of the grain.
  const canvas=document.createElement('canvas');
  canvas.width=256; canvas.height=256;
  const ctx=canvas.getContext('2d');
  if(ctx) {
    ctx.fillStyle='#79523a'; ctx.fillRect(0,0,256,256);
    const strokes=[
      [18,0.13,2],[43,0.08,1],[71,0.11,2],[96,0.07,1],
      [129,0.12,2],[158,0.07,1],[187,0.10,2],[222,0.08,1],[244,0.06,1]
    ] as const;
    for(const [x,alpha,width] of strokes) {
      ctx.strokeStyle=`rgba(37,25,18,${alpha})`; ctx.lineWidth=width;
      ctx.beginPath(); ctx.moveTo(x,0); ctx.bezierCurveTo(x-3,70,x+4,170,x,256); ctx.stroke();
      ctx.strokeStyle=`rgba(201,151,98,${alpha*0.55})`; ctx.lineWidth=1;
      ctx.beginPath(); ctx.moveTo(x+3,0); ctx.bezierCurveTo(x+1,80,x+6,180,x+3,256); ctx.stroke();
    }
    ctx.strokeStyle='rgba(45,29,20,0.12)'; ctx.lineWidth=2;
    ctx.beginPath(); ctx.moveTo(0,126); ctx.bezierCurveTo(70,122,170,130,256,125); ctx.stroke();
  }
  const woodTexture=ctx?new THREE.CanvasTexture(canvas):null;
  if(woodTexture) {
    woodTexture.colorSpace=THREE.SRGBColorSpace;
    woodTexture.wrapS=woodTexture.wrapT=THREE.RepeatWrapping;
    woodTexture.anisotropy=4;
  }
  const make = (color: string, roughness = 0.92, map:THREE.Texture|null=null) =>
    new THREE.MeshStandardMaterial({ color, map, roughness, metalness: 0 });
  return {
    wood: make('#b18a65',0.96,woodTexture),
    woodLight: make('#bd956b',0.96,woodTexture),
    bark: make('#79523a',0.98,woodTexture),
    leaf: make('#426b4b'),
    leafLight: make('#8cae61'),
    rock: make('#56666a'),
    rockLight: make('#879b99'),
    metal: make('#34474b', 0.65),
    ember: new THREE.MeshStandardMaterial({ color: '#ff9b42', emissive: '#e65b16', emissiveIntensity: 1.7, roughness: 0.55 }),
    ground: make('#34483d'),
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

/** Large, low shrub with one continuous rounded foliage silhouette. */
export function createShrub(mats=createPropMaterials()) {
  const g=new THREE.Group();
  g.name='prop-large-shrub';
  const geometry=new THREE.IcosahedronGeometry(1,2);
  const body=addMesh(g,geometry,mats.leaf,[0,0.82,0]);
  body.scale.set(1.48,0.92,1.18);
  body.rotation.y=0.18;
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
