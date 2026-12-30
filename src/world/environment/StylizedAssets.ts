import * as THREE from 'three';

export type StylizedAssetKey = 'treeOak' | 'treePine' | 'rockLarge' | 'rockSmall' | 'bush' | 'stump' | 'cliffRock';

const materialCache = new Map<string, THREE.MeshStandardMaterial>();

function seeded(seed: number) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

function paintedTexture(kind: 'bark' | 'stone' | 'moss') {
  const canvas = document.createElement('canvas');
  canvas.width = 256; canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const random = seeded(kind === 'bark' ? 811 : kind === 'stone' ? 1927 : 3031);
  const base = kind === 'bark' ? '#79523a' : kind === 'stone' ? '#858b7e' : '#54744b';
  ctx.fillStyle = base; ctx.fillRect(0, 0, 256, 256);
  // Fine painterly grain, kept low contrast so lighting and silhouettes remain dominant.
  for (let i = 0; i < 1700; i++) {
    const x = random() * 256, y = random() * 256;
    const alpha = 0.035 + random() * 0.09;
    ctx.fillStyle = random() > 0.5 ? `rgba(238,220,174,${alpha})` : `rgba(24,34,29,${alpha})`;
    if (kind === 'bark') ctx.fillRect(x, y, 1.5 + random() * 3, 8 + random() * 28);
    else ctx.fillRect(x, y, 2 + random() * 8, 2 + random() * 6);
  }
  if (kind === 'stone') {
    ctx.strokeStyle = 'rgba(38,47,43,0.18)'; ctx.lineWidth = 2;
    for (let y = 32; y < 256; y += 64) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(256, y + (random() - 0.5) * 5); ctx.stroke();
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = 4;
  return texture;
}

function mat(name: string, color: string, texture?: 'bark' | 'stone' | 'moss') {
  const key = name;
  let material = materialCache.get(key);
  if (!material) {
    material = new THREE.MeshStandardMaterial({
      color, map: texture ? paintedTexture(texture) : null,
      roughness: 0.94, metalness: 0, flatShading: false
    });
    materialCache.set(key, material);
  }
  return material;
}

function mesh(group: THREE.Group, geometry: THREE.BufferGeometry, material: THREE.Material, x=0, y=0, z=0) {
  const object = new THREE.Mesh(geometry, material);
  object.position.set(x, y, z);
  object.castShadow = true; object.receiveShadow = true;
  object.userData.sharedAssetMaterial = true;
  group.add(object);
  return object;
}

function trunkBetween(group: THREE.Group, a: THREE.Vector3, b: THREE.Vector3, r0: number, r1: number, material: THREE.Material, sides=8) {
  const delta = new THREE.Vector3().subVectors(b, a);
  const cylinder = new THREE.Mesh(new THREE.CylinderGeometry(r1, r0, delta.length(), sides, 1), material);
  cylinder.position.copy(a).add(b).multiplyScalar(0.5);
  cylinder.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), delta.normalize());
  cylinder.castShadow = true; cylinder.receiveShadow = true; cylinder.userData.sharedAssetMaterial = true; group.add(cylinder);
  return cylinder;
}

function createOak() {
  const g = new THREE.Group(); g.name = 'echo-stylized-oak';
  const bark = mat('bark-main', '#98704c', 'bark');
  const barkLight = mat('bark-light', '#bd8b5b', 'bark');
  const leafDark = mat('oak-leaf-dark', '#315c43');
  const leafMid = mat('oak-leaf-mid', '#4f8050');
  const leafLight = mat('oak-leaf-light', '#8eae62');
  const base = new THREE.Vector3(0, 0.15, 0);
  const crown = new THREE.Vector3(0.12, 4.15, 0.02);
  trunkBetween(g, base, crown, 0.48, 0.23, bark, 10);
  trunkBetween(g, new THREE.Vector3(0,2.15,0), new THREE.Vector3(-1.25,3.5,0.08), 0.24,0.12,barkLight,8);
  trunkBetween(g, new THREE.Vector3(0.02,2.55,0), new THREE.Vector3(1.35,3.65,-0.12), 0.2,0.1,bark,8);
  trunkBetween(g, new THREE.Vector3(0.02,3.05,0), new THREE.Vector3(0.3,4.45,0.1), 0.16,0.08,barkLight,7);
  const clusters: Array<[number,number,number,number,THREE.Material]> = [
    [0,4.45,0,1.35,leafDark],[-1.1,4.0,0.1,1.05,leafMid],[1.05,4.05,-0.12,1.12,leafMid],
    [-0.45,4.8,0.25,1.0,leafLight],[0.62,4.85,-0.18,1.0,leafMid],[0,5.25,0,0.9,leafLight],
    [-1.55,4.5,-0.05,0.68,leafDark],[1.55,4.45,0.12,0.72,leafDark],[0.1,3.75,0.65,0.75,leafMid]
  ];
  for (const [x,y,z,s,m] of clusters) {
    const canopy = mesh(g, new THREE.IcosahedronGeometry(1,2), m, x,y,z);
    canopy.scale.set(s*1.12,s*0.78,s);
  }
  // Small lighter leaf clusters break up the canopy without relying on a large texture.
  for (let i=0;i<14;i++) {
    const angle=i*2.399, radius=0.45+(i%3)*0.36;
    const leaf=mesh(g,new THREE.IcosahedronGeometry(0.28,1),i%3===0?leafLight:leafMid,
      Math.cos(angle)*radius,4.45+(i%4)*0.34,Math.sin(angle)*radius);
    leaf.scale.set(1.25,0.72,0.9);
  }
  return g;
}

