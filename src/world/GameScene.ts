import * as THREE from 'three';
import { generateWorld } from './WorldGenerator';
import { CollisionWorld } from './CollisionWorld';
import { createStylizedAsset, createTrainingDummy, type StylizedAssetKey } from './environment/StylizedAssets';
import { createAssetLibraryWorld } from './environment/AssetLibrary';
import { PlayerCharacter } from './player/PlayerCharacter';
import { CharacterStats, type AttributeName, type CharacterStatsSnapshot } from './combat/CharacterStats';

export type GraphicsSettings = {
  pixelRatio: number;
  antialias: boolean;
  shadows: boolean;
  shadowMapSize: 512 | 1024 | 2048;
  shadowType: 'basic' | 'pcf' | 'soft';
  toneMapping: 'none' | 'linear' | 'aces';
  exposure: number;
  fog: boolean;
  renderDistance: number;
  textureFiltering: 1 | 4 | 8 | 16;
};

export const DEFAULT_GRAPHICS_SETTINGS: GraphicsSettings = {
  pixelRatio: 1,
  antialias: false,
  shadows: true,
  shadowMapSize: 1024,
  shadowType: 'soft',
  toneMapping: 'aces',
  exposure: 1.12,
  fog: true,
  renderDistance: 100,
  textureFiltering: 4
};

export class GameScene {
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.OrthographicCamera;
  private frame = 0;
  private resizeObserver: ResizeObserver;
  private zoom = 1;
  private developerMode = true;
  private readonly cameraTarget = new THREE.Vector3(0, 1.2, 0);
  private readonly heldKeys = new Set<string>();
  private readonly virtualStick = new THREE.Vector2();
  private readonly raycaster = new THREE.Raycaster();
  private readonly pointerNdc = new THREE.Vector2();
  private moveTarget: THREE.Vector3 | null = null;
  private moveTargetRunning = true;
  private lastFrameTime = 0;
  private fps = 0;
  private lastStatsUpdate = 0;
  private debugStats = { fps: 0, renderedTiles: 0, renderedFloors: 0, terrainPlanes: 0, visibleDecorations: 0, totalDecorations: 0, drawCalls: 0, triangles: 0 };
  private readonly host: HTMLElement;
  private keyLight: THREE.DirectionalLight | null = null;
  private graphicsSettings: GraphicsSettings;
  private worldGroup: THREE.Group | null = null;
  private collisionWorld: CollisionWorld | null = null;
  private playerCharacter: PlayerCharacter | null = null;
  private trainingDummyStats: CharacterStats | null = null;
  private trainingDummy: THREE.Group | null = null;
  private selectedAttackTarget: THREE.Object3D | null = null;
  private dummyFlashRemaining = 0;
  private dummyOriginalMaterials: Array<{ mesh: THREE.Mesh; material: THREE.Material | THREE.Material[] }> = [];
  private readonly floatingDamageNumbers: Array<{ sprite: THREE.Sprite; age: number; duration: number; baseX: number }> = [];
  private realmIndex = 1;
  private realmAssetPlacements: Array<{ key: StylizedAssetKey; x: number; z: number; height: number; rotation: number }> = [];
  private readonly activeRealmAssets = new Map<number, THREE.Group>();
  private readonly assetFrustum = new THREE.Frustum();
  private readonly assetProjectionView = new THREE.Matrix4();
  private readonly assetLoadMargin = 12;
  private readonly assetCreateBudget = 4;
  private lastVisibleAssetCount = -1;
  // Visibility checks and sorting are intentionally throttled; running them every RAF
  // adds CPU work even when the camera and visible world have not changed.
  private lastAssetStreamTime = 0;

  constructor(host: HTMLElement, private readonly onAssetStatus: (message: string) => void = () => undefined, initialRealmIndex = 1, graphicsSettings: GraphicsSettings = DEFAULT_GRAPHICS_SETTINGS) {
    this.host = host;
    this.graphicsSettings = { ...graphicsSettings };
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#111a22');
    this.scene.fog = this.graphicsSettings.fog ? new THREE.Fog('#111a22', 42, this.graphicsSettings.renderDistance) : null;
    const aspect = Math.max(host.clientWidth, 1) / Math.max(host.clientHeight, 1);
    this.camera = new THREE.OrthographicCamera(-15 * aspect, 15 * aspect, 15, -15, 0.1, 180);
    this.camera.position.set(22, 25, 22);
    this.camera.lookAt(this.cameraTarget);

    this.renderer = this.createRenderer();
    host.appendChild(this.renderer.domElement);

    this.buildWorld(initialRealmIndex);
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(host);
    this.bindControls();
    this.animate(performance.now());
  }

  private createRenderer() {
    const renderer = new THREE.WebGLRenderer({ antialias: this.graphicsSettings.antialias, alpha: false, powerPreference: 'low-power' });
    renderer.setPixelRatio(Math.min(this.graphicsSettings.pixelRatio, Math.max(window.devicePixelRatio, 1)));
    renderer.setSize(this.host.clientWidth, this.host.clientHeight);
    renderer.shadowMap.enabled = this.graphicsSettings.shadows;
    renderer.shadowMap.type = this.graphicsSettings.shadowType === 'basic'
      ? THREE.BasicShadowMap
      : this.graphicsSettings.shadowType === 'pcf' ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = this.graphicsSettings.toneMapping === 'none'
      ? THREE.NoToneMapping
      : this.graphicsSettings.toneMapping === 'linear' ? THREE.LinearToneMapping : THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = this.graphicsSettings.exposure;
    return renderer;
  }

