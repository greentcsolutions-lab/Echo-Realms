import * as THREE from 'three';

/**
 * Echo Realms modular stone architecture kit.
 * Units are meters. Y is vertical; X/Z form the ground plane.
 * Standard module footprint: 4 x 4 m.
 */
export type StoneKitMaterials = {
  floor: THREE.MeshStandardMaterial;
  floorInset: THREE.MeshStandardMaterial;
  wall: THREE.MeshStandardMaterial;
  wallLight: THREE.MeshStandardMaterial;
  trim: THREE.MeshStandardMaterial;
  shadow: THREE.MeshStandardMaterial;
  accent: THREE.MeshStandardMaterial;
};

function painterlyStoneTexture(seed: number, scale = 256) {
  const canvas = document.createElement('canvas');
  canvas.width = scale; canvas.height = scale;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  let state = seed >>> 0;
  const random = () => { state = (state * 1664525 + 1013904223) >>> 0; return state / 4294967296; };

  // Quiet, warm limestone base. Large blotches and strong speckle were removed:
  // the block geometry should define the masonry, not a noisy repeating bitmap.
  ctx.fillStyle = '#aaa99f';
  ctx.fillRect(0, 0, scale, scale);

  // Soft mineral clouds with very low contrast and broad, overlapping edges.
  for (let i = 0; i < 95; i++) {
    const light = random() > 0.48;
    const alpha = 0.012 + random() * 0.025;
    ctx.fillStyle = light
      ? `rgba(238,232,214,${alpha})`
      : `rgba(49,57,52,${alpha})`;
    const x = random() * scale;
    const y = random() * scale;
    const w = 12 + random() * 38;
    const h = 5 + random() * 20;
    ctx.beginPath();
    ctx.ellipse(x, y, w, h, (random() - 0.5) * 0.35, 0, Math.PI * 2);
    ctx.fill();
  }

  // Sparse horizontal sediment lines add a subtle cut-stone grain at close range.
  for (let i = 0; i < 16; i++) {
    const y = random() * scale;
    ctx.strokeStyle = random() > 0.5
      ? 'rgba(239,231,210,0.045)'
      : 'rgba(53,61,57,0.035)';
    ctx.lineWidth = 1 + random() * 1.5;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(scale * 0.28, y - 2, scale * 0.68, y + 2, scale, y + (random() - 0.5) * 3);
    ctx.stroke();
  }

  // Fine grain is intentionally sparse so mobile mipmaps stay calm at distance.
  for (let i = 0; i < 420; i++) {
    const alpha = 0.012 + random() * 0.025;
    ctx.fillStyle = random() > 0.5
      ? `rgba(245,239,220,${alpha})`
      : `rgba(35,43,40,${alpha})`;
    const size = 1 + random() * 1.2;
    ctx.fillRect(random() * scale, random() * scale, size, size);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  // Stronger anisotropic filtering keeps the stone grain stable at grazing camera angles.
  texture.anisotropy = 16;
  texture.generateMipmaps = true;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  return texture;
}

/** Quiet stone pavers: low-contrast joints and restrained surface variation. */
function subtlePaverTexture(size = 512) {
  const canvas = document.createElement('canvas');
  canvas.width = size; canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  let state = 731;
  const random = () => { state = (state * 1664525 + 1013904223) >>> 0; return state / 4294967296; };
  const mortar = '#626967';
  ctx.fillStyle = mortar;
  ctx.fillRect(0, 0, size, size);

  const gap = 5;
  const half = size / 2;
  const tones = ['#777e7b', '#7b827f', '#747b78', '#79807d'];
  for (let row = 0; row < 2; row++) {
    for (let col = 0; col < 2; col++) {
      const x = col * half + gap;
      const y = row * half + gap;
      const w = half - gap * 2;
      const h = half - gap * 2;
      ctx.fillStyle = tones[(row * 2 + col) % tones.length];
      ctx.fillRect(x, y, w, h);

      // Very soft edge definition; avoid bright bevels or hard contrast.
      ctx.strokeStyle = 'rgba(35,42,40,0.16)';
      ctx.lineWidth = 2;
      ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);

      // Sparse, broad mineral mottling at only a few percent opacity.
      for (let i = 0; i < 18; i++) {
        const px = x + 12 + random() * (w - 24);
        const py = y + 12 + random() * (h - 24);
        ctx.fillStyle = i % 2 === 0
          ? 'rgba(220,224,216,0.035)'
          : 'rgba(28,35,33,0.035)';
        ctx.beginPath();
        ctx.ellipse(px, py, 12 + random() * 34, 7 + random() * 20,
          random() * Math.PI, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.anisotropy = 8;
  texture.generateMipmaps = true;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  return texture;
}

export function createStoneKitMaterials(): StoneKitMaterials {
  const make = (color: string, roughness = 0.9, seed = 1) =>
    new THREE.MeshStandardMaterial({ color, map: painterlyStoneTexture(seed), roughness, metalness: 0.015 });
  return {
    // Keep every walkable architecture surface a consistent, untextured gray.
    // Sharing one material avoids texture-coordinate and mipmap differences on transition pieces.
    floor: new THREE.MeshStandardMaterial({ color: '#858b89', roughness: 0.99, metalness: 0 }),
    floorInset: new THREE.MeshStandardMaterial({ color: '#858b89', roughness: 0.99, metalness: 0 }),
    wall: make('#b9b7a9', 0.97, 303),
    wallLight: make('#cbc5b3', 0.96, 404),
    trim: make('#777d73', 0.99, 505),
    shadow: make('#343b38', 1, 606),
    accent: make('#ad8050', 0.9, 707),
  };
}

function mesh(geometry: THREE.BufferGeometry, material: THREE.Material, x=0, y=0, z=0) {
  const m = new THREE.Mesh(geometry, material);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

function block(group: THREE.Group, material: THREE.Material, x:number, y:number, z:number, w:number, h:number, d:number) {
  group.add(mesh(new THREE.BoxGeometry(w,h,d), material, x,y,z));
}

/** 4 x 4 m floor module. All tile variants intentionally use one plain floor surface. */
export function createFloorTile(_variant: 'plain'|'inset'|'cross' = 'plain', mats=createStoneKitMaterials()) {
  const g = new THREE.Group();
  g.name = 'floor-tile';
  block(g,mats.floor,0,0.125,0,4,0.25,4);
  return g;
}

/** 4 m long, 4 m high straight wall, 0.5 m thick. */
export function createWallSegment(variant: 'straight'|'endcap'|'damaged' = 'straight', mats=createStoneKitMaterials()) {
  const g = new THREE.Group();
  g.name = `wall-${variant}`;
  block(g,mats.wall,0,2,0,4,4,0.5);
  block(g,mats.trim,0,0.22,0,4.04,0.44,0.58);
  block(g,mats.wallLight,0,3.82,0,4.08,0.36,0.62);
  if (variant === 'endcap') {
    block(g,mats.trim,-1.78,2,0,0.44,4.05,0.64);
  }
  if (variant === 'damaged') {
    // Broken crown and a visible dark fracture band; geometry stays outside the floor lane.
    block(g,mats.shadow,0.65,3.63,0,1.45,0.28,0.56);
    block(g,mats.wallLight,-1.15,3.72,0,1.5,0.42,0.58);
    block(g,mats.trim,0.05,2.15,0.28,0.12,1.8,0.08);
  }
  return g;
}

export function createWallCorner(mats=createStoneKitMaterials()) {
  const g = new THREE.Group();
  g.name = 'wall-corner-90';
  const a=createWallSegment('straight',mats);
  const b=createWallSegment('straight',mats);
  a.position.set(0,0,0);
  b.rotation.y=Math.PI/2;
  b.position.set(-1.75,0,1.75);
  g.add(a,b);
  return g;
}

/** 1 x 1 m structural pillar, 4 m high. */
export function createPillar(variant: 'square'|'fluted' = 'square', mats=createStoneKitMaterials()) {
  const g = new THREE.Group();
  g.name = `pillar-${variant}`;
  block(g,mats.trim,0,0.2,0,1.25,0.4,1.25);
  block(g,mats.wall,0,2.2,0,1,3.6,1);
  block(g,mats.wallLight,0,4.08,0,1.35,0.32,1.35);
  if (variant === 'fluted') {
    for (const [x,z] of [[-.34,-.34],[.34,-.34],[-.34,.34],[.34,.34]]) {
      block(g,mats.trim,x,2.2,z,0.1,3.2,0.1);
    }
  }
  return g;
}

/** Door frame with 2.5 m clear width and 3 m clear height. */
export function createDoorway(mats=createStoneKitMaterials()) {
  const g = new THREE.Group();
  g.name = 'doorway-2.5m-clear';
  block(g,mats.wall,-1.5,2,0,1,4,0.7);
  block(g,mats.wall,1.5,2,0,1,4,0.7);
  block(g,mats.wallLight,0,3.55,0,4,0.9,0.82);
  block(g,mats.trim,0,3.05,0,2.5,0.12,0.9);
  block(g,mats.accent,-1.5,2,0.39,0.12,3.0,0.06);
  block(g,mats.accent,1.5,2,0.39,0.12,3.0,0.06);
  return g;
}

/** Broad, readable arch assembled from voussoir-like blocks around a clear opening. */
export function createArch(mats=createStoneKitMaterials()) {
  const g = new THREE.Group();
  g.name = 'arch-2.5m-clear';
  block(g,mats.wall,-1.55,1.5,0,0.9,3,0.75);
  block(g,mats.wall,1.55,1.5,0,0.9,3,0.75);
  block(g,mats.wallLight,0,3.35,0,4,0.65,0.82);
  block(g,mats.trim,0,3.02,0,2.55,0.12,0.88);
  // Keystone gives the opening a strong central silhouette from the isometric camera.
  block(g,mats.accent,0,3.42,0.43,0.42,0.72,0.12);
  return g;
}

/** 3 m clear width stair flight; 0.2 m risers and 0.35 m treads. */
export function createStairFlight(steps=10, mats=createStoneKitMaterials()) {
  const g = new THREE.Group();
  g.name = `stairs-${steps}-risers`;
  const width=3, rise=0.2, tread=0.35;
  for(let i=0;i<steps;i++) {
    const h=(i+1)*rise;
    const step=mesh(new THREE.BoxGeometry(width,h,tread),mats.wall,0,h/2,-i*tread-tread/2);
    g.add(step);
    block(g,mats.wallLight,0,h+0.025,-i*tread-tread/2,width,0.05,tread);
  }
  return g;
}

export function createLanding(mats=createStoneKitMaterials()) {
  const g=new THREE.Group();
  g.name='stair-landing-3m';
  block(g,mats.floor,0,0.125,0,3,0.25,3);
  block(g,mats.trim,0,0.27,-1.42,2.8,0.04,0.12);
  return g;
}

/** A compact kit preview used to validate silhouettes and material contrast in-engine. */
export function createArchitectureKitPreview() {
  const root=new THREE.Group();
  root.name='phase-2.2-modular-architecture-preview';
  const mats=createStoneKitMaterials();
  const floorA=createFloorTile('plain',mats); floorA.position.set(-4,0,4); root.add(floorA);
  const floorB=createFloorTile('inset',mats); floorB.position.set(0,0,4); root.add(floorB);
  const floorC=createFloorTile('cross',mats); floorC.position.set(4,0,4); root.add(floorC);
  const wall=createWallSegment('straight',mats); wall.position.set(-4,0,-1.5); root.add(wall);
  const damaged=createWallSegment('damaged',mats); damaged.position.set(0,0,-1.5); root.add(damaged);
  const endcap=createWallSegment('endcap',mats); endcap.position.set(4,0,-1.5); root.add(endcap);
  const pillar=createPillar('square',mats); pillar.position.set(-6.5,0,-8); root.add(pillar);
  const fluted=createPillar('fluted',mats); fluted.position.set(-4.5,0,-8); root.add(fluted);
  const doorway=createDoorway(mats); doorway.position.set(-1,0,-8); root.add(doorway);
  const arch=createArch(mats); arch.position.set(3.5,0,-8); root.add(arch);
  const stairs=createStairFlight(10,mats); stairs.position.set(7,0,1); root.add(stairs);
  const landing=createLanding(mats); landing.position.set(7,2, -3.0); root.add(landing);
  return root;
}
