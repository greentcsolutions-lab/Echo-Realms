import * as THREE from 'three';
import { CollisionWorld } from './CollisionWorld';
import { validateLevelDefinition, type LevelDefinition } from './level/LevelDefinition';
import { createFloorTile, createPillar, createDoorway, createStoneKitMaterials, type StoneKitMaterials } from './environment/ModularArchitecture';
import { createBoulder, createCrate, createBarrel, createBrazier, createFallenLog } from './environment/EnvironmentalProps';
import { createStoneWallRun } from './environment/StylizedAssets';

export type LandmarkKind = 'entry' | 'grove' | 'shrine' | 'storehouse' | 'ruin' | 'sanctum';
export type WorldGenerationOptions = { seed?: number; pathWidth?: number; segmentLength?: number; branchCount?: number; biome?: 'shattered-reach'|'hollow-march' };
export type EnvironmentAssetKey = 'treeOak' | 'treePine' | 'rockLarge' | 'rockSmall' | 'bush' | 'stump' | 'cliffRock';
export type EnvironmentAssetPlacement = { key: EnvironmentAssetKey; x: number; z: number; height: number; rotation: number };
export type GeneratedWorld = {
  group: THREE.Group;
  seed: number;
  pathCount: number;
  branchCount: number;
  landmarkCount: number;
  entrance: THREE.Vector3;
  exit: THREE.Vector3;
  mainRouteLength: number;
  collision: CollisionWorld;
  assetPlacements: EnvironmentAssetPlacement[];
  definition: LevelDefinition;
};
type Node = { x:number; z:number; main:boolean; kind?:LandmarkKind };
type Edge = { a:number; b:number; branch:boolean };
const key=(x:number,z:number)=>`${Math.round(x)},${Math.round(z)}`;

/** Create a calm, seamless Shattered Reach earth surface. Stones are painted into the texture only. */
function createShatteredReachGroundTexture(seed:number) {
  const size=512,canvas=document.createElement('canvas');canvas.width=size;canvas.height=size;
  const ctx=canvas.getContext('2d');if(!ctx)return null;
  const rand=seededRandom(seed ^ 0x5a17c3);ctx.fillStyle='#b39a78';ctx.fillRect(0,0,size,size);
  for(let i=0;i<72;i++){
    const x=rand()*size,y=rand()*size,rx=22+rand()*58,ry=16+rand()*42,rotation=rand()*Math.PI;
    const tone=rand()<0.52?'#d0b58d':'#88785f',alpha=0.035+rand()*0.045;
    for(const ox of [-size,0,size])for(const oy of [-size,0,size]){
      if(x+ox+rx<0||x+ox-rx>size||y+oy+ry<0||y+oy-ry>size)continue;
      ctx.save();ctx.globalAlpha=alpha;ctx.fillStyle=tone;ctx.beginPath();ctx.ellipse(x+ox,y+oy,rx,ry,rotation,0,Math.PI*2);ctx.fill();ctx.restore();
    }
  }
  // Occasional flat stones are painted into the surface only; no geometry/collision.
  for(let i=0;i<34;i++){
    const x=rand()*size,y=rand()*size,radius=2.5+rand()*7.5,sides=5+Math.floor(rand()*3),rotation=rand()*Math.PI*2;
    const color=rand()<0.55?'#8f887c':'#9d927f',points:Array<[number,number]>=[];
    for(let p=0;p<sides;p++){const angle=p/sides*Math.PI*2,r=radius*(0.78+rand()*0.38);points.push([Math.cos(angle)*r*1.35,Math.sin(angle)*r*0.72]);}
    for(const ox of [-size,0,size])for(const oy of [-size,0,size]){
      if(x+ox+radius*1.5<0||x+ox-radius*1.5>size||y+oy+radius<0||y+oy-radius>size)continue;
      ctx.save();ctx.translate(x+ox,y+oy);ctx.rotate(rotation);ctx.beginPath();
      points.forEach(([px,py],i)=>i===0?ctx.moveTo(px,py):ctx.lineTo(px,py));
      ctx.closePath();ctx.fillStyle=color;ctx.fill();ctx.strokeStyle='rgba(74,68,59,0.16)';ctx.lineWidth=1;ctx.stroke();
      ctx.beginPath();ctx.moveTo(-radius*0.55,-radius*0.08);ctx.lineTo(radius*0.28,-radius*0.28);ctx.strokeStyle='rgba(226,211,185,0.22)';ctx.stroke();ctx.restore();
    }
  }
  const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;
  texture.wrapS=texture.wrapT=THREE.RepeatWrapping;
  // The broad ground underlay is viewed at a shallow angle; avoid high-frequency shimmer while panning.
  texture.anisotropy=16;texture.generateMipmaps=true;
  texture.minFilter=THREE.LinearMipmapLinearFilter;texture.magFilter=THREE.LinearFilter;
  return texture;
}