  /** Apply player graphics preferences immediately; antialiasing recreates the WebGL context. */
  applyGraphicsSettings(settings: GraphicsSettings) {
    const recreateContext = settings.antialias !== this.graphicsSettings.antialias;
    this.graphicsSettings = { ...settings };
    if (recreateContext) {
      const oldCanvas = this.renderer.domElement;
      oldCanvas.removeEventListener('wheel', this.wheel);
      const nextRenderer = this.createRenderer();
      this.host.replaceChild(nextRenderer.domElement, oldCanvas);
      this.renderer.dispose();
      this.renderer = nextRenderer;
      this.renderer.domElement.addEventListener('wheel', this.wheel, { passive: false });
    } else {
      this.renderer.setPixelRatio(Math.min(settings.pixelRatio, Math.max(window.devicePixelRatio, 1)));
      this.renderer.setSize(this.host.clientWidth, this.host.clientHeight);
      this.renderer.shadowMap.enabled = settings.shadows;
      this.renderer.shadowMap.type = settings.shadowType === 'basic'
        ? THREE.BasicShadowMap : settings.shadowType === 'pcf' ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
      this.renderer.toneMapping = settings.toneMapping === 'none'
        ? THREE.NoToneMapping : settings.toneMapping === 'linear' ? THREE.LinearToneMapping : THREE.ACESFilmicToneMapping;
      this.renderer.toneMappingExposure = settings.exposure;
    }
    if (this.keyLight) {
      this.keyLight.castShadow = settings.shadows;
      if (this.keyLight.shadow.mapSize.x !== settings.shadowMapSize || this.keyLight.shadow.mapSize.y !== settings.shadowMapSize) {
        this.keyLight.shadow.map?.dispose();
        this.keyLight.shadow.map = null;
        this.keyLight.shadow.mapSize.set(settings.shadowMapSize, settings.shadowMapSize);
      }
      this.keyLight.shadow.needsUpdate = true;
    }
    this.scene.fog = settings.fog ? new THREE.Fog('#111a22', 42, settings.renderDistance) : null;
    const anisotropy = Math.min(settings.textureFiltering, this.renderer.capabilities.getMaxAnisotropy());
    this.scene.traverse(object => {
      if (!(object instanceof THREE.Mesh)) return;
      const materials = Array.isArray(object.material) ? object.material : [object.material];
      for (const material of materials) {
        const map = (material as THREE.MeshStandardMaterial).map;
        if (map && map.anisotropy !== anisotropy) { map.anisotropy = anisotropy; map.needsUpdate = true; }
      }
    });
    this.updateFrustum();
  }

  private buildWorld(initialRealmIndex: number) {
    this.scene.add(new THREE.HemisphereLight('#e1edf0', '#263238', 2.0));
    const key = new THREE.DirectionalLight('#fff0d8', 3.0);
    key.position.set(-15, 26, 13);
    key.castShadow = this.graphicsSettings.shadows;
    key.shadow.mapSize.set(this.graphicsSettings.shadowMapSize, this.graphicsSettings.shadowMapSize);
    this.keyLight = key;
    key.shadow.camera.left = -30;
    key.shadow.camera.right = 30;
    key.shadow.camera.top = 30;
    key.shadow.camera.bottom = -30;
    key.shadow.bias = -0.0002;
    this.scene.add(key);

    const fill = new THREE.DirectionalLight('#91b9c5', 0.85);
    fill.position.set(14, 12, -18);
    this.scene.add(fill);

    this.buildRealm(initialRealmIndex);
  }

