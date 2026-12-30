import * as THREE from 'three';
import { createFloorTile, createWallSegment, createDoorway, createPillar } from './ModularArchitecture';
import { createBoulder, createDeadTree, createShrub, createCrate, createBarrel, createBrazier, createFallenLog } from './EnvironmentalProps';

export type RoomKind = 'entry'|'grove'|'shrine'|'storehouse'|'ruin'|'sanctum';
export type WorldGenerationOptions = { seed?: number; gridSize?: number; roomSize?: number; spacing?: number };
export type GeneratedWorld = { group: THREE.Group; seed: number; roomCount: number; connectionCount: number; roomKinds: RoomKind[] };

type Room = { id:number; col:number; row:number; x:number; z:number; kind:RoomKind; links:Set<string> };
const edgeKey=(a:number,b:number)=>a<b?`${a}-${b}`:`${b}-${a}`;

function seededRandom(seed:number) {
  let state=seed>>>0;
  return () => { state=(state+0x6D2B79F5)>>>0; let t=state; t=Math.imul(t^(t>>>15),t|1); t^=t+Math.imul(t^(t>>>7),t|61); return ((t^(t>>>14))>>>0)/4294967296; };
}
function choose<T>(items:T[],rand:()=>number):T { return items[Math.floor(rand()*items.length)]; }
function addBox(g:THREE.Group,material:THREE.Material,x:number,y:number,z:number,w:number,h:number,d:number) {
  const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),material); m.position.set(x,y,z); m.castShadow=true; m.receiveShadow=true; g.add(m); return m;
}
function makeGround(material:THREE.Material,w:number,d:number) {
  const g=new THREE.Group(); addBox(g,material,0,0.12,0,w,0.24,d); return g;
}
function roomFloor(g:THREE.Group,x:number,z:number,size:number,variant:number) {
  const mats=['plain','inset','cross'] as const;
  const offset=(size/4-1)/2;
  for(let ix=0;ix<size/4;ix++) for(let iz=0;iz<size/4;iz++) {
    const tile=createFloorTile((ix===Math.floor(size/8)&&iz===Math.floor(size/8))?mats[variant%3]:'plain');
    tile.position.set(x+(ix-offset)*4,0,z+(iz-offset)*4); g.add(tile);
  }
}
function addWallRun(g:THREE.Group,x:number,z:number,length:number,orientation:'x'|'z',openings:Set<number>) {
  const count=Math.round(length/4);
  for(let i=0;i<count;i++) {
    if(openings.has(i)) {
      const door=createDoorway(); door.rotation.y=orientation==='x'?0:Math.PI/2;
      if(orientation==='x') door.position.set(x-length/2+i*4+2,0,z);
      else door.position.set(x,0,z-length/2+i*4+2);
      g.add(door);
    } else {
      const wall=createWallSegment('straight');
      if(orientation==='x') { wall.position.set(x-length/2+i*4+2,0,z); }
      else { wall.position.set(x,0,z-length/2+i*4+2); wall.rotation.y=Math.PI/2; }
      g.add(wall);
    }
  }
}
function addRoom(g:THREE.Group,room:Room,size:number,rand:()=>number) {
  const h=size/2;
  roomFloor(g,room.x,room.z,size,room.id);
  const openN=new Set<number>(),openS=new Set<number>(),openE=new Set<number>(),openW=new Set<number>();
  const middle=Math.floor(size/8);
  if(room.links.has('n')) openN.add(middle);
  if(room.links.has('s')) openS.add(middle);
  if(room.links.has('e')) openE.add(middle);
  if(room.links.has('w')) openW.add(middle);
  addWallRun(g,room.x,room.z-h,size,'x',openN);
  addWallRun(g,room.x,room.z+h,size,'x',openS);
  addWallRun(g,room.x+h,room.z,size,'z',openE);
  addWallRun(g,room.x-h,room.z,size,'z',openW);

  const p=(dx:number,dz:number)=>new THREE.Vector3(room.x+dx,0,room.z+dz);
  // Structural corner pillars make the room silhouette legible without blocking its center.
  for(const [dx,dz] of [[-h+1,-h+1],[h-1,-h+1],[-h+1,h-1],[h-1,h-1]]) {
    const pillar=createPillar(rand()<0.5?'square':'fluted'); pillar.position.copy(p(dx,dz)); g.add(pillar);
  }
  if(room.kind==='entry') {
    const brazier=createBrazier(); brazier.position.copy(p(-3,0)); g.add(brazier);
    const crate=createCrate(); crate.position.copy(p(3,2)); g.add(crate);
  } else if(room.kind==='grove') {
    for(const [dx,dz] of [[-4,-3],[4,-2],[-3,4],[4,4]]) { const tree=createDeadTree(); tree.position.copy(p(dx,dz)); tree.scale.setScalar(0.8+rand()*0.35); g.add(tree); }
    const shrub=createShrub(); shrub.position.copy(p(0,3)); g.add(shrub);
  } else if(room.kind==='shrine'||room.kind==='sanctum') {
    const brazier=createBrazier(); brazier.position.copy(p(-4,0)); g.add(brazier);
    const brazier2=createBrazier(); brazier2.position.copy(p(4,0)); g.add(brazier2);
    const altarMat=new THREE.MeshStandardMaterial({color:room.kind==='sanctum'?'#c78b4e':'#91a7a3',roughness:0.72});
    addBox(g,altarMat,room.x,0.85,room.z,2.2,1.7,2.2);
    const cap=addBox(g,new THREE.MeshStandardMaterial({color:'#e0d7b9'}),room.x,1.78,room.z,2.8,0.22,2.8);
    cap.castShadow=true;
  } else if(room.kind==='storehouse') {
    for(const [dx,dz] of [[-4,-3],[-1,-3],[2,-3],[-4,2],[-1,2],[2,2]]) {
      const crate=createCrate(); crate.position.copy(p(dx,dz)); crate.rotation.y=rand()*0.25; g.add(crate);
    }
    const barrel=createBarrel(); barrel.position.copy(p(4,3)); g.add(barrel);
  } else {
    const rock=createBoulder('large'); rock.position.copy(p(0,1)); g.add(rock);
    const log=createFallenLog(); log.position.copy(p(-3,-3)); log.rotation.y=rand()*Math.PI; g.add(log);
    const shrub=createShrub(); shrub.position.copy(p(4,3)); g.add(shrub);
  }
}
function addCorridor(g:THREE.Group,a:Room,b:Room,width:number,roomSize:number) {
  const dx=b.x-a.x,dz=b.z-a.z;
  const length=Math.max(0,Math.sqrt(dx*dx+dz*dz)-roomSize);
  const midX=(a.x+b.x)/2,midZ=(a.z+b.z)/2;
  const floor=new THREE.Mesh(new THREE.BoxGeometry(width,0.24,length),new THREE.MeshStandardMaterial({color:'#65777a',roughness:0.95}));
  floor.position.set(midX,0.12,midZ); floor.castShadow=false; floor.receiveShadow=true;
  // Grid links are axis aligned. The floor strip reaches the room thresholds.
  g.add(floor);
  const sideMat=new THREE.MeshStandardMaterial({color:'#aeb9b5',roughness:0.9});
  const sideOffset=width/2+0.25;
  for(const side of [-1,1]) {
    const wall=new THREE.Mesh(new THREE.BoxGeometry(Math.abs(dx)>0?length:0.5,4,Math.abs(dz)>0?length:0.5),sideMat);
    if(Math.abs(dx)>0) wall.position.set(midX,2,midZ+side*sideOffset);
    else wall.position.set(midX+side*sideOffset,2,midZ);
    wall.castShadow=true; wall.receiveShadow=true; g.add(wall);
  }
}
export function generateWorld(options:WorldGenerationOptions={}):GeneratedWorld {
  const seed=options.seed??Math.floor(Math.random()*0x7fffffff);
  const rand=seededRandom(seed);
  const gridSize=Math.max(2,Math.min(4,Math.floor(options.gridSize??3)));
  const roomSize=Math.max(16,Math.min(24,Math.round((options.roomSize??20)/4)*4));
  const spacing=Math.max(roomSize+10,options.spacing??28);
  const rooms:Room[]=[];
  const kinds:RoomKind[]=['grove','shrine','storehouse','ruin','sanctum'];
  for(let row=0;row<gridSize;row++) for(let col=0;col<gridSize;col++) {
    const id=row*gridSize+col;
    rooms.push({id,col,row,x:(col-(gridSize-1)/2)*spacing,z:(row-(gridSize-1)/2)*spacing,kind:id===0?'entry':choose(kinds,rand),links:new Set()});
  }
  const edges:Array<[Room,Room,string,string]>= [];
  for(const room of rooms) {
    if(room.col>0) edges.push([rooms[room.id-1],room,'e','w']);
    if(room.row>0) edges.push([rooms[room.id-gridSize],room,'s','n']);
  }
  // A guaranteed connected backbone: every non-root room joins its parent.
  const selected=new Set<string>();
  for(const room of rooms) {
    if(room.id===0) continue;
    const parent=room.col>0?rooms[room.id-1]:rooms[room.id-gridSize];
    selected.add(edgeKey(room.id,parent.id));
  }
  // Add optional loops to vary routes while avoiding a maze of redundant links.
  for(const [a,b] of edges) if(!selected.has(edgeKey(a.id,b.id))&&rand()<0.38) selected.add(edgeKey(a.id,b.id));
  for(const [a,b,dirA,dirB] of edges) if(selected.has(edgeKey(a.id,b.id))) { a.links.add(dirA); b.links.add(dirB); }
  // Ensure a distinct landmark destination for each generated map.
  rooms[rooms.length-1].kind='sanctum';
  const root=new THREE.Group(); root.name=`echo-realm-seed-${seed}`;
  for(const room of rooms) addRoom(root,room,roomSize,rand);
  for(const [a,b] of edges) if(selected.has(edgeKey(a.id,b.id))) addCorridor(root,a,b,6,roomSize);
  return {group:root,seed,roomCount:rooms.length,connectionCount:selected.size,roomKinds:rooms.map(r=>r.kind)};
}
