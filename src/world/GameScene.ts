import * as THREE from 'three';
import { generateWorld } from './WorldGenerator';
import { CollisionWorld } from './CollisionWorld';
import { createStylizedAsset, type StylizedAssetKey } from './environment/StylizedAssets';
import { createAssetLibraryWorld } from './environment/AssetLibrary';

export class GameScene {
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.OrthographicCamera;
  private frame = 0;
  private resizeObserver: ResizeObserver;
  private zoom = 1;
  private readonly cameraTarget = new THREE.Vector3(0, 1.2, 0);
  private readonly heldKeys = new Set<string>();
  private readonly virtualStick = new THREE.Vector2();
  private lastFrameTime = 0;
  private readonly host: HTMLElement;
  private worldGroup: THREE.Group | null = null;
  private collisionWorld: CollisionWorld | null = null;
  private realmIndex = 0;
  private readonly realmSeeds = [1101, 2202] as const;

  constructor(host: HTMLElement, private readonly onAssetStatus: (message: string) => void = () => undefined) {
    this.host = host;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#111a22');
    this.scene.fog = new THREE.Fog('#111a22', 42, 100);
    const aspect = Math.max(host.clientWidth, 1) / Math.max(host.clientHeight, 1);
    this.camera = new THREE.OrthographicCamera(-15 * aspect, 15 * aspect, 15, -15, 0.1, 180);
    this.camera.position.set(22, 25, 22);
    this.camera.lookAt(this.cameraTarget);

    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(host.clientWidth, host.clientHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    host.appendChild(this.renderer.domElement);

    this.buildWorld();
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(host);
    this.bindControls();
    this.animate(performance.now());
  }

  private buildWorld() {
    const grid = new THREE.GridHelper(240, 120, '#8b9a98', '#526267');
    grid.position.y = -0.16;
    const gridMaterials = Array.isArray(grid.material) ? grid.material : [grid.material];
    gridMaterials.forEach(material => {
      material.transparent = true;
      material.opacity = 0.07;
    });
    this.scene.add(grid);

    this.scene.add(new THREE.HemisphereLight('#e1edf0', '#263238', 2.0));
    const key = new THREE.DirectionalLight('#fff0d8', 3.0);
    key.position.set(-15, 26, 13);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    key.shadow.camera.left = -30;
    key.shadow.camera.right = 30;
    key.shadow.camera.top = 30;
    key.shadow.camera.bottom = -30;
    key.shadow.bias = -0.0002;
    this.scene.add(key);

    const fill = new THREE.DirectionalLight('#91b9c5', 0.85);
    fill.position.set(14, 12, -18);
    this.scene.add(fill);

    this.buildRealm(0);
  }

  private buildRealm(index: number) {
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
    const world = generateWorld({ seed: this.realmSeeds[index] });
    this.worldGroup = world.group;
    this.collisionWorld = world.collision;
    this.scene.add(world.group);
    void this.mountRealmAssets(world.group, world.assetPlacements, world.collision);
    console.info('[Echo Realms] Generated exploration map', {
      realm: index + 1, seed: world.seed, paths: world.pathCount,
      branches: world.branchCount, landmarks: world.landmarkCount,
      mainRouteLength: world.mainRouteLength,
      entrance: world.entrance.toArray(), exit: world.exit.toArray()
    });
  }

  /**
   * Build generated environment placements from the lightweight native asset library.
   * Geometry and small painterly CanvasTextures are created locally; no large downloads
   * or per-instance network requests are required.
   */
  private mountRealmAssets(
    target: THREE.Group,
    placements: Array<{ key: StylizedAssetKey; x: number; z: number; height: number; rotation: number }>,
    collision: CollisionWorld
  ) {
    const total=placements.length;
    let mounted=0;
    for(let index=0;index<total;index++) {
      const placement=placements[index];
      try {
        const model=createStylizedAsset(placement.key);
        model.scale.setScalar(1);
        model.updateMatrixWorld(true);
        const sourceBounds=new THREE.Box3().setFromObject(model);
        const sourceSize=sourceBounds.getSize(new THREE.Vector3());
        if(sourceBounds.isEmpty() || sourceSize.y<0.0001) throw new Error('Generated asset has invalid geometry bounds.');
        const scale=placement.height/sourceSize.y;
        model.scale.setScalar(scale);
        model.rotation.y=placement.rotation;
        model.updateMatrixWorld(true);
        const rotatedBounds=new THREE.Box3().setFromObject(model);
        const rotatedCenter=rotatedBounds.getCenter(new THREE.Vector3());
        model.position.set(
          placement.x-rotatedCenter.x,
          -rotatedBounds.min.y,
          placement.z-rotatedCenter.z
        );
        model.traverse(object=>{
          if(object instanceof THREE.Mesh) {
            object.castShadow=true;
            object.receiveShadow=true;
          }
        });
        model.updateMatrixWorld(true);
        const bounds=new THREE.Box3().setFromObject(model);
        const size=bounds.getSize(new THREE.Vector3());
        target.add(model);
        collision.addSolidRect(
          placement.x,placement.z,
          Math.max(size.x,0.8),Math.max(size.z,0.8),
          `stylized-${placement.key}-${index}`
        );
        mounted++;
      } catch(error) {
        console.error(`[Echo Realms] Failed to build stylized asset "${placement.key}".`,error);
      }
    }
    this.onAssetStatus(`Environment assets: ${mounted}/${total} built · local geometry`);
    console.info('[Echo Realms] Stylized environment asset build complete',{total,mounted});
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
    window.addEventListener('keydown', this.keyDown);
    window.addEventListener('keyup', this.keyUp);
    window.addEventListener('blur', this.clearKeys);
  }

  private keyDown = (event: KeyboardEvent) => {
    const key = event.key.toLowerCase();
    if (['w', 'a', 's', 'd'].includes(key)) {
      event.preventDefault();
      this.heldKeys.add(key);
    }
  };

  private keyUp = (event: KeyboardEvent) => {
    this.heldKeys.delete(event.key.toLowerCase());
  };

  private clearKeys = () => this.heldKeys.clear();

  setVirtualJoystick(x: number, y: number) {
    this.virtualStick.set(THREE.MathUtils.clamp(x, -1, 1), THREE.MathUtils.clamp(y, -1, 1));
  }

  private updatePan(deltaSeconds: number) {
    if (!this.heldKeys.size && this.virtualStick.lengthSq() < 0.0001) return;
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

  /** Adjust camera zoom from mouse wheel or touch controls. */
  adjustZoom(direction: number) {
    if (!Number.isFinite(direction) || direction === 0) return;
    const step = direction > 0 ? 1.18 : 1 / 1.18;
    this.zoom = THREE.MathUtils.clamp(this.zoom * step, 0.55, 2.4);
    this.updateFrustum();
  }

  /** Restore the default view for the active realm. */
  resetZoom() {
    this.zoom = this.realmIndex === 2 ? 0.56 : 1;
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
    this.updatePan(deltaSeconds);
    this.renderer.render(this.scene, this.camera);
  };

  dispose() {
    cancelAnimationFrame(this.frame);
    this.resizeObserver.disconnect();
    const canvas = this.renderer.domElement;
    canvas.removeEventListener('wheel', this.wheel);
    window.removeEventListener('keydown', this.keyDown);
    window.removeEventListener('keyup', this.keyUp);
    window.removeEventListener('blur', this.clearKeys);
    this.heldKeys.clear();
    this.virtualStick.set(0, 0);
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
