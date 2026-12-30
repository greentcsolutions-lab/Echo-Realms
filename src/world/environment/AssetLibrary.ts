import * as THREE from 'three';
import { createStylizedAsset, createStoneWallRun } from './StylizedAssets';
import {
  createFloorTile, createWallSegment, createPillar, createDoorway, createArch,
  createStairFlight, createLanding, createStoneKitMaterials
} from './ModularArchitecture';
import {
  createDeadTree, createBoulder, createShrub, createCrate, createBarrel,
  createBrazier, createFallenLog, createPropMaterials
} from './EnvironmentalProps';

type DisplayItem = { name: string; group: THREE.Group; scale?: number; category: string };

function makeLabel(name: string, category: string) {
  const canvas=document.createElement('canvas');
  canvas.width=512; canvas.height=128;
  const ctx=canvas.getContext('2d')!;
  ctx.fillStyle='#101a20'; ctx.fillRect(0,0,512,128);
  ctx.fillStyle='#c9a77d'; ctx.font='500 24px monospace'; ctx.textAlign='center';
  ctx.fillText(category.toUpperCase(),256,34);
  ctx.fillStyle='#f1e6d4'; ctx.font='bold 32px sans-serif';
  ctx.fillText(name,256,83);
  const texture=new THREE.CanvasTexture(canvas);
  texture.colorSpace=THREE.SRGBColorSpace;
  const sprite=new THREE.Sprite(new THREE.SpriteMaterial({map:texture,transparent:true,depthWrite:false}));
  sprite.scale.set(5.2,1.3,1);
  sprite.position.y=6.1;
  return sprite;
}

function makePlinth(materials: ReturnType<typeof createStoneKitMaterials>) {
  const base=new THREE.Group();
  const tile=createFloorTile('inset',materials);
  tile.scale.set(1.25,1,1.25);
  tile.position.y=0.02;
  base.add(tile);
  const edge=new THREE.Mesh(
    new THREE.BoxGeometry(4.9,0.12,4.9),
    new THREE.MeshStandardMaterial({color:'#34434a',roughness:0.95})
  );
  edge.position.y=-0.12;
  base.add(edge);
  return base;
}

/** A non-gameplay gallery of the currently implemented runtime asset families. */
export function createAssetLibraryWorld() {
  const root=new THREE.Group();
  root.name='echo-realms-asset-library';
  const stone=createStoneKitMaterials();
  const props=createPropMaterials();
  const items:DisplayItem[]=[
    {name:'Oak tree',category:'Nature',group:createStylizedAsset('treeOak')},
    {name:'Pine tree',category:'Nature',group:createStylizedAsset('treePine')},
    {name:'Large moss rock',category:'Nature',group:createStylizedAsset('rockLarge')},
    {name:'Small moss rock',category:'Nature',group:createStylizedAsset('rockSmall')},
    {name:'Bush',category:'Nature',group:createStylizedAsset('bush')},
    {name:'Tree stump',category:'Nature',group:createStylizedAsset('stump')},
    {name:'Cliff rock',category:'Nature',group:createStylizedAsset('cliffRock')},
    {name:'Floor plain',category:'Architecture',group:createFloorTile('plain',stone)},
    {name:'Floor inset',category:'Architecture',group:createFloorTile('inset',stone)},
    {name:'Floor cross',category:'Architecture',group:createFloorTile('cross',stone)},
    {name:'Wall straight',category:'Architecture',group:createWallSegment('straight',stone)},
    {name:'Wall damaged',category:'Architecture',group:createWallSegment('damaged',stone)},
    {name:'Wall endcap',category:'Architecture',group:createWallSegment('endcap',stone)},
    {name:'Square pillar',category:'Architecture',group:createPillar('square',stone)},
    {name:'Fluted pillar',category:'Architecture',group:createPillar('fluted',stone)},
    {name:'Doorway',category:'Architecture',group:createDoorway(stone)},
    {name:'Arch',category:'Architecture',group:createArch(stone)},
    {name:'Stair flight',category:'Architecture',group:createStairFlight(10,stone)},
    {name:'Landing',category:'Architecture',group:createLanding(stone)},
    {name:'Masonry wall run',category:'Architecture',group:createStoneWallRun(7,3.2,0.9,7341)},
    {name:'Dead tree',category:'Props',group:createDeadTree(props)},
    {name:'Large boulder',category:'Props',group:createBoulder('large',props)},
    {name:'Small boulder',category:'Props',group:createBoulder('small',props)},
    {name:'Shrub',category:'Props',group:createShrub(props)},
    {name:'Supply crate',category:'Props',group:createCrate(props)},
    {name:'Barrel',category:'Props',group:createBarrel(props)},
    {name:'Brazier',category:'Props',group:createBrazier(props)},
    {name:'Fallen log',category:'Props',group:createFallenLog(props)}
  ];
  const floor=new THREE.Mesh(
    new THREE.PlaneGeometry(54,62),
    new THREE.MeshStandardMaterial({color:'#29383a',roughness:1})
  );
  floor.rotation.x=-Math.PI/2; floor.position.y=-0.2; floor.receiveShadow=true; root.add(floor);
  const columns=5, spacing=9.5, startX=-(columns-1)*spacing/2, startZ=-25;
  items.forEach((item,index)=>{
    const col=index%columns, row=Math.floor(index/columns);
    const x=startX+col*spacing, z=startZ+row*spacing;
    const display=new THREE.Group();
    display.position.set(x,0,z);
    display.add(makePlinth(stone));
    const model=item.group;
    model.position.y=0.28;
    const box=new THREE.Box3().setFromObject(model);
    const size=box.getSize(new THREE.Vector3());
    const maxSize=Math.max(size.x,size.y,size.z);
    if(maxSize>0) model.scale.multiplyScalar(Math.min(1,4.8/maxSize));
    model.position.y=0.28;
    display.add(model);
    display.add(makeLabel(item.name,item.category));
    root.add(display);
  });
  // Large readable category markers at the back edge of each family.
  root.userData.assetCount=items.length;
  return root;
}
