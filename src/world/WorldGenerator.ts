import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CollisionWorld } from './CollisionWorld';
import { GroundSurfaceSystem } from './GroundSurfaceSystem';
import { validateLevelDefinition, type LevelDefinition } from './level/LevelDefinition';
import { generateTileMap, type GridCell, type TileLandmarkKind } from './TileMapGenerator';
import { createDoorway, createStoneKitMaterials } from './environment/ModularArchitecture';
import { createBrazier } from './environment/EnvironmentalProps';
import { createStoneWallRun } from './environment/StylizedAssets';

export type LandmarkKind = TileLandmarkKind;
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
  entryForward: THREE.Vector3;
  exit: THREE.Vector3;
  mainRouteLength: number;
  collision: CollisionWorld;
  groundSurfaces: GroundSurfaceSystem;
  assetPlacements: EnvironmentAssetPlacement[];
  definition: LevelDefinition;
};

const cellKey = (x:number,z:number) => `${x},${z}`;
function seededRandom(seed:number) {
  let state=seed>>>0;
  return () => { state=(state+0x6D2B79F5)>>>0; let t=state; t=Math.imul(t^(t>>>15),t|1); t^=t+Math.imul(t^(t>>>7),t|61); return ((t^(t>>>14))>>>0)/4294967296; };
}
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
  for(let i=0;i<34;i++){
    const x=rand()*size,y=rand()*size,radius=2.5+rand()*7.5,sides=5+Math.floor(rand()*3),rotation=rand()*Math.PI*2;
    const tone=rand()<0.55?'#8f887c':'#9d927f',points:Array<[number,number]>=[];
    for(let p=0;p<sides;p++){const angle=p/sides*Math.PI*2,r=radius*(0.78+rand()*0.38);points.push([Math.cos(angle)*r*1.35,Math.sin(angle)*r*0.72]);}
    for(const ox of [-size,0,size])for(const oy of [-size,0,size]){
      if(x+ox+radius*1.5<0||x+ox-radius*1.5>size||y+oy+radius<0||y+oy-radius>size)continue;
      ctx.save();ctx.translate(x+ox,y+oy);ctx.rotate(rotation);ctx.beginPath();
      points.forEach(([px,py],i)=>i===0?ctx.moveTo(px,py):ctx.lineTo(px,py));
      ctx.closePath();ctx.fillStyle=tone;ctx.fill();ctx.strokeStyle='rgba(74,68,59,0.16)';ctx.lineWidth=1;ctx.stroke();ctx.restore();
    }
  }
  const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;
  texture.wrapS=texture.wrapT=THREE.RepeatWrapping;texture.anisotropy=16;
  texture.generateMipmaps=true;texture.minFilter=THREE.LinearMipmapLinearFilter;texture.magFilter=THREE.LinearFilter;
  return texture;
}
function createHollowMarchGroundTexture() {
  const texture=new THREE.TextureLoader().load('/assets/terrain/hollow-march-ground.webp');
  texture.colorSpace=THREE.SRGBColorSpace;texture.wrapS=texture.wrapT=THREE.RepeatWrapping;
  texture.anisotropy=8;texture.minFilter=THREE.LinearMipmapLinearFilter;texture.magFilter=THREE.LinearFilter;
  return texture;
}
function worldX(cell:GridCell,size:number){return cell.x*size;}
function worldZ(cell:GridCell,size:number){return cell.z*size;}
function isWalkable(map:Set<string>,x:number,z:number){return map.has(cellKey(x,z));}