  private buildRealm(index: number) {
    if (this.trainingDummy) {
      this.scene.remove(this.trainingDummy);
      this.trainingDummy.traverse(object => {
        if (!(object instanceof THREE.Mesh)) return;
        object.geometry.dispose();
        const materials = Array.isArray(object.material) ? object.material : [object.material];
        materials.forEach(material => material.dispose());
      });
    }
    this.playerCharacter?.dispose();
    this.playerCharacter = null;
    this.trainingDummyStats = null;
    this.trainingDummy = null;
    this.selectedAttackTarget = null;
    this.dummyFlashRemaining = 0;
    this.dummyOriginalMaterials = [];
    for (const entry of this.floatingDamageNumbers) { entry.sprite.material.map?.dispose(); entry.sprite.material.dispose(); entry.sprite.removeFromParent(); }
    this.floatingDamageNumbers.length = 0;
    this.realmAssetPlacements = [];
    this.activeRealmAssets.clear();
    this.lastVisibleAssetCount = -1;
    if (this.worldGroup) {
      this.scene.remove(this.worldGroup);
      this.worldGroup.traverse(object => {
        if (object instanceof THREE.Mesh) {
          if (object.userData.assetManaged) return;
          object.geometry.dispose();
          if (!object.userData.sharedAssetMaterial) {
            const materials = Array.isArray(object.material) ? object.material : [object.material];
            materials.forEach(material => material.dispose());
          }
        } else if (object instanceof THREE.Sprite) {
          object.material.map?.dispose();
          object.material.dispose();
        }
      });
    }
    this.realmIndex = index;
    if (index === 2) {
      this.worldGroup = createAssetLibraryWorld();
      this.collisionWorld = null;
      this.scene.add(this.worldGroup);
      this.cameraTarget.set(0, 1.2, 0);
      this.zoom = 0.56;
      this.camera.position.set(22, 25, 22);
      this.camera.position.sub(new THREE.Vector3(0, 1.2, 0));
      this.camera.position.add(this.cameraTarget);
      this.camera.lookAt(this.cameraTarget);
      this.updateFrustum();
      this.onAssetStatus('Asset library: live runtime models · browse with WASD / touch stick');
      return;
    }
    this.zoom = 1;
    this.updateFrustum();
    this.cameraTarget.set(0, 1.2, 0);
    this.camera.position.set(22, 25, 22);
    this.camera.lookAt(this.cameraTarget);
    // A fresh seed is generated for every realm entry, including re-entering the same realm.
    const seed = Math.floor(Math.random() * 0x7fffffff);
    const world = generateWorld({ seed, biome: index===0?'shattered-reach':'hollow-march' });
    this.worldGroup = world.group;
    this.collisionWorld = world.collision;
    // Start the first view at the player spawn so the newly loaded character is visible immediately.
    this.cameraTarget.set(world.entrance.x, 1.2, world.entrance.z);
    this.camera.position.set(world.entrance.x + 22, 25, world.entrance.z + 22);
    this.camera.lookAt(this.cameraTarget);
    this.scene.add(world.group);
    this.mountRealmAssets(world.group, world.assetPlacements, world.collision);
    this.playerCharacter = new PlayerCharacter(
      this.scene,
      world.entrance.x,
      world.entrance.z,
      message => this.onAssetStatus(message)
    );
    // Keep a visible practice target close to the entrance for upcoming combat work.
    const trainingDummy=createTrainingDummy();
    this.trainingDummy = trainingDummy;
    this.trainingDummyStats = new CharacterStats({ power: 0, toughness: 0, agility: 0 }, true);
    trainingDummy.userData.characterStats = this.trainingDummyStats;
    trainingDummy.userData.characterName = 'Training Dummy';
    trainingDummy.userData.combatTarget = true;
    trainingDummy.userData.infiniteHealth = true;
    trainingDummy.userData.armor = 0;
    trainingDummy.userData.evadeChance = 0;
    trainingDummy.traverse(object => {
      if (!(object instanceof THREE.Mesh)) return;
      const original = object.material;
      this.dummyOriginalMaterials.push({ mesh: object, material: original });
      object.material = Array.isArray(original) ? original.map(material => material.clone()) : original.clone();
    });
    this.playerCharacter?.setAttackImpactHandler(() => this.resolvePlayerAttack());
    trainingDummy.position.set(world.entrance.x+2.8,0,world.entrance.z);
    this.scene.add(trainingDummy);
    // Reserve the dummy's footprint in the same collision world used by player movement.
    world.collision.addProfile({ id:'training-dummy', x:trainingDummy.position.x, z:trainingDummy.position.z, shape:{type:'rect',width:1.35,depth:1.0}, behavior:'solid' });
    this.updateDebugStats(performance.now());
    console.info('[Echo Realms] Generated exploration map', {
      realm: index + 1, seed: world.seed, paths: world.pathCount,
      branches: world.branchCount, landmarks: world.landmarkCount,
      mainRouteLength: world.mainRouteLength,
      entrance: world.entrance.toArray(), exit: world.exit.toArray()
    });
  }

  /**
   * Keep placement/collision data resident, but only instantiate the visual model
   * when its bounds enter the camera frustum plus a small pre-load margin.
   */
  private mountRealmAssets(
    target: THREE.Group,
    placements: Array<{ key: StylizedAssetKey; x: number; z: number; height: number; rotation: number }>,
    collision: CollisionWorld
  ) {
    this.realmAssetPlacements = placements;
    // Collision is registered independently of visual residency, so unloading a
    // distant model never changes navigation or lets the player walk through it.
    for (let index=0; index<placements.length; index++) {
      const placement=placements[index];
      const footprint = placement.key==='treeOak' ? 0.62
        : placement.key==='treePine' ? 0.52
        : placement.key==='rockSmall' ? 1.0
        : placement.key==='bush' ? 0.96
        : placement.key==='stump' ? 0.72
        : 1.22;
      const diameter=Math.max(0.8,placement.height*footprint);
      collision.addProfile({ id:`stylized-${placement.key}-${index}`, x:placement.x, z:placement.z, shape:{type:'circle',radius:diameter/2}, behavior:'solid' });
    }
    this.onAssetStatus(`Environment assets: 0/${placements.length} active · visibility streaming`);
    this.streamRealmAssets(target);
  }

