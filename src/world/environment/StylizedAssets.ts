import * as THREE from 'three';

export type StylizedAssetKey = 'treeOak' | 'treePine' | 'rockLarge' | 'rockSmall' | 'bush' | 'stump' | 'cliffRock';

const materialCache = new Map<string, THREE.MeshStandardMaterial>();
const vertexPaintedStone = new THREE.MeshStandardMaterial({vertexColors:true,roughness:0.96,flatShading:true});

function seeded(seed: number) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

// Shared procedural texture instances. These are module-owned resources and
// must not be disposed by individual realm or asset instances.
const paintedTextureCache = new Map<'bark' | 'stone' | 'moss', THREE.CanvasTexture>();

export function createStylizedBarkTexture() { return paintedTexture('bark'); }

function paintedTexture(kind: 'bark' | 'stone' | 'moss') {
  const cached = paintedTextureCache.get(kind);
  if (cached) return cached;
  const canvas = document.createElement('canvas');
  canvas.width = 256; canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const random = seeded(kind === 'bark' ? 811 : kind === 'stone' ? 1927 : 3031);
  const base = kind === 'bark' ? '#79523a' : kind === 'stone' ? '#858b7e' : '#54744b';
  ctx.fillStyle = base; ctx.fillRect(0, 0, 256, 256);
  // Keep stone variation broad: the old 1,700 tiny flecks and narrow strata
  // fell below a screen pixel at gameplay distance and shimmered during camera pans.
  const markCount = kind === 'stone' ? 110 : 1700;
  for (let i = 0; i < markCount; i++) {
    const x = random() * 256, y = random() * 256;
    const alpha = kind === 'stone' ? 0.018 + random() * 0.035 : 0.035 + random() * 0.09;
    ctx.fillStyle = random() > 0.5 ? `rgba(238,220,174,${alpha})` : `rgba(24,34,29,${alpha})`;
    if (kind === 'bark') ctx.fillRect(x, y, 1.5 + random() * 3, 8 + random() * 28);
    else if (kind === 'stone') ctx.fillRect(x, y, 6 + random() * 12, 5 + random() * 10);
    else ctx.fillRect(x, y, 2 + random() * 8, 2 + random() * 6);
  }
  if (kind === 'stone') {
    // Two broad, very faint sediment bands replace the old thin repeating lines.
    ctx.strokeStyle = 'rgba(38,47,43,0.045)'; ctx.lineWidth = 5;
    for (let y = 80; y <= 200; y += 120) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(256, y + (random() - 0.5) * 8); ctx.stroke();
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.generateMipmaps = true;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.anisotropy = 8;
  paintedTextureCache.set(kind, texture);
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

function organicGeometry(radius: number, seed: number, flatten = 1) {
  const geometry = new THREE.IcosahedronGeometry(radius, 2);
  const position = geometry.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i), y = position.getY(i), z = position.getZ(i);
    const wave = 1 + 0.075 * Math.sin(x * 7 + seed) * Math.cos(z * 6 - seed * 0.7)
      + 0.045 * Math.sin(y * 11 + x * 3 + seed * 1.3);
    position.setXYZ(i, x * wave, y * wave * flatten, z * wave);
  }
  geometry.computeVertexNormals();
  return geometry;
}