/** Load the authored Hollow March grass tile as a reusable, tileable ground material. */
function createHollowMarchGroundTexture() {
  const texture=new THREE.TextureLoader().load('/assets/terrain/hollow-march-ground.webp');
  texture.colorSpace=THREE.SRGBColorSpace;
  texture.wrapS=THREE.RepeatWrapping;
  texture.wrapT=THREE.RepeatWrapping;
  texture.anisotropy=8;
  texture.minFilter=THREE.LinearMipmapLinearFilter;
  texture.magFilter=THREE.LinearFilter;
  return texture;
}

function seededRandom(seed:number) {
  let state=seed>>>0;
  return () => { state=(state+0x6D2B79F5)>>>0; let t=state; t=Math.imul(t^(t>>>15),t|1); t^=t+Math.imul(t^(t>>>7),t|61); return ((t^(t>>>14))>>>0)/4294967296; };
}
function choose<T>(items:T[],rand:()=>number):T { return items[Math.floor(rand()*items.length)]; }
function box(g:THREE.Group,mat:THREE.Material,x:number,y:number,z:number,w:number,h:number,d:number) {
  const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),mat); m.position.set(x,y,z); m.castShadow=true; m.receiveShadow=true; g.add(m); return m;
}

/** Fill a rectangular ground footprint with flush 4 m modules on the shared Y=0 plane. */
function addTiledFloor(
  group:THREE.Group,
  centerX:number,
  centerZ:number,
  width:number,
  depth:number,
  mats:StoneKitMaterials,
  variantFor:(column:number,row:number)=>'plain'|'inset'|'cross' = () => 'plain'
) {
  const tileSize=4;
  const columns=Math.max(1,Math.ceil(width/tileSize));
  const rows=Math.max(1,Math.ceil(depth/tileSize));
  const cellWidth=width/columns;
  const cellDepth=depth/rows;
  for(let row=0;row<rows;row++) {
    for(let column=0;column<columns;column++) {
      const tile=createFloorTile(variantFor(column,row),mats);
      tile.scale.set(cellWidth/tileSize,1,cellDepth/tileSize);
      tile.position.set(
        centerX-width/2+(column+0.5)*cellWidth,
        0,
        centerZ-depth/2+(row+0.5)*cellDepth
      );
      group.add(tile);
    }
  }
}
function nodeWallClearance(node:Node,width:number) {
  if(node.kind==='sanctum') return 14;
  if(node.kind==='entry') return 12;
  if(node.kind) return 11;
  // Leave a broad opening at every elbow or branch junction.
  return width/2+2.25;
}
function addPath(g:THREE.Group,a:Node,b:Node,width:number,collision:CollisionWorld,mats:StoneKitMaterials) {
  const dx=b.x-a.x,dz=b.z-a.z;
  const horizontal=Math.abs(dx)>0.001;
  const length=Math.abs(dx)+Math.abs(dz);
  const midX=(a.x+b.x)/2,midZ=(a.z+b.z)/2;
  addTiledFloor(g,midX,midZ,horizontal?length:width,horizontal?width:length,mats);
  collision.addWalkableRect(midX,midZ,horizontal?length:width,horizontal?width:length,'corridor');

  // Wall runs stop short of every junction and landmark footprint. This keeps
  // side walls from intruding into connected corridors or landmark walkways.
  const trimA=nodeWallClearance(a,width);
  const trimB=nodeWallClearance(b,width);
  const wallLength=length-trimA-trimB;
  if(wallLength<3) return;
  const alongOffset=Math.sign(horizontal?dx:dz)*(trimA-trimB)/2;
  if(horizontal) {
    for(const side of [-1,1]) {
      const wallX=midX+alongOffset;
      const wallZ=midZ+side*(width/2+0.55);
      const wall=createStoneWallRun(wallLength,2.5,0.9,Math.floor((wallX+wallZ+side*31)*97));
      wall.position.set(wallX,0,wallZ);
      g.add(wall);
      collision.addSolidRect(wallX,wallZ,wallLength,0.9,'corridor-wall');
    }
  } else {
    for(const side of [-1,1]) {
      const wallZ=midZ+alongOffset;
      const wallX=midX+side*(width/2+0.55);
      const wall=createStoneWallRun(wallLength,2.5,0.9,Math.floor((wallX+wallZ+side*47)*101));
      wall.rotation.y=Math.PI/2;
      wall.position.set(wallX,0,wallZ);
      g.add(wall);
      collision.addSolidRect(wallX,wallZ,0.9,wallLength,'corridor-wall');
    }
  }
}
function addClearing(g:THREE.Group,node:Node,rand:()=>number,collision:CollisionWorld,mats:StoneKitMaterials) {
  const size=node.kind==='sanctum'?26:node.kind==='entry'?22:20;
  collision.addWalkableRect(node.x,node.z,size,size,'landmark-clearing');
  // A complete flush tile field replaces the old floating center slab.
  addTiledFloor(g,node.x,node.z,size,size,mats,(column,row)=>{
    if(node.kind==='sanctum' && column===Math.floor(size/8) && row===Math.floor(size/8)) return 'cross';
    if(node.kind==='shrine' && column===Math.floor(size/8) && row===Math.floor(size/8)) return 'inset';
    return (column+row)%5===0?'inset':'plain';
  });
  const p=(dx:number,dz:number)=>new THREE.Vector3(node.x+dx,0,node.z+dz);
  switch(node.kind) {
    case 'entry': {
      const arch=createDoorway(); arch.position.set(node.x,0.27,node.z); g.add(arch);
      collision.addSolidRect(node.x-1.5,node.z,1,0.8,'doorway-post');
      collision.addSolidRect(node.x+1.5,node.z,1,0.8,'doorway-post');
      const brazier=createBrazier(); brazier.position.copy(p(-7,5)); brazier.position.y=0.27; g.add(brazier);
      collision.addSolidRect(node.x-7,node.z+5,1.2,1.2,'brazier');
      break;
    }
    case 'grove': break;
    case 'shrine':
    case 'sanctum': {
      // Keep landmark props in the corners so the full central route cross stays open.
      for(const [dx,dz] of [[-7,-7],[7,-7],[-7,7]]) {
        const brazier=createBrazier(); brazier.position.copy(p(dx,dz)); brazier.position.y=0.27; g.add(brazier);
        collision.addSolidRect(node.x+dx,node.z+dz,1.2,1.2,'brazier');
      }
      const altarX=node.x+7,altarZ=node.z+7;
      const altarMat=new THREE.MeshStandardMaterial({color:node.kind==='sanctum'?'#c78b4e':'#91a7a3',roughness:0.72});
      box(g,altarMat,altarX,1.17,altarZ,2.4,1.8,2.4);
      collision.addSolidRect(altarX,altarZ,3,3,'altar');
      box(g,new THREE.MeshStandardMaterial({color:'#e0d7b9'}),altarX,2.12,altarZ,3,0.22,3);
      if(node.kind==='sanctum') addExitPortal(g,node.x,node.z);      if(node.kind==='sanctum') addExitPortal(g,node.x,node.z);
      break;
    }
    case 'storehouse': {
      for(const [dx,dz] of [[-8,-8],[8,-8],[-8,8]]) {
        const crate=createCrate(); crate.position.copy(p(dx,dz)); crate.position.y=0.27; g.add(crate);
        collision.addSolidRect(node.x+dx,node.z+dz,1.2,1.2,'crate');
      }
      const barrel=createBarrel(); barrel.position.copy(p(8,8)); barrel.position.y=0.27; g.add(barrel);
      collision.addSolidRect(node.x+8,node.z+8,1.2,1.2,'barrel');
      break;
    }
    case 'ruin': {
      // Ruin dressing stays outside the central north/south and east/west lanes.
      const rock=createBoulder('large'); rock.position.copy(p(-7,-7)); rock.position.y=0.27; g.add(rock);
      collision.addSolidRect(node.x-7,node.z-7,2.2,2.2,'boulder');
      const log=createFallenLog(); log.position.copy(p(7,-7)); log.position.y=0.27; g.add(log);
      log.rotation.y=rand()*Math.PI; collision.addSolidRect(node.x+7,node.z-7,3.4,1.1,'fallen-log');
      const pillar=createPillar('fluted'); pillar.position.copy(p(7,7)); pillar.position.y=0.27; g.add(pillar);
      collision.addSolidRect(node.x+7,node.z+7,1.25,1.25,'ruin-pillar');
      break;
    }
  }
}
function addExitPortal    }
  }
}
function addExitPortal(g:THREE.Group,x:number,z:number) {
  const ring=new THREE.Mesh(new THREE.TorusGeometry(2.15,0.22,10,28),new THREE.MeshStandardMaterial({
    color:'#e2b76b',emissive:'#8c4d16',emissiveIntensity:1.5,metalness:0.25,roughness:0.3
  }));
  ring.position.set(x,3.0,z); ring.castShadow=true; g.add(ring);
  const core=new THREE.Mesh(new THREE.CircleGeometry(1.9,28),new THREE.MeshBasicMaterial({color:'#254c61',transparent:true,opacity:0.72,side:THREE.DoubleSide}));
  core.position.set(x,3.0,z-0.04); g.add(core);
  const light=new THREE.PointLight('#e5a95b',3,12); light.position.set(x,3,z+1); g.add(light);
}
function pointSegmentDistance(px:number,pz:number,a:Node,b:Node) {
  const dx=b.x-a.x,dz=b.z-a.z;
  const lengthSq=dx*dx+dz*dz;
  const t=lengthSq===0?0:THREE.MathUtils.clamp(((px-a.x)*dx+(pz-a.z)*dz)/lengthSq,0,1);
  return Math.hypot(px-(a.x+t*dx),pz-(a.z+t*dz));
}