function createAssetPlacements(
  seed:number,
  walkable:Set<string>,
  minX:number,maxX:number,minZ:number,maxZ:number,
  cellSize:number
):EnvironmentAssetPlacement[] {
  const rand=seededRandom(seed ^ 0x2c91a7);
  const assets:EnvironmentAssetPlacement[]=[];
  const occupied:Array<{x:number;z:number;r:number}>=[];
  const target=Math.max(18,Math.floor((maxX-minX+1)/2));
  for(let attempt=0;attempt<target*45 && assets.length<target;attempt++){
    const gx=minX-7+Math.floor(rand()*(maxX-minX+15));
    const gz=minZ-7+Math.floor(rand()*(maxZ-minZ+15));
    if(walkable.has(cellKey(gx,gz)))continue;
    let nearPath=false;
    for(let dz=-2;dz<=2&&!nearPath;dz++)for(let dx=-2;dx<=2;dx++){
      if(walkable.has(cellKey(gx+dx,gz+dz))){nearPath=true;break;}
    }
    if(nearPath)continue;
    const x=(gx+(rand()-0.5)*0.7)*cellSize,z=(gz+(rand()-0.5)*0.7)*cellSize;
    const roll=rand();
    const key:EnvironmentAssetKey=roll<0.2?'treeOak':roll<0.36?'treePine':roll<0.57?'rockSmall':roll<0.74?'bush':roll<0.88?'stump':'cliffRock';
    const height=key==='treeOak'?5.4:key==='treePine'?6.2:key==='rockSmall'?2:key==='bush'?2.5:key==='stump'?1.7:2.8;
    const radius=key==='treeOak'?2.1:key==='treePine'?1.8:key==='rockSmall'?1.2:1.4;
    if(occupied.some(p=>Math.hypot(x-p.x,z-p.z)<radius+p.r+2))continue;
    occupied.push({x,z,r:radius});
    assets.push({key,x,z,height,rotation:rand()*Math.PI*2});
  }
  return assets;
}

/**
 * Merge static architecture by material AND spatial cell. Keeping each batch
 * local allows Three.js frustum culling to reject distant wall sections.
 * 32 world units matches the previous 8 x 8 floor-tile chunk footprint.
 */
function mergeStaticArchitecture(root: THREE.Group, chunkWorldSize = 16) {
  root.updateMatrixWorld(true);
  type Batch = { material: THREE.Material; geometries: THREE.BufferGeometry[]; shared: boolean; chunkX: number; chunkZ: number };
  const batches = new Map<string, Batch>();
  const sourceMeshes: THREE.Mesh[] = [];
  const bounds = new THREE.Box3();
  const center = new THREE.Vector3();

  root.traverse(object => {
    if (!(object instanceof THREE.Mesh) || !object.userData.mergeStaticArchitecture) return;
    sourceMeshes.push(object);
    const geometry = object.geometry.clone();
    geometry.applyMatrix4(object.matrixWorld);
    geometry.computeBoundingBox();
    bounds.copy(geometry.boundingBox ?? new THREE.Box3());
    bounds.getCenter(center);
    const chunkX = Math.floor(center.x / chunkWorldSize);
    const chunkZ = Math.floor(center.z / chunkWorldSize);
    const material = Array.isArray(object.material) ? object.material[0] : object.material;
    const key = `${material.uuid}:${chunkX},${chunkZ}`;
    let batch = batches.get(key);
    if (!batch) {
      batch = { material, geometries: [], shared: !!object.userData.sharedAssetMaterial, chunkX, chunkZ };
      batches.set(key, batch);
    }
    batch.shared ||= !!object.userData.sharedAssetMaterial;
    batch.geometries.push(geometry);
  });

  for (const source of sourceMeshes) {
    source.removeFromParent();
    source.geometry.dispose();
  }

  for (const batch of batches.values()) {
    const merged = mergeGeometries(batch.geometries, false);
    batch.geometries.forEach(geometry => geometry.dispose());
    if (!merged) continue;
    merged.computeBoundingSphere();
    const mesh = new THREE.Mesh(merged, batch.material);
    mesh.name = `merged-static-architecture-${batch.chunkX}-${batch.chunkZ}`;
    mesh.userData.sharedAssetMaterial = batch.shared;
    mesh.userData.debugRenderKind = 'architecture';
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    root.add(mesh);
  }
}