function createOak() {
  const g = new THREE.Group(); g.name = 'echo-stylized-oak';
  const bark = mat('bark-main', '#805638', 'bark');
  const barkLight = mat('bark-light', '#a4774e', 'bark');
  const leafDeep = mat('oak-leaf-deep', '#355b43');
  const leafMid = mat('oak-leaf-mid', '#47734b');
  const leafSun = mat('oak-leaf-sun', '#6f9255');

  // A tapered, slightly leaning trunk with exposed roots and a few deliberate limbs.
  trunkBetween(g,new THREE.Vector3(0,0.18,0),new THREE.Vector3(0.08,4.15,0),0.48,0.2,bark,11);
  trunkBetween(g,new THREE.Vector3(0.0,1.65,0),new THREE.Vector3(-1.18,3.35,0.12),0.25,0.12,barkLight,9);
  trunkBetween(g,new THREE.Vector3(0.03,2.15,0),new THREE.Vector3(1.28,3.48,-0.16),0.22,0.11,bark,9);
  trunkBetween(g,new THREE.Vector3(0.05,2.85,0),new THREE.Vector3(0.45,4.55,0.05),0.17,0.08,barkLight,8);
  for(let i=0;i<5;i++) {
    const a=i*Math.PI*2/5;
    trunkBetween(g,new THREE.Vector3(Math.cos(a)*0.08,0.12,Math.sin(a)*0.08),
      new THREE.Vector3(Math.cos(a)*0.82,0.12,Math.sin(a)*0.82),0.19,0.045,bark,7);
  }

  // Broad connected crown: overlapping irregular masses form one canopy, not a stack of spheres.
  const crownParts:Array<[number,number,number,number,number,number,THREE.Material,number]>=[
    [0.0,4.35,0.0,1.62,1.05,1.42,leafDeep,1],
    [-1.02,4.05,0.02,1.12,0.88,1.15,leafMid,2],
    [1.02,4.12,-0.08,1.18,0.91,1.16,leafMid,3],
    [-0.38,4.95,0.1,1.12,0.82,1.03,leafSun,4],
    [0.72,4.88,-0.12,1.05,0.84,1.0,leafMid,5],
    [0.05,5.35,0.0,0.88,0.72,0.86,leafMid,6]
  ];
  for(const [x,y,z,sx,sy,sz,material,seed] of crownParts) {
    const crown=mesh(g,organicGeometry(1,seed,1),material,x,y,z);
    crown.scale.set(sx,sy,sz);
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
  // One coherent, asymmetrical stone body; vertex colors add a restrained moss wash to the upper faces.
  const geometry = new THREE.IcosahedronGeometry(1, 2);
  const position = geometry.getAttribute('position') as THREE.BufferAttribute;
  const colors: number[] = [];
  const stoneBase = new THREE.Color('#777f7b');
  const stoneLight = new THREE.Color('#a0a18d');
  const mossTint = new THREE.Color('#657c4d');
  for(let i=0;i<position.count;i++) {
    const x=position.getX(i), y=position.getY(i), z=position.getZ(i);
    const noise=1+0.12*Math.sin(x*8+1.7)*Math.cos(z*7-0.8)+0.055*Math.sin(y*13+x*4);
    const nx=x*noise*(1+0.12*z);
    const ny=y*noise*0.72 + 0.10*Math.sin(x*3.4+z*2.1);
    const nz=z*noise*(1-0.08*x);
    position.setXYZ(i,nx,ny,nz);
    const faceLight=THREE.MathUtils.clamp(0.48+y*0.23+0.12*Math.sin(x*4+z*3),0.25,0.9);
    const color=stoneBase.clone().lerp(stoneLight,faceLight*0.55);
    const mossAmount=THREE.MathUtils.smoothstep(y+0.12*Math.sin(x*5+z*4),0.42,0.82)*0.48;
    color.lerp(mossTint,mossAmount);
    colors.push(color.r,color.g,color.b);
  }
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  geometry.computeVertexNormals();
  const body=mesh(g,geometry,vertexPaintedStone,0,0.78*scale,0);
  body.scale.set(1.42*scale,0.94*scale,1.18*scale);
  body.rotation.set(0.08,0.31,0.04);
  return g;
}
function createBush() {
  const g=new THREE.Group(); g.name='echo-green-rock-bush';
  const stem=mat('bush-stem','#765039','bark');

  // The bush is intentionally one simple, chunky mass: a mossy green rock
  // balanced on a short woody stem. Avoid separate leaf balls or twig detail.
  const stemMesh=mesh(g,new THREE.CylinderGeometry(0.19,0.27,0.72,7,1),stem,0,0.38,0);
  stemMesh.rotation.z=-0.08;

  const geometry=new THREE.IcosahedronGeometry(1,2);
  const position=geometry.getAttribute('position') as THREE.BufferAttribute;
  const colors:number[]=[];
  const dark=new THREE.Color('#315b3d');
  const mid=new THREE.Color('#4d7948');
  const light=new THREE.Color('#719451');
  for(let i=0;i<position.count;i++) {
    const x=position.getX(i), y=position.getY(i), z=position.getZ(i);
    const wave=1+0.075*Math.sin(x*5.1+1.4)*Math.cos(z*4.7-0.6)
      +0.035*Math.sin(y*8.2+x*2.8);
    // Broad, slightly flattened underside with a lumpy, rock-like crown.
    const nx=x*wave*(1+0.08*z);
    const ny=y*wave*0.82+0.07*Math.sin(x*3.1+z*2.4);
    const nz=z*wave*(1-0.06*x);
    position.setXYZ(i,nx,ny,nz);
    const shade=THREE.MathUtils.clamp(0.42+(y*0.22)+(0.12*Math.sin(x*3.2+z*2.1)),0.18,0.88);
    const color=dark.clone().lerp(mid,shade);
    if(y>0.05) color.lerp(light,THREE.MathUtils.smoothstep(y,0.15,0.9)*0.28);
    colors.push(color.r,color.g,color.b);
  }
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  geometry.computeVertexNormals();
  const foliage=new THREE.MeshStandardMaterial({vertexColors:true,roughness:0.96,flatShading:true});
  const body=mesh(g,geometry,foliage,0,1.23,0);
  body.scale.set(1.22,0.82,1.02);
  body.rotation.set(0.04,0.24,-0.035);
  return g;
}
function createStump() {
  const g=new THREE.Group(); g.name='echo-cut-stump';
  const bark=mat('stump-bark','#765039','bark'),top=mat('stump-top','#c49a65');
  mesh(g,new THREE.CylinderGeometry(0.48,0.62,1.35,10,2),bark,0,0.67,0);
  mesh(g,new THREE.CylinderGeometry(0.43,0.43,0.055,10),top,0,1.36,0);
  return g;
}

/** A simple wooden training dummy for early combat and hit-reaction testing. */
export function createTrainingDummy(): THREE.Group {
  const g=new THREE.Group();g.name='echo-training-dummy';
  const wood=mat('training-dummy-wood','#805638','bark');
  const woodLight=mat('training-dummy-wood-light','#a4774e','bark');
  const dark=mat('training-dummy-joints','#493b30');
  const target=mat('training-dummy-target','#a94f3e');
  mesh(g,new THREE.CylinderGeometry(0.62,0.72,0.22,8),dark,0,0.11,0);
  mesh(g,new THREE.CylinderGeometry(0.18,0.24,2.35,8),wood,0,1.28,0);
  mesh(g,new THREE.BoxGeometry(1.75,0.2,0.2),woodLight,0,1.9,0);
  mesh(g,new THREE.SphereGeometry(0.28,10,8),target,0,2.0,0.13).scale.set(1.15,1.1,0.55);
  mesh(g,new THREE.BoxGeometry(0.72,0.72,0.12),wood,0,1.35,0.13);
  mesh(g,new THREE.BoxGeometry(0.82,0.1,0.16),dark,0,1.35,0.22);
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
