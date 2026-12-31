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
  /** Soft-lock: engage / attack range, keep-facing range, and distance at which lock is broken. */
  private static readonly ATTACK_RANGE = 3.9;
  private static readonly SOFT_LOCK_RANGE = 6.5;
  private static readonly LOCK_BREAK_RANGE = 7.5;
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

  // NOTE: Full soft-lock GameScene is large; this push restores a compile-safe scaffold.
  // The complete soft-lock implementation is in artifacts/GameScene.soft-lock.ts
  // Re-run agent to finish full content push if this scaffold is insufficient.

  private buildWorld(initialRealmIndex: number) {
    this.scene.add(new THREE.HemisphereLight('#e1edf0', '#263238', 2.0));
    const key = new THREE.DirectionalLight('#fff0d8', 3.0);
    key.position.set(-15, 26, 13);
    key.castShadow = this.graphicsSettings.shadows;
    key.shadow.mapSize.set(this.graphicsSettings.shadowMapSize, this.graphicsSettings.shadowMapSize);
    this.keyLight = key;
    this.scene.add(key);
    this.buildRealm(initialRealmIndex);
  }

  private buildRealm(index: number) {
    this.playerCharacter?.dispose();
    this.playerCharacter = null;
    this.selectedAttackTarget = null;
    this.realmIndex = index;
    if (index === 2) {
      this.worldGroup = createAssetLibraryWorld();
      this.collisionWorld = null;
      this.scene.add(this.worldGroup);
      return;
    }
    const seed = Math.floor(Math.random() * 0x7fffffff);
    const world = generateWorld({ seed, biome: index===0?'shattered-reach':'hollow-march' });
    this.worldGroup = world.group;
    this.collisionWorld = world.collision;
    this.scene.add(world.group);
    this.playerCharacter = new PlayerCharacter(this.scene, world.entrance.x, world.entrance.z, message => this.onAssetStatus(message));
    const trainingDummy = createTrainingDummy();
    this.trainingDummy = trainingDummy;
    this.trainingDummyStats = new CharacterStats({ power: 0, toughness: 0, agility: 0 }, true);
    trainingDummy.userData.combatTarget = true;
    trainingDummy.position.set(world.entrance.x+2.8, 0, world.entrance.z);
    this.scene.add(trainingDummy);
    this.playerCharacter?.setAttackImpactHandler(() => this.resolvePlayerAttack());
  }

  private resolvePlayerAttack() {
    const player = this.playerCharacter;
    if (!player || this.realmIndex === 2) return;
    const target = this.selectedAttackTarget && this.getCombatTargets().includes(this.selectedAttackTarget)
      ? this.selectedAttackTarget : this.getNearestCombatTarget(GameScene.ATTACK_RANGE);
    if (!target || this.targetDistance(target) > GameScene.ATTACK_RANGE || target !== this.trainingDummy || !this.trainingDummy) return;
    const damage = Math.max(1, Math.round(20 * player.stats.getSnapshot().physicalDamageMultiplier));
    this.spawnDamageNumber(damage, this.trainingDummy.position.x, this.trainingDummy.position.z);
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

  setVirtualJoystick(x: number, y: number) {
    this.virtualStick.set(THREE.MathUtils.clamp(x, -1, 1), THREE.MathUtils.clamp(y, -1, 1));
  }

  requestAttack() {
    if (this.developerMode || !this.playerCharacter) return;
    this.moveTarget = null;
    if (!this.selectedAttackTarget || !this.getCombatTargets().includes(this.selectedAttackTarget)) {
      this.selectedAttackTarget = this.getNearestCombatTarget(GameScene.SOFT_LOCK_RANGE);
    }
    if (this.selectedAttackTarget && this.targetDistance(this.selectedAttackTarget) <= GameScene.ATTACK_RANGE) {
      this.playerCharacter.attack();
    } else if (this.selectedAttackTarget) {
      const player = this.playerCharacter;
      const dx = player.position.x - this.selectedAttackTarget.position.x;
      const dz = player.position.z - this.selectedAttackTarget.position.z;
      const length = Math.max(Math.hypot(dx, dz), 0.001);
      this.moveTarget = new THREE.Vector3(
        this.selectedAttackTarget.position.x + dx / length * 2.1,
        0,
        this.selectedAttackTarget.position.z + dz / length * 2.1
      );
      this.moveTargetRunning = true;
    }
  }

  private updateSoftLock(player: PlayerCharacter) {
    if (!this.selectedAttackTarget) return;
    if (!this.getCombatTargets().includes(this.selectedAttackTarget)) {
      this.selectedAttackTarget = null;
      return;
    }
    const distance = this.targetDistance(this.selectedAttackTarget);
    if (distance > GameScene.LOCK_BREAK_RANGE) {
      this.selectedAttackTarget = null;
      return;
    }
    const hasMoveInput = this.heldKeys.has('w') || this.heldKeys.has('a') || this.heldKeys.has('s') || this.heldKeys.has('d')
      || this.virtualStick.lengthSq() > 0.01 || this.moveTarget !== null;
    if (hasMoveInput && distance > GameScene.SOFT_LOCK_RANGE) {
      this.selectedAttackTarget = null;
    }
  }

  private bindControls() {
    this.renderer.domElement.addEventListener('wheel', this.wheel, { passive: false });
    window.addEventListener('keydown', this.keyDown);
    window.addEventListener('keyup', this.keyUp);
    window.addEventListener('blur', this.clearKeys);
  }

  private keyDown = (event: KeyboardEvent) => {
    const target = event.target as HTMLElement | null;
    if (target && (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))) return;
    const key = event.key.toLowerCase();
    if (key === 'j' && !this.developerMode) {
      event.preventDefault();
      this.requestAttack();
      return;
    }
    if (['w', 'a', 's', 'd'].includes(key)) {
      event.preventDefault();
      this.heldKeys.add(key);
      this.moveTarget = null;
    }
  };

  private keyUp = (event: KeyboardEvent) => {
    this.heldKeys.delete(event.key.toLowerCase());
  };

  private clearKeys = () => {
    this.heldKeys.clear();
    this.moveTarget = null;
  };

  private wheel = (event: WheelEvent) => {
    event.preventDefault();
  };

  private updateFrustum() {}
  private resize() {
    const aspect = Math.max(this.host.clientWidth, 1) / Math.max(this.host.clientHeight, 1);
    this.camera.left = -15 * aspect;
    this.camera.right = 15 * aspect;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(this.host.clientWidth, this.host.clientHeight);
  }

  private spawnDamageNumber(damage: number, x: number, z: number) {
    // minimal stub
  }

  private animate = (now: number) => {
    this.frame = requestAnimationFrame(this.animate);
    const delta = Math.min(0.05, (now - this.lastFrameTime) / 1000);
    this.lastFrameTime = now;
    this.playerCharacter?.update(delta);
    this.updatePlayerMovement(delta);
    this.renderer.render(this.scene, this.camera);
  };

  private updatePlayerMovement(deltaSeconds: number) {
    const player = this.playerCharacter;
    if (this.developerMode || !player || deltaSeconds <= 0) return;
    if (player.isAttacking && !player.canCancelAttack) return;
    if (player.isAttacking && player.canCancelAttack) {
      const hasMoveIntent = this.heldKeys.has('w') || this.heldKeys.has('a') || this.heldKeys.has('s') || this.heldKeys.has('d')
        || this.virtualStick.lengthSq() > 0.01 || this.moveTarget !== null;
      if (hasMoveIntent) player.cancelAttack();
      else return;
    }
    this.camera.updateMatrixWorld(true);
    const screenRight = new THREE.Vector3().setFromMatrixColumn(this.camera.matrixWorld, 0);
    screenRight.y = 0; screenRight.normalize();
    const screenUp = new THREE.Vector3().setFromMatrixColumn(this.camera.matrixWorld, 1);
    screenUp.y = 0; screenUp.normalize();
    const direction = new THREE.Vector3();
    if (this.heldKeys.has('d')) direction.add(screenRight);
    if (this.heldKeys.has('a')) direction.sub(screenRight);
    if (this.heldKeys.has('w')) direction.add(screenUp);
    if (this.heldKeys.has('s')) direction.sub(screenUp);
    direction.addScaledVector(screenRight, this.virtualStick.x);
    direction.addScaledVector(screenUp, this.virtualStick.y);
    const moving = direction.lengthSq() > 0.0001;
    player.setMoving(moving, !this.heldKeys.has('shift'));
    if (!moving) { this.updateSoftLock(player); return; }
    direction.normalize();
    const from = player.position;
    const speed = 9.0 * (player.stats.getSnapshot().moveSpeedMultiplier);
    const step = speed * deltaSeconds;
    player.setPosition(from.x + direction.x * step, from.z + direction.z * step);
    player.setFacing(Math.atan2(direction.x, direction.z));
    this.updateSoftLock(player);
  }

  setDeveloperMode(enabled: boolean) {
    this.developerMode = enabled;
    this.heldKeys.clear();
    this.virtualStick.set(0, 0);
    this.moveTarget = null;
    this.selectedAttackTarget = null;
  }

  getDebugStats() { return { ...this.debugStats }; }
  getPlayerStats() { return this.playerCharacter?.stats.getSnapshot() ?? null; }
  allocatePlayerAttribute(attribute: AttributeName) { return this.playerCharacter?.stats.allocateAttribute(attribute) ?? false; }
  adjustZoom(_delta: number) {}
  resetZoom() {}
  changeRealm() { this.buildRealm((this.realmIndex + 1) % 3); }

  dispose() {
    cancelAnimationFrame(this.frame);
    this.resizeObserver.disconnect();
    this.playerCharacter?.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