  /** Build one visual model on demand. Shared cached materials remain module-owned. */
  private createRealmAsset(
    target: THREE.Group,
    placement: { key: StylizedAssetKey; x: number; z: number; height: number; rotation: number },
    index: number
  ) {
    const model=createStylizedAsset(placement.key);
    model.scale.setScalar(1);
    model.updateMatrixWorld(true);
    const sourceBounds=new THREE.Box3().setFromObject(model);
    const sourceSize=sourceBounds.getSize(new THREE.Vector3());
    if(sourceBounds.isEmpty() || sourceSize.y<0.0001) {
      model.traverse(object=>{ if(object instanceof THREE.Mesh) object.geometry.dispose(); });
      throw new Error('Generated asset has invalid geometry bounds.');
    }
    model.scale.setScalar(placement.height/sourceSize.y);
    model.rotation.y=placement.rotation;
    model.updateMatrixWorld(true);
    const bounds=new THREE.Box3().setFromObject(model);
    const center=bounds.getCenter(new THREE.Vector3());
    model.position.set(placement.x-center.x,-bounds.min.y,placement.z-center.z);
    model.traverse(object=>{
      if(object instanceof THREE.Mesh) {
        object.castShadow=true;
        object.receiveShadow=true;
        object.frustumCulled=true;
      }
    });
    model.userData.realmAssetIndex=index;
    target.add(model);
    return model;
  }

  /** Dispose only per-instance geometry; cached materials/textures are shared. */
  private releaseRealmAsset(model: THREE.Group) {
    model.removeFromParent();
    model.traverse(object=>{
      if(object instanceof THREE.Mesh) object.geometry.dispose();
    });
  }

  /**
   * Stream a small number of visible models per frame. The expanded frustum
   * prevents pop-in; placements and collision remain resident while visuals unload.
   */
  private streamRealmAssets(target=this.worldGroup) {
    if(!target || !this.realmAssetPlacements.length) return;
    this.camera.updateMatrixWorld(true);
    this.assetProjectionView.multiplyMatrices(this.camera.projectionMatrix,this.camera.matrixWorldInverse);
    this.assetFrustum.setFromProjectionMatrix(this.assetProjectionView);
    for(const plane of this.assetFrustum.planes) plane.constant+=this.assetLoadMargin;

    const visible:Array<{index:number;distance:number}>=[];
    for(let index=0;index<this.realmAssetPlacements.length;index++) {
      const placement=this.realmAssetPlacements[index];
      const radius=Math.max(1.6,placement.height*0.72);
      const sphere=new THREE.Sphere(
        new THREE.Vector3(placement.x,placement.height*0.5,placement.z),
        radius
      );
      const inLoadArea=this.assetFrustum.intersectsSphere(sphere);
      const active=this.activeRealmAssets.get(index);
      if(inLoadArea) {
        if(!active) {
          const dx=placement.x-this.cameraTarget.x;
          const dz=placement.z-this.cameraTarget.z;
          visible.push({index,distance:dx*dx+dz*dz});
        }
      } else if(active) {
        this.releaseRealmAsset(active);
        this.activeRealmAssets.delete(index);
      }
    }

    visible.sort((a,b)=>a.distance-b.distance);
    for(const candidate of visible.slice(0,this.assetCreateBudget)) {
      const placement=this.realmAssetPlacements[candidate.index];
      try {
        const model=this.createRealmAsset(target,placement,candidate.index);
        this.activeRealmAssets.set(candidate.index,model);
      } catch(error) {
        console.error(`[Echo Realms] Failed to stream asset "${placement.key}" (#${candidate.index}).`,error);
      }
    }
    if(this.activeRealmAssets.size!==this.lastVisibleAssetCount) {
      this.lastVisibleAssetCount=this.activeRealmAssets.size;
      this.onAssetStatus(`Environment assets: ${this.activeRealmAssets.size}/${this.realmAssetPlacements.length} visible · streamed on demand`);
    }
  }

  /** Read-only performance and visibility counters for the developer HUD. */
  getDebugStats() {
    return { ...this.debugStats };
  }

  private updateDebugStats(time: number) {
    if (time - this.lastStatsUpdate < 250) return;
    this.lastStatsUpdate = time;
    this.camera.updateMatrixWorld(true);
    const frustum = new THREE.Frustum();
    const projectionView = new THREE.Matrix4().multiplyMatrices(this.camera.projectionMatrix, this.camera.matrixWorldInverse);
    frustum.setFromProjectionMatrix(projectionView);
    let renderedTiles = 0;
    let renderedFloors = 0;
    let terrainPlanes = 0;
    if (this.worldGroup) {
      this.worldGroup.updateMatrixWorld(true);
      this.worldGroup.traverse(object => {
        if (!object.visible) return;
        const kind = object.userData.debugRenderKind;
        if (kind !== 'tile' && kind !== 'floor' && kind !== 'terrain') return;
        if (kind === 'tile') {
          // InstancedMesh is submitted as a whole when its chunk bounds intersect
          // the frustum; count the full chunk rather than testing each instance.
          if (object instanceof THREE.InstancedMesh) {
            if (!object.boundingSphere) object.computeBoundingSphere();
            if (object.boundingSphere) {
              const sphere = object.boundingSphere.clone().applyMatrix4(object.matrixWorld);
              if (frustum.intersectsSphere(sphere)) {
                renderedTiles += object.count;
                renderedFloors += object.count;
              }
            }
            return;
          }
          const bounds = new THREE.Box3().setFromObject(object);
          if (!bounds.isEmpty() && frustum.intersectsBox(bounds)) renderedTiles++;
          return;
        }
        if (!(object instanceof THREE.Mesh)) return;
        if (!object.geometry.boundingSphere) object.geometry.computeBoundingSphere();
        const sphere = object.geometry.boundingSphere?.clone();
        if (!sphere) return;
        sphere.applyMatrix4(object.matrixWorld);
        if (!frustum.intersectsSphere(sphere)) return;
        if (kind === 'floor') renderedFloors++;
        else terrainPlanes++;
      });
    }
    this.debugStats = {
      fps: this.fps,
      renderedTiles,
      renderedFloors,
      terrainPlanes,
      visibleDecorations: this.activeRealmAssets.size,
      totalDecorations: this.realmAssetPlacements.length,
      drawCalls: this.renderer.info.render.calls,
      triangles: this.renderer.info.render.triangles
    };
  }