/** Detect whether two axis-aligned corridor centerlines encroach on one another. */
function corridorSegmentsConflict(a:Node,b:Node,c:Node,d:Node,clearance:number) {
  const abHorizontal=Math.abs(a.z-b.z)<0.001;
  const cdHorizontal=Math.abs(c.z-d.z)<0.001;
  if(abHorizontal && cdHorizontal) {
    const overlap=Math.max(Math.min(a.x,b.x),Math.min(c.x,d.x))
      <= Math.min(Math.max(a.x,b.x),Math.max(c.x,d.x))+clearance;
    return overlap && Math.abs(a.z-c.z)<clearance;
  }
  if(!abHorizontal && !cdHorizontal) {
    const overlap=Math.max(Math.min(a.z,b.z),Math.min(c.z,d.z))
      <= Math.min(Math.max(a.z,b.z),Math.max(c.z,d.z))+clearance;
    return overlap && Math.abs(a.x-c.x)<clearance;
  }
  const h1=abHorizontal?a:c,h2=abHorizontal?b:d;
  const v1=abHorizontal?c:a,v2=abHorizontal?d:b;
  return v1.x>=Math.min(h1.x,h2.x)-clearance/2 && v1.x<=Math.max(h1.x,h2.x)+clearance/2
    && h1.z>=Math.min(v1.z,v2.z)-clearance/2 && h1.z<=Math.max(v1.z,v2.z)+clearance/2;
}