function addExitPortal(root:THREE.Group,x:number,z:number,groundSurfaces:GroundSurfaceSystem) {
  const portal=new THREE.Group();
  const ringRadius=2.15,ringTube=0.22;
  const portalCenterHeight=ringRadius+ringTube;
  const ring=new THREE.Mesh(new THREE.TorusGeometry(ringRadius,ringTube,10,28),new THREE.MeshStandardMaterial({
    color:'#e2b76b',emissive:'#8c4d16',emissiveIntensity:1.5,metalness:0.25,roughness:0.3
  }));
  ring.position.y=portalCenterHeight;ring.castShadow=true;portal.add(ring);
  const core=new THREE.Mesh(new THREE.CircleGeometry(1.9,28),new THREE.MeshBasicMaterial({color:'#254c61',transparent:true,opacity:0.72,side:THREE.DoubleSide}));
  core.position.set(0,portalCenterHeight,-0.04);portal.add(core);
  const light=new THREE.PointLight('#e5a95b',3,12);light.position.set(0,portalCenterHeight,1);portal.add(light);
  const surface=groundSurfaces.sampleAt(x,z,undefined,false);
  if(!surface)throw new Error('Exit portal does not overlap a registered ground surface.');
  GroundSurfaceSystem.placeObject(portal,surface);
  portal.position.addScaledVector(surface.normal,surface.renderOffset);
  root.add(portal);
}

/** Merge adjacent exposed tile edges into masonry runs to avoid one wall object per tile. */
function addWallRuns(
  root:THREE.Group,
  collision:CollisionWorld,
  edges:Array<{cell:GridCell;dx:number;dz:number}>,
  cellSize:number,
  seed:number,
  groundSurfaces:GroundSurfaceSystem
) {
  const groups=new Map<string,{axis:'x'|'z';fixed:number;indices:number[]}>();
  for(const edge of edges){
    const axis=edge.dx!==0?'z':'x';
    const fixed=axis==='z'
      ?edge.cell.x*cellSize+edge.dx*cellSize/2
      :edge.cell.z*cellSize+edge.dz*cellSize/2;
    const index=axis==='z'?edge.cell.z:edge.cell.x;
    const key=`${axis}:${fixed}`;
    const group=groups.get(key)??{axis,fixed,indices:[]};
    group.indices.push(index);groups.set(key,group);
  }

  // Resolve contiguous runs first so each endpoint can detect a perpendicular
  // run meeting it. Trimming those ends creates a clean butt joint at corners.
  const runs:Array<{axis:'x'|'z';fixed:number;first:number;last:number}>=[];
  for(const group of groups.values()){
    const indices=[...new Set(group.indices)].sort((a,b)=>a-b);
    if(!indices.length)continue;
    let first=indices[0],previous=indices[0];
    for(let i=1;i<indices.length;i++){
      if(indices[i]!==previous+1){
        runs.push({axis:group.axis,fixed:group.fixed,first,last:previous});
        first=indices[i];
      }
      previous=indices[i];
    }
    runs.push({axis:group.axis,fixed:group.fixed,first,last:previous});
  }

  const halfDepth=0.45;
  for(let runIndex=0;runIndex<runs.length;runIndex++){
    const run=runs[runIndex];
    const rawStart=(run.first-0.5)*cellSize;
    const rawEnd=(run.last+0.5)*cellSize;
    const meetsPerpendicular=(coordinate:number)=>{
      return runs.some(other=>{
        if(other.axis===run.axis||Math.abs(other.fixed-coordinate)>0.001)return false;
        const otherStart=(other.first-0.5)*cellSize;
        const otherEnd=(other.last+0.5)*cellSize;
        return run.fixed>=otherStart-0.001&&run.fixed<=otherEnd+0.001;
      });
    };
    const trimStart=meetsPerpendicular(rawStart)?halfDepth:0;
    const trimEnd=meetsPerpendicular(rawEnd)?halfDepth:0;
    const start=rawStart+trimStart;
    const end=rawEnd-trimEnd;
    const length=end-start;
    if(length<=0.1)continue;
    const along=(start+end)/2;
    const wall=createStoneWallRun(length,2.5,0.9,seed+runIndex*7919);
    const x=run.axis==='x'?along:run.fixed;
    const z=run.axis==='x'?run.fixed:along;
    const sampleOffset=cellSize*0.05;
    const surfaceCandidates=run.axis==='x'
      ? [groundSurfaces.sampleAt(x,z-sampleOffset),groundSurfaces.sampleAt(x,z+sampleOffset)]
      : [groundSurfaces.sampleAt(x-sampleOffset,z),groundSurfaces.sampleAt(x+sampleOffset,z)];
    const surface=surfaceCandidates.find((candidate): candidate is NonNullable<typeof candidate> => candidate !== null);
    if(!surface)throw new Error('Generated wall run does not meet a registered walkable ground surface.');
    GroundSurfaceSystem.placeObject(wall,surface,run.axis==='z'?Math.PI/2:0);
    wall.position.x=x;
    wall.position.z=z;
    wall.traverse(object=>{if(object instanceof THREE.Mesh)object.userData.mergeStaticArchitecture=true;});
    root.add(wall);
    collision.addSolidRect(x,z,run.axis==='x'?length:0.9,run.axis==='x'?0.9:length,'tile-boundary-wall');
  }
}