  /** Current player combat sheet, exposed to the UI without exposing mutable internals. */
  getPlayerStats(): CharacterStatsSnapshot | null {
    return this.playerCharacter?.stats.getSnapshot() ?? null;
  }

  /** Training dummy uses the same stat model as the player and future enemies. */
  getTrainingDummyStats(): CharacterStatsSnapshot | null {
    return this.trainingDummyStats?.getSnapshot() ?? null;
  }

  allocatePlayerAttribute(attribute: AttributeName) {
    return this.playerCharacter?.stats.allocateAttribute(attribute) ?? false;
  }

  awardPlayerExperience(amount: number) {
    return this.playerCharacter?.stats.awardExperience(amount) ?? 0;
  }

  private getCombatTargets(): THREE.Object3D[] {
    if (this.realmIndex === 2 || !this.trainingDummy) return [];
    return [this.trainingDummy].filter(target => target.userData.combatTarget === true);
  }

  private getNearestCombatTarget(maxDistance = Number.POSITIVE_INFINITY) {
    const player = this.playerCharacter;
    if (!player) return null;
    let nearest: THREE.Object3D | null = null;
    let nearestDistance = maxDistance;
    for (const target of this.getCombatTargets()) {
      const distance = Math.hypot(target.position.x - player.position.x, target.position.z - player.position.z);
      if (distance < nearestDistance) { nearest = target; nearestDistance = distance; }
    }
    return nearest;
  }

  private targetDistance(target: THREE.Object3D) {
    const player = this.playerCharacter;
    return player ? Math.hypot(target.position.x - player.position.x, target.position.z - player.position.z) : Number.POSITIVE_INFINITY;
  }

  private resolvePlayerAttack() {
    const player = this.playerCharacter;
    if (!player || this.realmIndex === 2) return;
    const target = this.selectedAttackTarget && this.getCombatTargets().includes(this.selectedAttackTarget)
      ? this.selectedAttackTarget : this.getNearestCombatTarget(3.9);
    if (!target || this.targetDistance(target) > 3.9 || target !== this.trainingDummy || !this.trainingDummy) return;
    const dummy = this.trainingDummy;
    const damage = Math.max(1, Math.round(20 * player.stats.getSnapshot().physicalDamageMultiplier));
    this.flashTrainingDummy();
    this.spawnDamageNumber(damage, dummy.position.x, dummy.position.z);
  }

  /** Turn toward a nearby combatant, with a selected mouse target taking priority. */
  private updateTargetLockOn() {
    const player = this.playerCharacter;
    if (!player || this.developerMode || player.isAttacking) return;
    const target = this.selectedAttackTarget && this.getCombatTargets().includes(this.selectedAttackTarget)
      ? this.selectedAttackTarget : this.getNearestCombatTarget(5.5);
    if (!target || this.targetDistance(target) > 5.5) return;
    const dx = target.position.x - player.position.x, dz = target.position.z - player.position.z;
    if (dx * dx + dz * dz < 0.0001) return;
    const desired = Math.atan2(dx, dz);
    const current = player.getFacing();
    const difference = Math.atan2(Math.sin(desired - current), Math.cos(desired - current));
    player.setFacing(current + difference * 0.22);
  }

  private flashTrainingDummy() {
    if (!this.trainingDummy) return;
    this.dummyFlashRemaining = 0.11;
    for (const entry of this.dummyOriginalMaterials) {
      const materials = Array.isArray(entry.mesh.material) ? entry.mesh.material : [entry.mesh.material];
      for (const material of materials) {
        if (material instanceof THREE.MeshStandardMaterial) {
          material.color.set('#ffffff'); material.emissive.set('#ffffff'); material.emissiveIntensity = 1.6;
        } else if (material instanceof THREE.MeshBasicMaterial) material.color.set('#ffffff');
        material.needsUpdate = true;
      }
    }
  }

  private restoreTrainingDummyMaterials() {
    for (const entry of this.dummyOriginalMaterials) {
      const current = Array.isArray(entry.mesh.material) ? entry.mesh.material : [entry.mesh.material];
      const original = Array.isArray(entry.material) ? entry.material : [entry.material];
      current.forEach((material, index) => {
        const source = original[index];
        if (material instanceof THREE.MeshStandardMaterial && source instanceof THREE.MeshStandardMaterial) {
          material.color.copy(source.color); material.emissive.copy(source.emissive);
          material.emissiveIntensity = source.emissiveIntensity; material.needsUpdate = true;
        } else if (material instanceof THREE.MeshBasicMaterial && source instanceof THREE.MeshBasicMaterial) {
          material.color.copy(source.color); material.needsUpdate = true;
        }
      });
    }
  }