/** Branches may meet the graph at a shared node, but cannot overlap or cross elsewhere. */
function branchSegmentIsClear(fromIndex:number,to:Node,nodes:Node[],existing:Edge[],width:number,ignoreEdgeIndex=-1) {
  const from=nodes[fromIndex];
  for(let index=0;index<existing.length;index++) {
    if(index===ignoreEdgeIndex) continue;
    const edge=existing[index],a=nodes[edge.a],b=nodes[edge.b];
    if(edge.a===fromIndex || edge.b===fromIndex) {
      const cross=(to.x-from.x)*(b.z-a.z)-(to.z-from.z)*(b.x-a.x);
      // A right-angle meeting is a legitimate junction; a collinear overlap is not.
      if(Math.abs(cross)<0.001) return false;
      continue;
    }
    if(corridorSegmentsConflict(from,to,a,b,width+1.5)) return false;
  }
  return true;
}
function isDecorSpotClear(x:number,z:number,radius:number,nodes:Node[],edges:Edge[],placed:THREE.Vector3[],width:number) {
  // Reject path corridors, landmark pads, and other decorations with a generous visual buffer.
  for(const edge of edges) {
    if(pointSegmentDistance(x,z,nodes[edge.a],nodes[edge.b]) < width/2+radius+2.2) return false;
  }
  for(const node of nodes) {
    if(!node.kind) continue;
    const half=(node.kind==='sanctum'?13:node.kind==='entry'?11:10)+radius+1.5;
    if(Math.abs(x-node.x)<half && Math.abs(z-node.z)<half) return false;
  }
  for(const point of placed) if(Math.hypot(x-point.x,z-point.z)<radius+point.y+3.0) return false;
  return true;
}
function addTrailScatter(nodes:Node[],edges:Edge[],rand:()=>number,width:number):EnvironmentAssetPlacement[] {
  const placed:THREE.Vector3[]=[];
  const assets:EnvironmentAssetPlacement[]=[];
  for(const node of nodes) {
    // Several attempts per node; candidates are accepted only after checking the full route graph.
    const desired=rand()<0.72?2:1;
    let added=0;
    for(let attempt=0;attempt<30 && added<desired;attempt++) {
      const angle=rand()*Math.PI*2;
      const distance=width/2+5+rand()*13;
      const x=node.x+Math.cos(angle)*distance;
      const z=node.z+Math.sin(angle)*distance;
      const roll=rand();
      const radius=roll<0.38?2.0:roll<0.72?1.35:1.0;
      if(!isDecorSpotClear(x,z,radius,nodes,edges,placed,width)) continue;
      const key:EnvironmentAssetKey=roll<0.20?'treeOak':roll<0.38?'treePine':roll<0.58?'rockSmall':roll<0.72?'bush':roll<0.86?'stump':'cliffRock';
      const height=key==='treeOak'?5.4:key==='treePine'?6.2:key==='rockSmall'?2.0:key==='bush'?2.5:key==='stump'?1.7:2.8;
      assets.push({key,x,z,height,rotation:rand()*Math.PI*2});
      // Store footprint radius in y for the spacing check.
      placed.push(new THREE.Vector3(x,radius,z));
      added++;
    }
  }
  return assets;
}
function addCliffRim(g:THREE.Group,minX:number,maxX:number,minZ:number,maxZ:number,rand:()=>number) {
  const stone=new THREE.MeshStandardMaterial({color:'#536266',roughness:1});
  const cap=new THREE.MeshStandardMaterial({color:'#82908b',roughness:0.98});
  const depth=9, height=7;
  const addRun=(horizontal:boolean,fixed:number,start:number,end:number,sign:number)=>{
    const length=end-start;
    const count=Math.max(2,Math.ceil(length/22));
    for(let i=0;i<count;i++) {
      const segment=length/count;
      const along=start+(i+0.5)*segment;
      const h=height+rand()*5;
      const x=horizontal?along:fixed;
      const z=horizontal?fixed:along;
      const wall=box(g,stone,x,h/2-1.5,z,horizontal?segment+1:depth,h,horizontal?depth:segment+1);
      wall.position.y=h/2-1.5;
      const shelf=box(g,cap,x,h-1.35,z,horizontal?segment+1.8:depth+1.5,0.7,horizontal?depth+1.5:segment+1.8);
      shelf.position.y=h-1.35;
      // Broken upper rock faces make the rim read as a cliff rather than a clean perimeter wall.
      if(rand()<0.7) {
        const boulder=createBoulder('large');
        boulder.position.set(x+(horizontal?0:sign*(depth/2+1)),h-0.6,z+(horizontal?sign*(depth/2+1):0));
        boulder.scale.setScalar(1.4+rand()*1.4);
        g.add(boulder);
      }
    }
  };
  addRun(true,minZ-25,minX-25,maxX+25,-1);
  addRun(true,maxZ+25,minX-25,maxX+25,1);
  addRun(false,minX-25,minZ-25,maxZ+25,-1);
  addRun(false,maxX+25,minZ-25,maxZ+25,1);
}
function addDeadEnd(g:THREE.Group,from:Node,to:Node,width:number,collision:CollisionWorld,seed:number) {
  const dx=to.x-from.x,dz=to.z-from.z;
  const horizontal=Math.abs(dx)>Math.abs(dz);
  // Dead ends use the same masonry kit as corridor walls, not a generic pale box.
  const wall=createStoneWallRun(width+1,2.8,1.1,seed);
  wall.position.set(to.x,0,to.z);
  if(!horizontal) wall.rotation.y=Math.PI/2;
  g.add(wall);
  collision.addSolidRect(to.x,to.z,horizontal?width+1:1.1,horizontal?1.1:width+1,'dead-end-wall');
  const abyss=new THREE.Mesh(
    new THREE.BoxGeometry(horizontal?width+5:4,0.35,horizontal?4:width+5),
    new THREE.MeshStandardMaterial({color:'#10191d',roughness:1})
  );
  abyss.position.set(to.x+(horizontal?Math.sign(dx)*3:0),-1.8,to.z+(horizontal?0:Math.sign(dz)*3));
  g.add(abyss);
}
export function generateWorld(options:WorldGenerationOptions={}):GeneratedWorld {
  const seed=options.seed??Math.floor(Math.random()*0x7fffffff);
  const rand=seededRandom(seed);
  const width=THREE.MathUtils.clamp(options.pathWidth??12,10,16);
  const step=THREE.MathUtils.clamp(options.segmentLength??26,20,34);
  const requestedBranches=Math.floor(THREE.MathUtils.clamp(options.branchCount??7,4,12));
  const nodes:Node[]=[{x:0,z:0,main:true,kind:'entry'}];
  const edges:Edge[]=[];
  const occupied=new Set<string>([key(0,0)]);
  // Build a winding, always-forward spine. Side-to-side changes create a readable trail rather than a room grid.
  let x=0,z=0,drift=0;
  const mainCount=8+Math.floor(rand()*3);
  for(let i=1;i<=mainCount;i++) {
    const move=rand()<0.58?choose([-1,1],rand):0;
    drift=THREE.MathUtils.clamp(drift+move,-3,3);
    const nextX=x+step;
    const nextZ=drift*step*0.62;
    // Keep the path orthogonal: an elbow node turns each diagonal displacement into two connected segments.
    if(Math.abs(nextZ-z)>1) {
      const elbow={x:nextX,z,main:true};
      const elbowId=nodes.length; nodes.push(elbow); edges.push({a:elbowId-1,b:elbowId,branch:false});
      const next={x:nextX,z:nextZ,main:true};
      const nextId=nodes.length; nodes.push(next); edges.push({a:elbowId,b:nextId,branch:false});
    } else {
      const next={x:nextX,z:nextZ,main:true};
      const nextId=nodes.length; nodes.push(next); edges.push({a:nextId-1,b:nextId,branch:false});
    }
    x=nextX; z=nextZ;
  }
  const exitId=nodes.length-1;
  nodes[exitId].kind='sanctum';
  // Add landmark clearings to the main route, never to an arbitrary disconnected location.
  const landmarkKinds:LandmarkKind[]=['grove','shrine','storehouse','ruin'];
  const mainNodeIds=nodes.map((n,i)=>n.main&&i>1&&i<nodes.length-1?i:-1).filter(i=>i>=0);

  // Hollow March always gets a readable sequence of distinct spaces: a grove,
  // a shrine, and a broken ruin. Other landmarks remain seed-randomized.
  if(options.biome==='hollow-march' && mainNodeIds.length>=3) {
    const showcaseLandmarks: Array<[number,LandmarkKind]> = [
      [mainNodeIds[Math.floor((mainNodeIds.length-1)*0.18)],'grove'],
      [mainNodeIds[Math.floor((mainNodeIds.length-1)*0.52)],'shrine'],
      [mainNodeIds[Math.floor((mainNodeIds.length-1)*0.82)],'ruin']
    ];
    for(const [id,kind] of showcaseLandmarks) nodes[id].kind=kind;
  }
  for(const id of mainNodeIds) {
    if(!nodes[id].kind && rand()<0.34) nodes[id].kind=choose(landmarkKinds,rand);
  }

  // Branches are accepted only when their corridor footprint is clear of the
  // existing graph. Every accepted branch attaches to the primary spine.
  for(const node of nodes) occupied.add(key(node.x,node.z));
  const branchStarts=mainNodeIds.filter(id=>id<exitId-1);
  for(let branch=0;branch<requestedBranches;branch++) {
    let acceptedNodes:Node[]=[];
    let acceptedEdges:Edge[]=[];
    for(let attempt=0;attempt<24 && acceptedEdges.length===0;attempt++) {
      if(!branchStarts.length) break;
      const startId=choose(branchStarts,rand);
      let previous=startId;
      let bx=nodes[startId].x,bz=nodes[startId].z;
      const direction=choose([-1,1],rand);
      const segments=2+Math.floor(rand()*3);
      const candidateNodes:Node[]=[];
      const candidateEdges:Edge[]=[];
      for(let s=0;s<segments;s++) {
        const horizontalFirst=rand()<0.5;
        const next:Node={
          x:bx+(horizontalFirst?step*0.7*direction:0),
          z:bz+(horizontalFirst?0:step*direction),
          main:false
        };
        if(occupied.has(key(next.x,next.z))) break;
        const candidateIndex=nodes.length+candidateNodes.length;
        const testNodes=[...nodes,...candidateNodes];
        const testEdges=[...edges,...candidateEdges];
        const previousEdgeIndex=candidateEdges.length ? testEdges.length-1 : -1;
        if(!branchSegmentIsClear(previous,next,testNodes,testEdges,width,previousEdgeIndex)) break;
        candidateNodes.push(next);
        candidateEdges.push({a:previous,b:candidateIndex,branch:true});
        previous=candidateIndex;
        bx=next.x;bz=next.z;
      }
      if(candidateEdges.length>=2) {
        acceptedNodes=candidateNodes;
        acceptedEdges=candidateEdges;
      }
    }
    if(acceptedEdges.length) {
      for(const node of acceptedNodes) occupied.add(key(node.x,node.z));
      nodes.push(...acceptedNodes);
      edges.push(...acceptedEdges);
    }
  }
  // Convert generated topology into the serializable level format before rendering.
  const definition: LevelDefinition = {
    formatVersion: 1,
    id: `procedural-${seed}`,
    name: `Echo Realm ${seed}`,
    seed,
    units: 'meters',
    entryNodeId: 'node-0',
    exitNodeId: `node-${exitId}`,
    nodes: nodes.map((node, index) => ({
      id: `node-${index}`,
      x: node.x,
      z: node.z,
      route: node.main ? 'main' : 'branch',
      ...(node.kind ? { landmark: node.kind } : {})
    })),
    connections: edges.map((edge, index) => ({
      id: `connection-${index}`,
      from: `node-${edge.a}`,
      to: `node-${edge.b}`,
      route: edge.branch ? 'branch' : 'main',
      width
    })),
    assets: [],
    collision: { walkable: [], solids: [] }
  };

  // Exit remains at the far end of the primary spine, guaranteed connected to the entrance.
  const root=new THREE.Group(); root.name=`echo-realm-seed-${seed}`;
  const collision=new CollisionWorld();
  const floorMaterials=createStoneKitMaterials();
  for(const edge of edges) addPath(root,nodes[edge.a],nodes[edge.b],width,collision,floorMaterials);
  for(const node of nodes) if(node.kind) addClearing(root,node,rand,collision,floorMaterials);
  // Every branch leaf is a deliberate destination, not an unfinished strip of floor.
  const degree=nodes.map(()=>0);
  for(const edge of edges) { degree[edge.a]++; degree[edge.b]++; }
  for(let i=1;i<nodes.length;i++) {
    if(!nodes[i].main && degree[i]===1) {
      const edge=edges.find(e=>e.a===i||e.b===i);
      if(edge) addDeadEnd(root,nodes[edge.a===i?edge.b:edge.a],nodes[i],width,collision,seed+i*37);
    }
  }
  const assetPlacements=addTrailScatter(nodes,edges,rand,width);
  // Grove clearings get deliberate clusters, while the route scatter dresses the wider wilderness.
  for(const node of nodes) {
    if(node.kind==='grove') {
      assetPlacements.push(
        {key:'treeOak',x:node.x-8,z:node.z-8,height:5.2,rotation:rand()*Math.PI*2},
        {key:'treePine',x:node.x+8,z:node.z-8,height:6.0,rotation:rand()*Math.PI*2},
        {key:'treeOak',x:node.x-8,z:node.z+8,height:4.8,rotation:rand()*Math.PI*2},
        {key:'bush',x:node.x+8,z:node.z+8,height:2.4,rotation:rand()*Math.PI*2}
      );
    }
  }
  // Persist all environment placements and their collision footprints with the level.
  for (let index=0; index<assetPlacements.length; index++) {
    const placement=assetPlacements[index];
    const footprint = placement.key==='treeOak' ? 0.62 : placement.key==='treePine' ? 0.52
      : placement.key==='rockSmall' ? 1.0 : placement.key==='bush' ? 0.96
      : placement.key==='stump' ? 0.72 : 1.22;
    const diameter=Math.max(0.8,placement.height*footprint);
    collision.addSolidRect(placement.x,placement.z,diameter,diameter,`stylized-${placement.key}-${index}`);
  }
  definition.assets=assetPlacements.map(placement=>({...placement}));
  definition.collision=collision.toLevelCollisionData();
  const validationErrors=validateLevelDefinition(definition);
  if(validationErrors.length) throw new Error(`Invalid generated level: ${validationErrors.join('; ')}`);

  // Sparse rocks and trees sit beyond the playable trail to establish a natural boundary.
  const minX=Math.min(...nodes.map(n=>n.x)),maxX=Math.max(...nodes.map(n=>n.x));
  const minZ=Math.min(...nodes.map(n=>n.z)),maxZ=Math.max(...nodes.map(n=>n.z));
  const groundWidth=maxX-minX+48,groundDepth=maxZ-minZ+48;
  const biome=options.biome??'shattered-reach';
  const groundTexture=biome==='shattered-reach'
    ?createShatteredReachGroundTexture(seed)
    :createHollowMarchGroundTexture();
  if(groundTexture)groundTexture.repeat.set(Math.max(1,groundWidth/16),Math.max(1,groundDepth/16));
  const ground=new THREE.Mesh(new THREE.PlaneGeometry(groundWidth,groundDepth),
    new THREE.MeshStandardMaterial({map:groundTexture,color:biome==='hollow-march'?'#b4c49a':groundTexture?'#ffffff':'#303d42',roughness:1,metalness:0}));
  ground.name=biome==='shattered-reach'?'shattered-reach-ground-underlay':'hollow-march-ground-underlay';
  ground.rotation.x=-Math.PI/2;ground.position.set((minX+maxX)/2,-0.18,(minZ+maxZ)/2);
  ground.receiveShadow=true;ground.castShadow=false;root.add(ground);
  // Raised, broken cliff bands add vertical scale and establish a strong natural boundary.
  addCliffRim(root,minX,maxX,minZ,maxZ,rand);
  return {
    group:root,seed,pathCount:edges.length,branchCount:edges.filter(e=>e.branch).length,
    landmarkCount:nodes.filter(n=>n.kind).length,
    entrance:new THREE.Vector3(nodes[0].x,0,nodes[0].z),
    exit:new THREE.Vector3(nodes[exitId].x,0,nodes[exitId].z),
    mainRouteLength:edges.filter(e=>!e.branch).reduce((sum,e)=>sum+Math.abs(nodes[e.a].x-nodes[e.b].x)+Math.abs(nodes[e.a].z-nodes[e.b].z),0),
    collision,
    assetPlacements,
    definition
  };
}