function createPine() {
  const g = new THREE.Group(); g.name = 'echo-stylized-pine';
  const bark = mat('pine-bark', '#8b6041', 'bark');
  trunkBetween(g,new THREE.Vector3(0,0.1,0),new THREE.Vector3(0,5.8,0),0.3,0.09,bark,9);
  const layers = [
    {y:2.0,r:1.55,h:2.35,c:'#315b49'},
    {y:3.0,r:1.3,h:2.15,c:'#3d7251'},
    {y:4.0,r:1.02,h:1.9,c:'#518455'},
    {y:4.95,r:0.72,h:1.65,c:'#7b9d5d'}
  ];
  for (const layer of layers) {
    const crown=mesh(g,new THREE.ConeGeometry(layer.r,layer.h,9,3),mat('pine-'+layer.c,layer.c),0,layer.y,0);
    crown.geometry.computeVertexNormals();
    crown.rotation.y=0.18;
  }
  return g;
}

function createRock(scale: number, name: string) {
  const g = new THREE.Group(); g.name = name;
  const stone = mat('stone-main', '#858b7e', 'stone');
  const shadow = mat('stone-shadow', '#596b68', 'stone');
  const moss = mat('stone-moss', '#718b55', 'moss');
  const core=mesh(g,new THREE.IcosahedronGeometry(1,2),stone,0,0.78*scale,0);
  core.scale.set(1.35*scale,0.82*scale,1.08*scale);
  core.rotation.set(0.12,0.38,0.08);
  const shoulder=mesh(g,new THREE.IcosahedronGeometry(0.72,1),shadow,-0.56*scale,0.52*scale,0.1*scale);
  shoulder.scale.set(0.95*scale,0.72*scale,0.82*scale);
  const cap=mesh(g,new THREE.IcosahedronGeometry(0.62,1),moss,0.1*scale,1.18*scale,-0.18*scale);
  cap.scale.set(1.15*scale,0.32*scale,0.9*scale);
  return g;
}

function createBush() {
  const g=new THREE.Group(); g.name='echo-layered-shrub';
  const dark=mat('bush-dark','#315c43'),mid=mat('bush-mid','#4f8050'),light=mat('bush-light','#91ad5f');
  const lobes: Array<[number,number,number,number,THREE.Material]>=[
    [0,0.7,0,0.8,dark],[-0.55,0.65,0.1,0.62,mid],[0.55,0.7,-0.1,0.65,mid],
    [0,1.15,0.12,0.62,light],[-0.25,0.95,-0.48,0.48,mid],[0.35,0.9,0.45,0.5,dark]
  ];
  for(const [x,y,z,s,m] of lobes){const leaf=mesh(g,new THREE.IcosahedronGeometry(1,2),m,x,y,z);leaf.scale.set(s*1.2,s*0.8,s);}
  return g;
}

function createStump() {
  const g=new THREE.Group(); g.name='echo-cut-stump';
  const bark=mat('stump-bark','#765039','bark'),top=mat('stump-top','#c49a65');
  mesh(g,new THREE.CylinderGeometry(0.48,0.62,1.35,10,2),bark,0,0.67,0);
  mesh(g,new THREE.CylinderGeometry(0.43,0.43,0.055,10),top,0,1.36,0);
  return g;
}

export function createStylizedAsset(key: StylizedAssetKey): THREE.Group {
  switch(key) {
    case 'treeOak': return createOak();
    case 'treePine': return createPine();
    case 'rockLarge': return createRock(1.25,'echo-mossy-boulder-large');
    case 'rockSmall': return createRock(0.72,'echo-mossy-boulder-small');
    case 'bush': return createBush();
    case 'stump': return createStump();
    case 'cliffRock': return createRock(1.55,'echo-cliff-rock');
  }
}

/** A masonry wall run built from reusable, irregular blocks and a broken cap course. */
export function createStoneWallRun(length: number, height: number, depth: number, seed: number) {
  const g=new THREE.Group(); g.name='echo-modular-masonry-wall';
  const random=seeded(seed);
  const stoneColors=['#8e9284','#a5a18e','#777f78','#b1aa96'];
  const stoneMats=stoneColors.map((color,i)=>mat('wall-stone-'+i,color,'stone'));
  const capMat=mat('wall-cap','#b4ad98','stone');
  const courses=Math.max(2,Math.ceil(height/0.78));
  const blockDepth=depth*0.94;
  for(let row=0;row<courses;row++) {
    const y=(row+0.5)*(height/courses);
    let x=-length/2+(row%2?-(length/courses)*0.5:0);
    while(x<length/2) {
      const width=Math.min(1.55+random()*0.75,length/2-x+0.5);
      const blockHeight=height/courses*(0.78+random()*0.18);
      const block=new THREE.Mesh(new THREE.BoxGeometry(width,blockHeight,blockDepth),stoneMats[Math.floor(random()*stoneMats.length)]);
      block.position.set(x+width/2,y+(random()-0.5)*0.05,(random()-0.5)*0.06);
      block.rotation.y=(random()-0.5)*0.025;
      block.castShadow=true; block.receiveShadow=true; block.userData.sharedAssetMaterial=true; g.add(block);
      x+=width+0.055;
    }
  }
  // Individual capstones add a readable top silhouette and hide the block seams.
  const capCount=Math.max(2,Math.ceil(length/1.8));
  const capWidth=length/capCount;
  for(let i=0;i<capCount;i++) {
    const cap=new THREE.Mesh(new THREE.BoxGeometry(capWidth+0.04,0.22,depth+0.16),capMat);
    cap.position.set(-length/2+(i+0.5)*capWidth,height+0.02,(random()-0.5)*0.04);
    cap.rotation.z=(random()-0.5)*0.035;
    cap.castShadow=true; cap.receiveShadow=true; cap.userData.sharedAssetMaterial=true; g.add(cap);
  }
  return g;
}