  private spawnDamageNumber(damage: number, x: number, z: number) {
    const canvas = document.createElement('canvas'); canvas.width = 256; canvas.height = 128;
    const context = canvas.getContext('2d'); if (!context) return;
    context.font = 'bold 54px Arial'; context.textAlign = 'center'; context.textBaseline = 'middle';
    context.lineWidth = 8; context.strokeStyle = 'rgba(20,13,10,0.9)'; context.strokeText(String(damage), 128, 64);
    context.fillStyle = '#fff1c9'; context.shadowColor = '#f3a64b'; context.shadowBlur = 12;
    context.fillText(String(damage), 128, 64);
    const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
    const material = new THREE.SpriteMaterial({ map: texture, transparent: true, depthTest: false, depthWrite: false });
    const sprite = new THREE.Sprite(material); sprite.position.set(x, 2.85, z);
    sprite.scale.set(1.15, 0.58, 1); sprite.renderOrder = 20; this.scene.add(sprite);
    this.floatingDamageNumbers.push({ sprite, age: 0, duration: 1.05, baseX: x });
  }

  private updateCombatFeedback(deltaSeconds: number) {
    if (this.dummyFlashRemaining > 0) {
      this.dummyFlashRemaining = Math.max(0, this.dummyFlashRemaining - deltaSeconds);
      if (this.dummyFlashRemaining === 0) this.restoreTrainingDummyMaterials();
    }
    for (let i = this.floatingDamageNumbers.length - 1; i >= 0; i--) {
      const entry = this.floatingDamageNumbers[i]; entry.age += deltaSeconds;
      const t = Math.min(1, entry.age / entry.duration);
      const points = [{ x: 0, y: 0 }, { x: -0.34, y: 0.55 }, { x: 0.34, y: 0.12 }, { x: 0.68, y: 0.68 }];
      const scaled = t * (points.length - 1), segment = Math.min(points.length - 2, Math.floor(scaled));
      const local = scaled - segment, a = points[segment], b = points[segment + 1];
      const smooth = local * local * (3 - 2 * local);
      entry.sprite.position.x = entry.baseX + a.x + (b.x - a.x) * smooth;
      entry.sprite.position.y = 2.85 + a.y + (b.y - a.y) * smooth;
      const material = entry.sprite.material as THREE.SpriteMaterial; material.opacity = Math.max(0, 1 - t * t);
      if (t >= 1) {
        entry.sprite.removeFromParent(); material.map?.dispose(); material.dispose(); this.floatingDamageNumbers.splice(i, 1);
      }
    }
  }

  /** True when a player-sized footprint fits on generated walkable ground and avoids solids. */
  canPlayerOccupy(x: number, z: number, radius = 0.35) {
    return this.collisionWorld?.canOccupy(x, z, radius) ?? false;
  }

  /** Resolve a requested player move, allowing axis sliding along collision boundaries. */
  resolvePlayerMovement(fromX: number, fromZ: number, toX: number, toZ: number, radius = 0.35) {
    return this.collisionWorld?.move(fromX, fromZ, toX, toZ, radius) ?? { x: fromX, z: fromZ };
  }

  /** Cycle through the two exploration realms and the asset inspection library. */
  changeRealm() {
    this.buildRealm((this.realmIndex + 1) % 3);
  }

  private bindControls() {
    this.renderer.domElement.addEventListener('wheel', this.wheel, { passive: false });
    this.renderer.domElement.addEventListener('pointerdown', this.pointerDown);
    window.addEventListener('keydown', this.keyDown);
    window.addEventListener('keyup', this.keyUp);
    window.addEventListener('blur', this.clearKeys);
  }