export function generateWorld(options:WorldGenerationOptions={}):GeneratedWorld {
  const seed=options.seed??Math.floor(Math.random()*0x7fffffff);
  const rand=seededRandom(seed);
  const map=generateTileMap(seed,{
    cellSize:4,pathWidth:options.pathWidth??12,segmentLength:options.segmentLength??26,
    branchCount:options.branchCount??12,biome:options.biome
  });
  const cellSize=map.cellSize;
  const walkable=new Set(map.walkableCells.map(cell=>cellKey(cell.x,cell.z)));
  const root=new THREE.Group();root.name=`echo-realm-seed-${seed}`;
  const collision=new CollisionWorld();
  const floorMaterials=createStoneKitMaterials();

  // Layer 1: batch floor tiles into spatially chunked InstancedMesh objects.
  // Each 4 x 4 tile chunk can be frustum-culled independently by Three.js.
  const floorChunks = new Map<string, GridCell[]>();
  const chunkSize = 4;
  for (const cell of map.walkableCells) {
    const chunkX = Math.floor(cell.x / chunkSize);
    const chunkZ = Math.floor(cell.z / chunkSize);
    const key = `${chunkX},${chunkZ}`;
    const chunk = floorChunks.get(key) ?? [];
    chunk.push(cell);
    floorChunks.set(key, chunk);
    collision.addWalkableRect(worldX(cell,cellSize),worldZ(cell,cellSize),cellSize,cellSize,'tile-floor');
  }
  const floorGeometry = new THREE.BoxGeometry(cellSize, 0.25, cellSize);
  floorGeometry.computeBoundingSphere();
  const floorBounds = new THREE.Box3();
  for (const cells of floorChunks.values()) {
    const instances = new THREE.InstancedMesh(floorGeometry, floorMaterials.floor, cells.length);
    instances.name = 'instanced-floor-tile-chunk';
    instances.userData.debugRenderKind = 'tile';
    instances.userData.groundSurface = {
      id: 'generated-stone-walkable-floor',
      type: 'stone-tile',
      walkable: true,
      renderOffset: 0.018
    };
    instances.castShadow = false;
    instances.receiveShadow = true;
    const matrix = new THREE.Matrix4();
    for (let index = 0; index < cells.length; index++) {
      const cell = cells[index];
      matrix.makeTranslation(worldX(cell,cellSize), 0.125, worldZ(cell,cellSize));
      instances.setMatrixAt(index, matrix);
    }
    instances.instanceMatrix.needsUpdate = true;
    instances.computeBoundingSphere();
    instances.computeBoundingBox();
    floorBounds.union(new THREE.Box3().setFromObject(instances));
    root.add(instances);
  }

  // The underlay is positioned relative to the generated floor mesh bounds,
  // rather than assuming a fixed world elevation for the walkable tiles.
  const cellBounds=map.walkableCells.reduce((bounds,cell)=>({
    minX:Math.min(bounds.minX,cell.x),
    maxX:Math.max(bounds.maxX,cell.x),
    minZ:Math.min(bounds.minZ,cell.z),
    maxZ:Math.max(bounds.maxZ,cell.z)
  }),{
    minX:Number.POSITIVE_INFINITY,
    maxX:Number.NEGATIVE_INFINITY,
    minZ:Number.POSITIVE_INFINITY,
    maxZ:Number.NEGATIVE_INFINITY
  });
  const minX=cellBounds.minX*cellSize,maxX=cellBounds.maxX*cellSize;
  const minZ=cellBounds.minZ*cellSize,maxZ=cellBounds.maxZ*cellSize;
  const groundWidth=maxX-minX+64,groundDepth=maxZ-minZ+64;
  const biome=options.biome??'shattered-reach';
  const groundTexture=biome==='shattered-reach'?createShatteredReachGroundTexture(seed):createHollowMarchGroundTexture();
  if(groundTexture)groundTexture.repeat.set(Math.max(1,groundWidth/16),Math.max(1,groundDepth/16));
  const ground=new THREE.Mesh(new THREE.PlaneGeometry(groundWidth,groundDepth),new THREE.MeshStandardMaterial({
    map:groundTexture,color:biome==='hollow-march'?'#b4c49a':groundTexture?'#ffffff':'#303d42',roughness:1,metalness:0
  }));
  ground.name=biome==='shattered-reach'?'shattered-reach-ground-underlay':'hollow-march-ground-underlay';
  ground.userData.debugRenderKind='terrain';
  ground.userData.groundSurface = {
    id: 'biome-ground-underlay',
    type: biome,
    walkable: false,
    supportsPlacement: true,
    renderOffset: 0.018
  };
  ground.rotation.x=-Math.PI/2;
  const underlayClearance=floorGeometry.parameters.height*0.72;
  ground.position.set((minX+maxX)/2,floorBounds.min.y-underlayClearance,(minZ+maxZ)/2);
  ground.receiveShadow=true;ground.castShadow=false;root.add(ground);
  const groundSurfaces=new GroundSurfaceSystem(root);

  // Layer 2: walls are derived exclusively from exposed tile edges.
  // If the neighboring tile is walkable, no wall is allowed on that edge.
  const directions:Array<[number,number]>=[[1,0],[-1,0],[0,1],[0,-1]];
  const wallEdges:Array<{cell:GridCell;dx:number;dz:number}>=[];
  for(const cell of map.walkableCells){
    for(const [dx,dz] of directions){
      if(isWalkable(walkable,cell.x+dx,cell.z+dz))continue;
      const entryDirection = {
        x: map.entrance.x - map.mainPath[1].x,
        z: map.entrance.z - map.mainPath[1].z
      };
      const exitPrevious = map.mainPath[map.mainPath.length - 2];
      const exitDirection = {
        x: map.exit.x - exitPrevious.x,
        z: map.exit.z - exitPrevious.z
      };
      const isEntryOpening =
        cell.x === map.entrance.x + entryDirection.x * 2 &&
        cell.z === map.entrance.z + entryDirection.z * 2 &&
        dx === entryDirection.x && dz === entryDirection.z;
      const isExitOpening =
        cell.x === map.exit.x + exitDirection.x * 2 &&
        cell.z === map.exit.z + exitDirection.z * 2 &&
        dx === exitDirection.x && dz === exitDirection.z;
      if(isEntryOpening||isExitOpening)continue;
      wallEdges.push({cell,dx,dz});
    }
  }
  addWallRuns(root,collision,wallEdges,cellSize,seed,groundSurfaces);

  // Braziers remain attached only to straight corridor wall edges.
  const roomSet=new Set(map.roomCells.map(cell=>cellKey(cell.x,cell.z)));
  const corridorSet=new Set(map.corridorCells.map(cell=>cellKey(cell.x,cell.z)));
  const wallEdgeCounts=new Map<string,number>();
  for(const edge of wallEdges){
    const k=cellKey(edge.cell.x,edge.cell.z);
    wallEdgeCounts.set(k,(wallEdgeCounts.get(k)??0)+1);
  }
  const brazierCells=new Set<string>();
  for(const edge of wallEdges){
    const k=cellKey(edge.cell.x,edge.cell.z);
    if(!corridorSet.has(k)||roomSet.has(k)||brazierCells.has(k)||wallEdgeCounts.get(k)!==1||rand()>0.055)continue;
    const centerX=worldX(edge.cell,cellSize),centerZ=worldZ(edge.cell,cellSize);
    const bx=centerX+edge.dx*(cellSize/2-1.05);
    const bz=centerZ+edge.dz*(cellSize/2-1.05);
    const brazier=createBrazier();
    const surface=groundSurfaces.sampleAt(bx,bz,undefined,false);
    if(!surface)throw new Error('Corridor brazier does not overlap a registered ground surface.');
    GroundSurfaceSystem.placeObject(brazier,surface);
    brazier.position.addScaledVector(surface.normal,surface.renderOffset);
    root.add(brazier);
    collision.addSolidRect(bx,bz,0.85,0.85,'inside-corridor-brazier');
    brazierCells.add(k);
  }

  // Keep only the entrance and exit landmark decorations. Other landmark
  // architecture (altars, storehouses, ruins) stays disabled until those
  // individual models are ready to render reliably.
  const assetPlacements:EnvironmentAssetPlacement[]=[];
  for(const landmark of map.landmarks){
    const x=worldX(landmark.cell,cellSize),z=worldZ(landmark.cell,cellSize);
    if(landmark.kind==='entry'){
      const next = map.mainPath[1];
      const outwardX = map.entrance.x - next.x;
      const outwardZ = map.entrance.z - next.z;
      const tangentX = -outwardZ;
      const tangentZ = outwardX;
      const doorway=createDoorway();
      doorway.traverse(object => { if (object instanceof THREE.Mesh) object.userData.mergeStaticArchitecture = true; });
      const doorwayX=x+outwardX*2.5*cellSize;
      const doorwayZ=z+outwardZ*2.5*cellSize;
      const doorwaySurface=groundSurfaces.sampleAt(doorwayX,doorwayZ,undefined,false);
      if(!doorwaySurface)throw new Error('Entrance doorway does not overlap a registered ground surface.');
      GroundSurfaceSystem.placeObject(doorway,doorwaySurface,Math.atan2(-outwardX,outwardZ));
      doorway.position.addScaledVector(doorwaySurface.normal,doorwaySurface.renderOffset);
      root.add(doorway);
      collision.addSolidRect(
        doorway.position.x+tangentX*1.5,doorway.position.z+tangentZ*1.5,
        0.8,1,'entry-doorway-post'
      );
      collision.addSolidRect(
        doorway.position.x-tangentX*1.5,doorway.position.z-tangentZ*1.5,
        0.8,1,'entry-doorway-post'
      );
    } else if(landmark.kind==='sanctum'){
      addExitPortal(root,x,z,groundSurfaces);
    }
  }

  // Wilderness props are placed outside walkable tiles and kept in the
  // existing frustum-streamed asset pipeline (trees, rocks, bushes/shrubs).
  const minCellX=Math.min(...map.walkableCells.map(cell=>cell.x));
  const maxCellX=Math.max(...map.walkableCells.map(cell=>cell.x));
  const minCellZ=Math.min(...map.walkableCells.map(cell=>cell.z));
  const maxCellZ=Math.max(...map.walkableCells.map(cell=>cell.z));
  assetPlacements.push(...createAssetPlacements(seed,walkable,minCellX,maxCellX,minCellZ,maxCellZ,cellSize));
  // Per-asset circular collision profiles are registered by GameScene even while visuals stream in/out.

  const nodeMap=new Map<string,{id:string;x:number;z:number;route:'main'|'branch';landmark?:LandmarkKind}>();
  const addNode=(cell:GridCell,route:'main'|'branch')=>{
    const k=cellKey(cell.x,cell.z);
    let node=nodeMap.get(k);
    if(!node){node={id:`node-${nodeMap.size}`,x:worldX(cell,cellSize),z:worldZ(cell,cellSize),route};nodeMap.set(k,node);}
    else if(route==='main')node.route='main';
    return node.id;
  };
  for(const cell of map.mainPath)addNode(cell,'main');
  for(const path of map.branchPaths)for(const cell of path)addNode(cell,'branch');
  const mainNodeIds=new Set(map.mainPath.map(cell=>cellKey(cell.x,cell.z)));
  for(const landmark of map.landmarks){
    const node=nodeMap.get(cellKey(landmark.cell.x,landmark.cell.z));
    if(node)node.landmark=landmark.kind;
  }
  const connections:Array<{id:string;from:string;to:string;route:'main'|'branch';width:number}>=[];
  const connectionKeys=new Set<string>();
  const addConnections=(path:GridCell[],route:'main'|'branch')=>{
    for(let i=1;i<path.length;i++){
      const from=addNode(path[i-1],route),to=addNode(path[i],route);
      const key=[from,to].sort().join('|');
      if(connectionKeys.has(key))continue;
      connectionKeys.add(key);
      connections.push({id:`connection-${connections.length}`,from,to,route:route==='main'?'main':(mainNodeIds.has(cellKey(path[i-1].x,path[i-1].z))&&mainNodeIds.has(cellKey(path[i].x,path[i].z))?'main':'branch'),width:cellSize*(map.corridorRadius*2+1)});
    }
  };
  addConnections(map.mainPath,'main');
  for(const path of map.branchPaths)addConnections(path,'branch');
  // Merge static wall and doorway meshes by material within spatial chunks.
  // Dynamic props and streamed assets stay separate.
  mergeStaticArchitecture(root);

  const nodes=[...nodeMap.values()];
  const definition:LevelDefinition={
    formatVersion:1,id:`procedural-${seed}`,name:`Echo Realm ${seed}`,seed,units:'meters',
    entryNodeId:addNode(map.entrance,'main'),exitNodeId:addNode(map.exit,'main'),
    nodes,connections,assets:assetPlacements.map(asset=>({...asset})),
    collision:collision.toLevelCollisionData()
  };
  const validationErrors=validateLevelDefinition(definition);
  if(validationErrors.length)throw new Error(`Invalid generated level: ${validationErrors.join('; ')}`);



  return {
    group:root,seed,pathCount:connections.length,branchCount:map.branchPaths.length,groundSurfaces,
    landmarkCount:map.landmarks.length,entrance:new THREE.Vector3(worldX(map.entrance,cellSize),0,worldZ(map.entrance,cellSize)),
    entryForward:new THREE.Vector3(map.mainPath[1].x-map.entrance.x,0,map.mainPath[1].z-map.entrance.z).normalize(),
    exit:new THREE.Vector3(worldX(map.exit,cellSize),0,worldZ(map.exit,cellSize)),
    mainRouteLength:(map.mainPath.length-1)*cellSize,collision,assetPlacements,definition
  };
}