  private keyDown = (event: KeyboardEvent) => {
    const target = event.target as HTMLElement | null;
    if (target && (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))) return;
    const key = event.key.toLowerCase();
    if (key === 'shift') {
      this.heldKeys.add('shift');
      return;
    }
    if (key === 'j' && !this.developerMode) {
      event.preventDefault();
      this.moveTarget = null;
      this.selectedAttackTarget = this.getNearestCombatTarget(3.9);
      if (this.selectedAttackTarget) this.playerCharacter?.attack();
      return;
    }
    if (['w', 'a', 's', 'd'].includes(key)) {
      event.preventDefault();
      this.heldKeys.add(key);
      this.moveTarget=null;
    }
  };

  private keyUp = (event: KeyboardEvent) => {
    this.heldKeys.delete(event.key.toLowerCase());
  };

  private clearKeys = () => {
    this.heldKeys.clear();
    this.moveTarget=null;
  };

  /** Shift-click walks to a ground point; ordinary click runs there. */
  private pointerDown = (event: PointerEvent) => {
    if(this.developerMode||!this.playerCharacter||event.button!==0)return;
    const rect=this.renderer.domElement.getBoundingClientRect();
    this.pointerNdc.set(
      ((event.clientX-rect.left)/rect.width)*2-1,
      -((event.clientY-rect.top)/rect.height)*2+1
    );
    this.raycaster.setFromCamera(this.pointerNdc,this.camera);
    const targetHits = this.raycaster.intersectObjects(this.getCombatTargets(), true);
    const clickedHit = targetHits[0];
    if (clickedHit) {
      let target: THREE.Object3D | null = clickedHit.object;
      while (target && target.userData.combatTarget !== true) target = target.parent;
      if (target) {
        this.selectedAttackTarget = target;
        this.heldKeys.clear();
        if (this.targetDistance(target) <= 3.9) {
          this.moveTarget = null;
          this.playerCharacter.attack();
        } else {
          const dx = this.playerCharacter.position.x - target.position.x;
          const dz = this.playerCharacter.position.z - target.position.z;
          const length = Math.max(Math.hypot(dx, dz), 0.001);
          this.moveTarget = new THREE.Vector3(target.position.x + dx / length * 2.1, 0, target.position.z + dz / length * 2.1);
          this.moveTargetRunning = !event.shiftKey;
        }
        return;
      }
    }
    this.selectedAttackTarget = null;
    const ground=new THREE.Plane(new THREE.Vector3(0,1,0),0);
    const point=new THREE.Vector3();
    if(!this.raycaster.ray.intersectPlane(ground,point))return;
    this.moveTarget=point;
    this.moveTargetRunning=!event.shiftKey;
    this.heldKeys.clear();
  };

  setDeveloperMode(enabled:boolean) {
    this.developerMode=enabled;
    this.clearKeys();
    this.virtualStick.set(0,0);
    this.moveTarget=null;
    this.selectedAttackTarget = null;
    // Playing Mode deliberately prevents zooming far enough out to lose the player.
    const minimumZoom=enabled?0.55:1.65;
    this.zoom=THREE.MathUtils.clamp(this.zoom,minimumZoom,5.0);
    this.updateFrustum();
  }

  setVirtualJoystick(x: number, y: number) {
    if(!this.developerMode) { this.virtualStick.set(0,0); return; }
    this.virtualStick.set(THREE.MathUtils.clamp(x, -1, 1), THREE.MathUtils.clamp(y, -1, 1));
  }

  private updatePan(deltaSeconds: number) {
    if (!this.developerMode || (!this.heldKeys.size && this.virtualStick.lengthSq() < 0.0001)) return;
    // Derive movement axes from the camera so WASD follows the screen,
    // not the world's X/Z grid. Project both camera axes onto the ground.
    this.camera.updateMatrixWorld();
    const screenRight = new THREE.Vector3().setFromMatrixColumn(this.camera.matrixWorld, 0);
    screenRight.y = 0;
    screenRight.normalize();
    const screenUp = new THREE.Vector3().setFromMatrixColumn(this.camera.matrixWorld, 1);
    screenUp.y = 0;
    screenUp.normalize();

    const direction = new THREE.Vector3();
    if (this.heldKeys.has('d')) direction.add(screenRight);
    if (this.heldKeys.has('a')) direction.sub(screenRight);
    if (this.heldKeys.has('w')) direction.add(screenUp);
    if (this.heldKeys.has('s')) direction.sub(screenUp);
    direction.addScaledVector(screenRight, this.virtualStick.x);
    direction.addScaledVector(screenUp, this.virtualStick.y);
    if (direction.lengthSq() === 0) return;
    const inputStrength = Math.min(direction.length(), 1);
    direction.normalize().multiplyScalar(24 * deltaSeconds * inputStrength / this.zoom);
    this.cameraTarget.add(direction);
    this.camera.position.add(direction);
    this.camera.lookAt(this.cameraTarget);
  }

  /** Move the Knight using screen-relative WASD input while Playing Mode is active. */
  private updatePlayerMovement(deltaSeconds: number) {
    const player = this.playerCharacter;
    if (this.developerMode || !player || deltaSeconds <= 0) return;
    if (player.isAttacking) return;

    this.camera.updateMatrixWorld(true);
    const screenRight = new THREE.Vector3().setFromMatrixColumn(this.camera.matrixWorld, 0);
    screenRight.y = 0;
    screenRight.normalize();
    const screenUp = new THREE.Vector3().setFromMatrixColumn(this.camera.matrixWorld, 1);
    screenUp.y = 0;
    screenUp.normalize();

    const direction = new THREE.Vector3();
    if (this.heldKeys.has('d')) direction.add(screenRight);
    if (this.heldKeys.has('a')) direction.sub(screenRight);
    if (this.heldKeys.has('w')) direction.add(screenUp);
    if (this.heldKeys.has('s')) direction.sub(screenUp);

    let clickMoving=false;
    let clickRunning=true;
    if(direction.lengthSq()<=0.0001&&this.moveTarget){
      const dx=this.moveTarget.x-player.position.x,dz=this.moveTarget.z-player.position.z;
      const distance=Math.hypot(dx,dz);
      if(distance>0.22){
        direction.set(dx,0,dz);
        clickMoving=true;
        clickRunning=this.moveTargetRunning;
      }else this.moveTarget=null;
    }
    const moving = direction.lengthSq() > 0.0001;
    const running=clickMoving?clickRunning:!this.heldKeys.has('shift');
    player.setMoving(moving,running);
    if (!moving) return;

    direction.normalize();
    const from = player.position;
    const environmentalEffects=this.collisionWorld?.getEffectsAt(from.x,from.z,0.38);
    const speed = (running ? 9.0 : 4.2) * (environmentalEffects?.speedMultiplier ?? 1) * (player.stats.getSnapshot().moveSpeedMultiplier);
    const stepDistance=speed*deltaSeconds;
    const destination = this.resolvePlayerMovement(
      from.x, from.z,
      from.x + direction.x * Math.min(stepDistance,clickMoving?Math.hypot(this.moveTarget!.x-from.x,this.moveTarget!.z-from.z):stepDistance),
      from.z + direction.z * Math.min(stepDistance,clickMoving?Math.hypot(this.moveTarget!.x-from.x,this.moveTarget!.z-from.z):stepDistance),
      0.38
    );
    const movedX = destination.x - from.x;
    const movedZ = destination.z - from.z;
    if (movedX * movedX + movedZ * movedZ > 0.000001) {
      player.setPosition(destination.x, destination.z);
      player.setFacing(Math.atan2(movedX, movedZ));
    } else {
      player.setMoving(false);
      if(clickMoving)this.moveTarget=null;
    }
    if(clickMoving&&this.moveTarget&&Math.hypot(this.moveTarget.x-player.position.x,this.moveTarget.z-player.position.z)<=0.22)this.moveTarget=null;
    if (this.selectedAttackTarget && !player.isAttacking && this.targetDistance(this.selectedAttackTarget) <= 3.9) {
      this.moveTarget = null;
      player.attack();
    }
  }

  /** Lock the camera target to the Knight in Playing Mode; preserve the isometric offset. */
  private updatePlayerCamera() {
    if (this.developerMode || !this.playerCharacter) return;
    const position = this.playerCharacter.position;
    const shiftX = position.x - this.cameraTarget.x;
    const shiftZ = position.z - this.cameraTarget.z;
    this.cameraTarget.set(position.x, this.cameraTarget.y, position.z);
    this.camera.position.x += shiftX;
    this.camera.position.z += shiftZ;
    this.camera.lookAt(this.cameraTarget);
  }

  /** Adjust camera zoom from mouse wheel or touch controls. */
  adjustZoom(direction: number) {
    if (!Number.isFinite(direction) || direction === 0) return;
    const step = direction > 0 ? 1.18 : 1 / 1.18;
    const minimumZoom=this.developerMode?0.55:1.65;
    this.zoom = THREE.MathUtils.clamp(this.zoom * step, minimumZoom, 5.0);
    this.updateFrustum();
  }

  /** Restore the default view for the active realm. */
  resetZoom() {
    this.zoom = this.realmIndex === 2 ? 0.56 : this.developerMode ? 1 : 2;
    this.updateFrustum();
  }

  private wheel = (event: WheelEvent) => {
    event.preventDefault();
    this.adjustZoom(Math.sign(event.deltaY));
  };

  private updateFrustum() {
    const aspect = Math.max(this.host.clientWidth, 1) / Math.max(this.host.clientHeight, 1);
    const halfHeight = 15 / this.zoom;
    this.camera.left = -halfHeight * aspect;
    this.camera.right = halfHeight * aspect;
    this.camera.top = halfHeight;
    this.camera.bottom = -halfHeight;
    this.camera.updateProjectionMatrix();
  }

  private resize() {
    const width = this.host.clientWidth;
    const height = this.host.clientHeight;
    if (!width || !height) return;
    this.renderer.setSize(width, height);
    this.updateFrustum();
  }

  private animate = (time: number) => {
    this.frame = requestAnimationFrame(this.animate);
    const deltaSeconds = this.lastFrameTime ? Math.min((time - this.lastFrameTime) / 1000, 0.05) : 0;
    this.lastFrameTime = time;
    if (deltaSeconds > 0) {
      const instantaneousFps = 1 / deltaSeconds;
      this.fps = this.fps ? this.fps * 0.85 + instantaneousFps * 0.15 : instantaneousFps;
    }
    this.updatePan(deltaSeconds);
    this.updatePlayerMovement(deltaSeconds);
    this.updateTargetLockOn();
    this.updatePlayerCamera();
    this.playerCharacter?.update(deltaSeconds);
    this.updateCombatFeedback(deltaSeconds);
    // Asset placement/frustum checks are much heavier than the final render. Run them
    // at 10 Hz instead of every animation frame; the load margin hides the interval.
    if(this.realmIndex!==2 && time-this.lastAssetStreamTime>=100) {
      this.lastAssetStreamTime=time;
      this.streamRealmAssets();
    }
    this.renderer.render(this.scene, this.camera);
    this.updateDebugStats(time);
  };

  dispose() {
    cancelAnimationFrame(this.frame);
    this.resizeObserver.disconnect();
    const canvas = this.renderer.domElement;
    canvas.removeEventListener('wheel', this.wheel);
    canvas.removeEventListener('pointerdown', this.pointerDown);
    window.removeEventListener('keydown', this.keyDown);
    window.removeEventListener('keyup', this.keyUp);
    window.removeEventListener('blur', this.clearKeys);
    this.heldKeys.clear();
    this.virtualStick.set(0, 0);
    this.playerCharacter?.dispose();
    this.playerCharacter = null;
    this.trainingDummy = null;
    for (const entry of this.floatingDamageNumbers) { entry.sprite.material.map?.dispose(); entry.sprite.material.dispose(); entry.sprite.removeFromParent(); }
    this.floatingDamageNumbers.length = 0;
    this.activeRealmAssets.clear();
    this.realmAssetPlacements = [];
    this.scene.traverse(object => {
      if (object instanceof THREE.Mesh) {
        if (object.userData.assetManaged) return;
        object.geometry.dispose();
        if (!object.userData.sharedAssetMaterial) {
          const materials = Array.isArray(object.material) ? object.material : [object.material];
          materials.forEach(material => material.dispose());
        }
      }
    });
    this.renderer.dispose();
    canvas.remove();
  }
}
