import * as THREE from 'three';
import { generateWorld } from './WorldGenerator';
import { createTrainingDummy } from './environment/StylizedAssets';
import { createAssetLibraryWorld } from './environment/AssetLibrary';
import { PlayerCharacter } from './player/PlayerCharacter';
import { CharacterStats, type AttributeName, type ItemStatBonuses } from './combat/CharacterStats';
import type { CollisionWorld } from './CollisionWorld';
import { GroundSurfaceSystem } from './GroundSurfaceSystem';
import { SKILL_SLOT_BINDINGS, type SkillSlotIndex } from './combat/SkillSlots';
import { getSkillDefinition, type SkillAimInput } from './combat/SkillDefinitions';
import { DEFAULT_CONTROL_SETTINGS, type ControlSettings } from './input/ControlSettings';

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

type DummyMaterialSnapshot = {
  material: THREE.MeshStandardMaterial; color: THREE.Color;
  emissive: THREE.Color; emissiveIntensity: number;
};
type TrainingDummyHealthBar = {
  sprite: THREE.Sprite;
  canvas: HTMLCanvasElement;
  context: CanvasRenderingContext2D;
  texture: THREE.CanvasTexture;
  lastRatio: number;
};
type TrainingDummyVisualState = {
  materials: DummyMaterialSnapshot[];
  hitElapsed: number;
  baseRotation: THREE.Euler;
  baseGroundPosition: THREE.Vector3;
  groundNormal: THREE.Vector3;
  hitLift: number;
  healthBar: TrainingDummyHealthBar;
};

function getObjectLocalBounds(object: THREE.Object3D) {
  object.updateWorldMatrix(true, true);
  const worldBounds = new THREE.Box3().setFromObject(object);
  const inverseWorld = object.matrixWorld.clone().invert();
  const localBounds = new THREE.Box3();
  for (const x of [worldBounds.min.x, worldBounds.max.x]) {
    for (const y of [worldBounds.min.y, worldBounds.max.y]) {
      for (const z of [worldBounds.min.z, worldBounds.max.z]) {
        localBounds.expandByPoint(new THREE.Vector3(x, y, z).applyMatrix4(inverseWorld));
      }
    }
  }
  return localBounds;
}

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
  private developerMode = true;
  private readonly cameraTarget = new THREE.Vector3();
  private readonly cameraOffset = new THREE.Vector3(22, 23.8, 22);
  private zoomLevel = 1;
  private pinchStartDistance = 0;
  private pinchStartZoom = 1;
  private readonly heldKeys = new Set<string>();
  private readonly raycaster = new THREE.Raycaster();
  private readonly pointerNdc = new THREE.Vector2();
  private mouseMoveHeld = false;
  private mousePointerId: number | null = null;
  private mousePointerX = 0;
  private mousePointerY = 0;
  private readonly mouseSteerDirection = new THREE.Vector3();
  private readonly skillAimIndicator = new THREE.Group();
  private skillAimActive = false;
  private skillAimMode: 'mouse' | 'touch' | null = null;
  private skillAimDirection = 0;
  private skillAimPointerX = 0;
  private skillAimPointerY = 0;
  private skillAimPointerValid = false;
  private skillAimSkillId: string | null = null;
  private skillAimOriginX = 0;
  private skillAimOriginY = 0;
  private skillAimInput: SkillAimInput = 'none';
  private skillAimReleaseKey: string | null = null;
  /** Keeps WASD movement active until its key is released after a Cleave aim. */
  private skillAimKeyboardMovementActive = false;
  private controlSettings: ControlSettings;
  private readonly virtualStick = new THREE.Vector2();
  private virtualStickSuppressedUntilNeutral = false;
  private moveTarget: THREE.Vector3 | null = null;
  private moveWaypoints: THREE.Vector3[] = [];
  private lastFrameTime = 0;
  private lastInputEvent = '—';
  private lastInputEventAt = 0;
  private lastPointerEvent = '—';
  private lastPointerEventAt = 0;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private measuredMovementSpeed = 0;
  private lastMovementResetReason = '—';
  private debugStats = { fps: 0, renderedTiles: 0, renderedFloors: 0, terrainPlanes: 0, visibleDecorations: 0, totalDecorations: 0, drawCalls: 0, triangles: 0 };
  private readonly host: HTMLElement;
  private keyLight: THREE.DirectionalLight | null = null;
  private graphicsSettings: GraphicsSettings;
  private worldGroup: THREE.Group | null = null;
  private playerCharacter: PlayerCharacter | null = null;
  private readonly trainingDummies: THREE.Group[] = [];
  private readonly dummyVisualStates = new Map<THREE.Group, TrainingDummyVisualState>();
  private collisionWorld: CollisionWorld | null = null;
  private groundSurfaceSystem: GroundSurfaceSystem | null = null;
  private readonly damageNumbers: Array<{
    sprite: THREE.Sprite; elapsed: number; duration: number;
    origin: THREE.Vector3; right: THREE.Vector3; up: THREE.Vector3;
    baseWidth: number; baseHeight: number;
  }> = [];
  private readonly dummyHitDuration = 0.32;
  private cameraShakeElapsed = 0;
  private cameraShakeDuration = 0;
  private cameraShakeStrength = 0;
  private selectedAttackTarget: THREE.Object3D | null = null;
  private targetApproachTarget: THREE.Object3D | null = null;
  private attackOnArrival = false;
  private attackHeld = false;
  /** Soft-lock retention thresholds; basic-attack damage uses ATTACK_RANGE independently. */
  private static readonly ATTACK_RANGE = 2.4;
  private static readonly TARGET_APPROACH_DISTANCE = 2.15;
  private static readonly SOFT_LOCK_RANGE = 6.5;
  private static readonly LOCK_BREAK_RANGE = 7.5;
  private static readonly TRAINING_DUMMY_RADIUS = 0.72;
  private static readonly MAIN_PATH_HALF_WIDTH = 6;
  private static readonly TRAINING_DUMMY_PATH_BUFFER = 0.75;
  private realmIndex = 1;

  constructor(host: HTMLElement, private readonly onAssetStatus: (message: string) => void = () => undefined, initialRealmIndex = 1, graphicsSettings: GraphicsSettings = DEFAULT_GRAPHICS_SETTINGS, controlSettings: ControlSettings = DEFAULT_CONTROL_SETTINGS) {
    this.host = host;
    this.graphicsSettings = { ...graphicsSettings };
    this.controlSettings = { ...controlSettings };
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#111a22');
    this.scene.fog = this.graphicsSettings.fog ? new THREE.Fog('#111a22', 42, this.graphicsSettings.renderDistance) : null;
    const aspect = Math.max(host.clientWidth, 1) / Math.max(host.clientHeight, 1);
    this.camera = new THREE.OrthographicCamera(-15 * aspect, 15 * aspect, 15, -15, 0.1, 180);
    this.camera.position.copy(this.cameraTarget).add(this.cameraOffset);
    this.camera.lookAt(this.cameraTarget);
    this.updateFrustum();
    this.renderer = this.createRenderer();
    host.appendChild(this.renderer.domElement);
    this.buildWorld(initialRealmIndex);
    this.createSkillAimIndicator();
    if (this.playerCharacter) {
      this.cameraTarget.set(
      this.playerCharacter.position.x,
      this.playerCharacter.position.y + this.playerCharacter.getVisualHeight() * 0.6,
      this.playerCharacter.position.z
    );
      this.camera.position.copy(this.cameraTarget).add(this.cameraOffset);
      this.camera.lookAt(this.cameraTarget);
    }
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(host);
    this.bindControls();
    this.animate(performance.now());
  }

  /** Create the shared floor-space indicator host; shape comes from the active skill definition. */
  private createSkillAimIndicator() {
    this.skillAimIndicator.name = 'Skill_Aim_Indicator';
    this.skillAimIndicator.visible = false;
    this.scene.add(this.skillAimIndicator);
  }

  private configureSkillAimIndicator(skillId: string) {
    for (const child of [...this.skillAimIndicator.children]) {
      this.skillAimIndicator.remove(child);
      child.traverse(object => {
        const mesh = object as THREE.Mesh;
        if (mesh.geometry) mesh.geometry.dispose();
        const materials = Array.isArray(mesh.material) ? mesh.material : mesh.material ? [mesh.material] : [];
        materials.forEach(material => material.dispose());
      });
    }
    const definition = getSkillDefinition(skillId);
    if (!definition || definition.targeting !== 'directional-area' || !definition.halfAngleDegrees) return;
    const segments = 48;
    const positions = [0, 0, 0];
    const indices: number[] = [];
    for (let i = 0; i <= segments; i++) {
      const angle = THREE.MathUtils.degToRad(-definition.halfAngleDegrees
        + (definition.halfAngleDegrees * 2 * i) / segments);
      positions.push(Math.sin(angle) * definition.range, 0, Math.cos(angle) * definition.range);
      if (i > 0) indices.push(0, i, i + 1);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setIndex(indices);
    const sector = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({
      color: '#ffffff', transparent: true, opacity: 0.34, depthWrite: false, toneMapped: false,
      polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, side: THREE.DoubleSide
    }));
    sector.name = `${definition.name}_Aim_Range_Sector`;
    sector.renderOrder = 2;
    this.skillAimIndicator.add(sector);
  }
  private updateSkillAimIndicator() {
    const player = this.playerCharacter;
    const surfaces = this.groundSurfaceSystem;
    if (!this.skillAimActive || !player || !surfaces || this.skillAimIndicator.children.length === 0) {
      this.skillAimIndicator.visible = false;
      return;
    }
    const sample = surfaces.sampleAt(player.position.x, player.position.z, player.groundSurfaceId);
    if (!sample) {
      this.skillAimIndicator.visible = false;
      return;
    }
    GroundSurfaceSystem.placeObject(this.skillAimIndicator, sample, this.skillAimDirection, sample.renderOffset);
    this.skillAimIndicator.visible = true;
  }

  private clearSkillMovementIntents(preserveDirectMovement = false, preserveMouseMovement = false) {
    this.attackHeld = false;
    if (!preserveDirectMovement) {
      this.heldKeys.clear();
      this.skillAimKeyboardMovementActive = false;
      this.virtualStickSuppressedUntilNeutral = this.virtualStick.lengthSq() > 0.0001;
      this.virtualStick.set(0, 0);
    }
    // Skill aim may temporarily reuse the mouse pointer for its telegraph.
    // Keep the original held-button state and pointer capture; steering pauses
    // until aiming/skill lock permits it, then resumes at the latest coordinates.
    if (!preserveMouseMovement) {
      this.mouseMoveHeld = false;
      this.mousePointerId = null;
      this.mouseSteerDirection.set(0, 0, 0);
    }
    this.moveTarget = null;
    this.moveWaypoints.length = 0;
    this.selectedAttackTarget = null;
    this.targetApproachTarget = null;
    this.attackOnArrival = false;
  }

  /** Begin a skill's configured held-aim input. Touch origins are local to the HUD press. */
  beginSkillAim(skillId: string, mode: 'mouse' | 'touch', originX?: number, originY?: number, releaseKey?: string) {
    const player = this.playerCharacter;
    const definition = getSkillDefinition(skillId);
    if (this.developerMode || !player || this.skillAimActive || !definition || !player.canActivateSkill(skillId)) return false;
    const aimInput = mode === 'touch' ? definition.aim.touch : definition.aim.mouseKeyboard;
    if ((aimInput !== 'relative-drag' && aimInput !== 'world-pointer') || (mode === 'mouse' && this.controlSettings.desktopProfile !== 'mouse-keyboard')) return false;
    if (!player.prepareForSkillAim()) return false;
    this.lastMovementResetReason = this.mouseMoveHeld ? 'Held mouse steering preserved; temporarily paused for skill aim' : 'No held mouse-steering intent when skill aim started';
    this.clearSkillMovementIntents(true, true);
    this.skillAimActive = true;
    this.skillAimSkillId = skillId;
    this.skillAimMode = mode;
    this.skillAimInput = aimInput;
    this.skillAimReleaseKey = releaseKey ?? null;
    this.skillAimOriginX = originX ?? 0;
    this.skillAimOriginY = originY ?? 0;
    this.skillAimPointerValid = false;
    this.skillAimDirection = player.getFacing();
    this.configureSkillAimIndicator(skillId);
    this.skillAimIndicator.visible = this.skillAimIndicator.children.length > 0;
    this.updateSkillAimIndicator();
    return true;
  }

  /** Update aim using either local touch displacement or an absolute world pointer. */
  updateSkillAim(clientX: number, clientY: number) {
    if (!this.skillAimActive || !this.playerCharacter) return;
    this.skillAimPointerX = clientX;
    this.skillAimPointerY = clientY;
    if (this.skillAimInput === 'relative-drag') {
      const deltaX = clientX - this.skillAimOriginX;
      const deltaY = clientY - this.skillAimOriginY;
      if (deltaX * deltaX + deltaY * deltaY < 64) return;
      const screenRight = new THREE.Vector3(1, 0, 0).applyQuaternion(this.camera.quaternion);
      const screenUp = new THREE.Vector3(0, 1, 0).applyQuaternion(this.camera.quaternion);
      screenRight.y = 0; screenUp.y = 0;
      if (screenRight.lengthSq() < 0.0001 || screenUp.lengthSq() < 0.0001) return;
      screenRight.normalize(); screenUp.normalize();
      const direction = screenRight.multiplyScalar(deltaX).addScaledVector(screenUp, -deltaY);
      if (direction.lengthSq() < 0.0001) return;
      direction.normalize();
      this.skillAimDirection = Math.atan2(direction.x, direction.z);
      this.skillAimPointerValid = true;
      this.updateSkillAimIndicator();
      return;
    }
    if (this.skillAimInput !== 'world-pointer') return;
    const point = this.getGroundPoint(clientX, clientY);
    if (!point) return;
    const dx = point.x - this.playerCharacter.position.x;
    const dz = point.z - this.playerCharacter.position.z;
    if (dx * dx + dz * dz < 0.04) return;
    this.skillAimDirection = Math.atan2(dx, dz);
    this.skillAimPointerValid = true;
    this.updateSkillAimIndicator();
  }

  /** Release commits the current direction; cancellation spends no cooldown. */
  finishSkillAim(activate: boolean) {
    if (!this.skillAimActive) return false;
    const player = this.playerCharacter;
    if (this.skillAimInput === 'world-pointer' && this.skillAimPointerValid) this.updateSkillAim(this.skillAimPointerX, this.skillAimPointerY);
    const skillId = this.skillAimSkillId;
    const direction = this.skillAimDirection;
    this.skillAimActive = false;
    this.skillAimSkillId = null;
    this.skillAimMode = null;
    this.skillAimInput = 'none';
    this.skillAimReleaseKey = null;
    this.skillAimPointerValid = false;
    this.skillAimIndicator.visible = false;
    if (!activate || !player || !skillId || !player.canActivateSkill(skillId)) return false;
    return this.activateSkill(skillId, direction);
  }

  private activateSkill(skillId: string, direction?: number) {
    const player = this.playerCharacter;
    const definition = getSkillDefinition(skillId);
    if (!player || !definition || !player.canActivateSkill(skillId)) return false;
    if (definition.targeting === 'directional-area') {
      if (typeof direction === 'number') player.setFacing(direction);
      return player.activateCleave(skillId, () => this.resolvePlayerCleave());
    }
    if (definition.targeting === 'self-centered-area') return player.activateWhirlwind(skillId, () => this.resolvePlayerWhirlwind());
    return false;
  }

  private activateSkillWithAutoTarget(skillId: string) {
    const player = this.playerCharacter;
    const definition = getSkillDefinition(skillId);
    if (!player || !definition || !player.canActivateSkill(skillId)) return false;
    if (definition.targeting === 'directional-area') {
      this.lastMovementResetReason = this.mouseMoveHeld ? 'Held mouse steering preserved through skill activation' : this.lastMovementResetReason;
      this.clearSkillMovementIntents(false, true);
      const target = this.getNearestCombatTarget();
      if (target) player.setFacing(Math.atan2(target.position.x - player.position.x, target.position.z - player.position.z));
    }
    return this.activateSkill(skillId);
  }

  private createRenderer() {
    const renderer = new THREE.WebGLRenderer({ antialias: this.graphicsSettings.antialias, alpha: false, powerPreference: 'low-power' });
    renderer.domElement.tabIndex = 0;
    renderer.domElement.setAttribute('aria-label', 'Echo Realms game viewport');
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
      this.setAttackHeld(false);
      const oldCanvas = this.renderer.domElement;
      oldCanvas.removeEventListener('wheel', this.wheel);
      oldCanvas.removeEventListener('pointerdown', this.canvasPointerDown);
      oldCanvas.removeEventListener('pointermove', this.canvasPointerMove);
      oldCanvas.removeEventListener('pointerup', this.canvasPointerUp);
      oldCanvas.removeEventListener('pointercancel', this.canvasPointerUp);
      this.unbindCanvasBrowserGuards(oldCanvas);
      this.unbindCanvasTouchControls(oldCanvas);
      const nextRenderer = this.createRenderer();
      this.host.replaceChild(nextRenderer.domElement, oldCanvas);
      this.renderer.dispose();
      this.renderer = nextRenderer;
      this.renderer.domElement.addEventListener('wheel', this.wheel, { passive: false });
      this.renderer.domElement.addEventListener('pointerdown', this.canvasPointerDown);
      this.renderer.domElement.addEventListener('pointermove', this.canvasPointerMove);
      this.renderer.domElement.addEventListener('pointerup', this.canvasPointerUp);
      this.renderer.domElement.addEventListener('pointercancel', this.canvasPointerUp);
      this.bindCanvasBrowserGuards(this.renderer.domElement);
      this.bindCanvasTouchControls(this.renderer.domElement);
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
    this.updateFrustum();
  }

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

  private clearTrainingDummies() {
    for (const dummy of this.trainingDummies) {
      dummy.traverse(object => {
        if (object instanceof THREE.Sprite) {
          object.material.map?.dispose();
          object.material.dispose();
          return;
        }
        if (!(object instanceof THREE.Mesh)) return;
        object.geometry.dispose();
        const materials = Array.isArray(object.material) ? object.material : [object.material];
        materials.forEach(material => material.dispose());
      });
      dummy.removeFromParent();
    }
    this.trainingDummies.length = 0;
    this.dummyVisualStates.clear();
  }

  private buildRealm(index: number) {
    this.finishSkillAim(false);
    this.playerCharacter?.dispose();
    this.playerCharacter = null;
    this.clearTrainingDummies();
    this.collisionWorld = null;
    this.groundSurfaceSystem = null;
    this.selectedAttackTarget = null;
    this.targetApproachTarget = null;
    this.attackOnArrival = false;
    this.realmIndex = index;
    if (index === 2) {
      this.worldGroup = createAssetLibraryWorld();
      this.scene.add(this.worldGroup);
      return;
    }
    const seed = Math.floor(Math.random() * 0x7fffffff);
    const world = generateWorld({ seed, biome: index === 0 ? 'shattered-reach' : 'hollow-march' });
    this.worldGroup = world.group;
    this.collisionWorld = world.collision;
    this.groundSurfaceSystem = world.groundSurfaces;
    // Collision profiles are registered independently of streamed visual meshes.
    const assetRadii: Record<string, number> = {
      treeOak: 0.72, treePine: 0.65, rockLarge: 0.9, rockSmall: 0.45,
      bush: 0.45, stump: 0.5, cliffRock: 1.0
    };
    world.assetPlacements.forEach((asset, index) => {
      world.collision.addProfile({
        id: `environment-${asset.key}-${index}`, x: asset.x, z: asset.z,
        shape: { type: 'circle', radius: assetRadii[asset.key] ?? 0.5 },
        behavior: 'solid', metadata: { assetKey: asset.key }
      });
    });
    this.scene.add(world.group);
    const playerGround = this.groundSurfaceSystem.sampleAt(world.entrance.x, world.entrance.z);
    if (!playerGround) throw new Error('The generated entrance does not overlap a registered walkable ground surface.');
    this.playerCharacter = new PlayerCharacter(
      this.scene, playerGround, message => this.onAssetStatus(message)
    );
    // Keep all three fixed test formations in side bays. The 12 m main-route
    // corridor stays clear from the entrance through the forward room opening.
    const forward = world.entryForward.clone();
    if (forward.lengthSq() < 0.001) forward.set(1, 0, 0);
    forward.normalize();
    const lateral = new THREE.Vector3(-forward.z, 0, forward.x);
    const addTrainingDummy = (distance: number, sideOffset: number) => {
      const dummy = createTrainingDummy();
      const index = this.trainingDummies.length;
      dummy.userData.characterStats = new CharacterStats({ power: 0, toughness: 90, agility: 0 });
      dummy.userData.combatTarget = true;
      dummy.userData.combatRadius = GameScene.TRAINING_DUMMY_RADIUS;
      const dummyX = world.entrance.x + forward.x * distance + lateral.x * sideOffset;
      const dummyZ = world.entrance.z + forward.z * distance + lateral.z * sideOffset;
      const dummyGround = this.groundSurfaceSystem?.sampleAt(dummyX, dummyZ, playerGround.surfaceId);
      if (!dummyGround) throw new Error(`Training dummy ${index} does not overlap a registered walkable ground surface.`);
      GroundSurfaceSystem.placeObject(dummy, dummyGround);
      dummy.userData.groundNormal = dummyGround.normal.clone();
      const healthBar = this.createTrainingDummyHealthBar(dummy);
      this.dummyVisualStates.set(dummy, this.prepareTrainingDummy(dummy, healthBar));
      // Keep the full dummy footprint on walkable floor and outside the main
      // route corridor. Side-bay targets may block local movement, never the exit lane.
      const pathEdgeClearance = Math.abs(sideOffset) - GameScene.TRAINING_DUMMY_RADIUS;
      if (pathEdgeClearance < GameScene.MAIN_PATH_HALF_WIDTH + GameScene.TRAINING_DUMMY_PATH_BUFFER) {
        throw new Error(`Training dummy ${index} intrudes into the main-route clearance lane.`);
      }
      if (!world.collision.canOccupy(dummy.position.x, dummy.position.z, GameScene.TRAINING_DUMMY_RADIUS)) {
        throw new Error(`Training dummy ${index} is outside the fixed entrance-room floor bounds.`);
      }
      world.collision.addProfile({
        id: `training-dummy-${index}`, x: dummy.position.x, z: dummy.position.z,
        shape: { type: 'circle', radius: GameScene.TRAINING_DUMMY_RADIUS }, behavior: 'interactive', blocksMovement: true,
        metadata: { kind: 'training-dummy', formationIndex: index }
      });
      this.trainingDummies.push(dummy);
      this.scene.add(dummy);
    };

    const sideBayOffset = 11.5;
    addTrainingDummy(3.2, -sideBayOffset); // Solo formation, left side bay.
    for (const offset of [sideBayOffset - 2.8, sideBayOffset, sideBayOffset + 2.8]) {
      addTrainingDummy(8.8, offset); // Row of three, right side bay.
    }
    const halfCircleCenter = 16.2;
    const halfCircleRadius = 3.2;
    for (let i = 0; i < 6; i++) {
      const angle = THREE.MathUtils.degToRad(-90 + i * 36);
      const forwardOffset = Math.cos(angle) * halfCircleRadius;
      const sideOffset = -sideBayOffset + Math.sin(angle) * halfCircleRadius;
      addTrainingDummy(halfCircleCenter + forwardOffset, sideOffset);
    }
    this.playerCharacter?.setAttackImpactHandler(() => this.resolvePlayerAttack());
  }

  private resolvePlayerAttack() {
    const player = this.playerCharacter;
    if (!player || this.realmIndex === 2) return;
    const target = this.getBasicAttackTarget();
    if (!target) return;
    this.selectedAttackTarget = target;
    const baseDamage = Math.max(1, Math.round(20 * player.stats.getSnapshot().physicalDamageMultiplier));
    const critical = Math.random() < 0.10;
    const damage = critical ? Math.round(baseDamage * 2) : baseDamage;
    const targetStats = target.userData.characterStats as CharacterStats | undefined;
    if (!targetStats) return;
    const dealt = targetStats.takeDamage(damage);
    if (targetStats.getSnapshot().currentHealth <= 0) targetStats.restoreFullHealth();
    if (target instanceof THREE.Group) {
      this.triggerDummyHit(target);
      this.spawnDamageNumber(target, dealt || damage, critical);
    }
    if (critical) this.triggerCameraShake(0.62, 0.32);
  }

  /** Cleave damages every combat target in a short forward-facing arc. */
  private resolvePlayerCleave() {
    const player = this.playerCharacter;
    if (!player || this.realmIndex === 2) return;
    const facing = player.getFacing();
    const forward = new THREE.Vector3(Math.sin(facing), 0, Math.cos(facing));
    const definition = getSkillDefinition('cleave');
    const range = definition?.range ?? 3.0;
    const baseDamage = Math.max(1, Math.round(20 * (definition?.damageMultiplier ?? 1.5) * player.stats.getSnapshot().physicalDamageMultiplier));

    for (const target of this.getCombatTargets()) {
      const offset = new THREE.Vector3(
        target.position.x - player.position.x,
        0,
        target.position.z - player.position.z
      );
      const distance = offset.length();
      const targetRadius = typeof target.userData.combatRadius === 'number'
        ? Math.max(0, target.userData.combatRadius)
        : 0;
      if (distance < 0.001) continue;
      // Measure the shortest ground-plane distance from the target's circular
      // footprint to the exact sector (two radial edges plus the outer arc).
      const halfAngle = THREE.MathUtils.degToRad(definition?.halfAngleDegrees ?? 78);
      const targetDirection = offset.divideScalar(distance);
      const targetAngle = Math.acos(THREE.MathUtils.clamp(forward.dot(targetDirection), -1, 1));
      let closestDistanceSquared: number;
      if (targetAngle <= halfAngle) {
        closestDistanceSquared = Math.pow(Math.max(0, distance - range), 2);
      } else {
        const edgeAngle = targetAngle - halfAngle;
        const edgeProjection = THREE.MathUtils.clamp(distance * Math.cos(edgeAngle), 0, range);
        closestDistanceSquared = Math.max(0,
          distance * distance + edgeProjection * edgeProjection
          - 2 * distance * edgeProjection * Math.cos(edgeAngle)
        );
      }
      if (closestDistanceSquared > targetRadius * targetRadius) continue;

      const targetStats = target.userData.characterStats as CharacterStats | undefined;
      if (!targetStats) continue;
      const critical = Math.random() < 0.10;
      const damage = critical ? Math.round(baseDamage * 2) : baseDamage;
      const dealt = targetStats.takeDamage(damage);
      if (targetStats.getSnapshot().currentHealth <= 0) targetStats.restoreFullHealth();
      if (target instanceof THREE.Group) {
        this.triggerDummyHit(target);
        this.spawnDamageNumber(target, dealt || damage, critical);
      }
      if (critical) this.triggerCameraShake(0.5, 0.24);
    }
  }

  /** Whirlwind hits every nearby target once in a full 360-degree radius. */
  private resolvePlayerWhirlwind() {
    const player = this.playerCharacter;
    if (!player || this.realmIndex === 2) return;
    // Match the radius of the entrance-room half-circle dummy formation.
    const definition = getSkillDefinition('whirlwind');
    const range = definition?.range ?? 3.2;
    const baseDamage = Math.max(1, Math.round(20 * (definition?.damageMultiplier ?? 1) * player.stats.getSnapshot().physicalDamageMultiplier));

    for (const target of this.getCombatTargets()) {
      const distance = Math.hypot(target.position.x - player.position.x, target.position.z - player.position.z);
      if (distance > range || distance < 0.001) continue;

      const targetStats = target.userData.characterStats as CharacterStats | undefined;
      if (!targetStats) continue;
      const critical = Math.random() < 0.10;
      const damage = critical ? Math.round(baseDamage * 2) : baseDamage;
      const dealt = targetStats.takeDamage(damage);
      if (targetStats.getSnapshot().currentHealth <= 0) targetStats.restoreFullHealth();
      if (target instanceof THREE.Group) {
        this.triggerDummyHit(target);
        this.spawnDamageNumber(target, dealt || damage, critical);
      }
      if (critical) this.triggerCameraShake(0.5, 0.24);
    }
  }

  private getCombatTargets(): THREE.Object3D[] {
    if (this.realmIndex === 2) return [];
    return this.trainingDummies.filter(target => target.userData.combatTarget === true);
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

  /**
   * Resolve only a target that can actually be hit this swing. A previous
   * soft-lock is never a damage fallback; targets outside melee range cannot
   * take damage merely because they remain selected. Explicit click-to-attack
   * remains authoritative once its chosen target passes the same range check.
   */
  private getBasicAttackTarget() {
    const targets = this.getCombatTargets();
    const approachTarget = this.targetApproachTarget;
    if (approachTarget && targets.includes(approachTarget)
      && this.targetDistance(approachTarget) <= GameScene.ATTACK_RANGE) {
      return approachTarget;
    }
    return this.getNearestCombatTarget(GameScene.ATTACK_RANGE);
  }

  private targetDistance(target: THREE.Object3D) {
    const player = this.playerCharacter;
    return player ? Math.hypot(target.position.x - player.position.x, target.position.z - player.position.z) : Number.POSITIVE_INFINITY;
  }

  setControlSettings(settings: ControlSettings) {
    const inputSettingsChanged = settings.desktopProfile !== this.controlSettings.desktopProfile
      || settings.clickToAttack !== this.controlSettings.clickToAttack;
    this.controlSettings = { ...settings };
    // UI-only preferences (such as debug-monitor visibility) must not interrupt
    // gameplay input, cancel an aim, or clear held movement.
    if (!inputSettingsChanged) return;
    this.finishSkillAim(false);
    this.clearKeys();
    this.moveWaypoints.length = 0;
    this.targetApproachTarget = null;
    this.attackOnArrival = false;
  }

  setVirtualJoystick(x: number, y: number) {
    const nextX = THREE.MathUtils.clamp(x, -1, 1);
    const nextY = THREE.MathUtils.clamp(y, -1, 1);
    // Preserve joystick intent while an attack/skill is in its committed hit
    // phase. Movement resumes at the first cancelable recovery frame.
    if (this.virtualStickSuppressedUntilNeutral) {
      if (nextX * nextX + nextY * nextY <= 0.0001) this.virtualStickSuppressedUntilNeutral = false;
      this.virtualStick.set(0, 0);
      return;
    }
    this.virtualStick.set(nextX, nextY);
  }

  setAttackHeld(held: boolean) {
    // Holding basic attack during a committed skill buffers the next swing.
    // GameScene only starts it once PlayerCharacter exposes a cancelable recovery.
    this.attackHeld = held && !this.developerMode && !this.skillAimActive;
  }

  /** Current cooldown presentation data for the four HUD slots. */
  getSkillCooldowns() {
    return SKILL_SLOT_BINDINGS.map(slot => ({
      index: slot.index,
      remaining: slot.skillId ? this.playerCharacter?.getSkillCooldownRemaining(slot.skillId) ?? 0 : 0,
      duration: slot.skillId ? this.playerCharacter?.getSkillCooldownDuration(slot.skillId) ?? 0 : 0
    }));
  }

  /** Route an equipped skill through its action policy and skill-specific movement rules. */
  requestSkillSlot(slotIndex: SkillSlotIndex, source: 'keyboard' | 'touch' | 'hud' = 'keyboard') {
    const player = this.playerCharacter;
    if (this.developerMode || !player || this.skillAimActive) return false;
    const slot = SKILL_SLOT_BINDINGS.find(entry => entry.index === slotIndex);
    const definition = getSkillDefinition(slot?.skillId);
    if (!slot?.skillId || !definition || !player.canActivateSkill(slot.skillId)) return false;
    const input = source === 'touch' ? definition.aim.touch
      : source === 'keyboard' ? definition.aim.keyboardOnly
      : this.controlSettings.desktopProfile === 'keyboard-only' ? definition.aim.keyboardOnly
      : definition.aim.mouseKeyboard;
    if (input === 'auto-target') return this.activateSkillWithAutoTarget(slot.skillId);
    if (input === 'world-pointer' || input === 'relative-drag') return false;
    if (definition.targeting === 'self-centered-area') {
      this.attackHeld = false; this.selectedAttackTarget = null;
      if (this.targetApproachTarget) { this.moveTarget = null; this.moveWaypoints.length = 0; }
      this.targetApproachTarget = null; this.attackOnArrival = false;
    }
    return this.activateSkill(slot.skillId);
  }

  requestAttack() {
    if (this.developerMode || !this.playerCharacter || this.skillAimActive || !this.playerCharacter.canStartAttack) return;
    if (!this.targetApproachTarget) {
      this.moveTarget = null;
      this.moveWaypoints.length = 0;
    }
    // Re-evaluate every swing so a stale soft-lock cannot pull the knight
    // away from a closer dummy already inside basic-attack range.
    this.selectedAttackTarget = this.getBasicAttackTarget();
    if (this.selectedAttackTarget) {
      const dx = this.selectedAttackTarget.position.x - this.playerCharacter.position.x;
      const dz = this.selectedAttackTarget.position.z - this.playerCharacter.position.z;
      this.playerCharacter.setFacing(Math.atan2(dx, dz));
    }
    this.playerCharacter.attack();
  }

  private updateSoftLock() {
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

  private bindCanvasBrowserGuards(canvas: HTMLCanvasElement) {
    canvas.addEventListener('contextmenu', this.preventCanvasBrowserAction);
    canvas.addEventListener('dragstart', this.preventCanvasBrowserAction);
    canvas.addEventListener('selectstart', this.preventCanvasBrowserAction);
    canvas.addEventListener('lostpointercapture', this.canvasLostPointerCapture);
  }

  private unbindCanvasBrowserGuards(canvas: HTMLCanvasElement) {
    canvas.removeEventListener('contextmenu', this.preventCanvasBrowserAction);
    canvas.removeEventListener('dragstart', this.preventCanvasBrowserAction);
    canvas.removeEventListener('selectstart', this.preventCanvasBrowserAction);
    canvas.removeEventListener('lostpointercapture', this.canvasLostPointerCapture);
  }

  /** Suppress page/browser defaults only while the gameplay canvas owns keyboard focus. */
  private suppressBrowserDefaults = (event: KeyboardEvent) => {
    if (this.developerMode || document.activeElement !== this.renderer.domElement || event.isComposing) return;
    if (event.key === 'Escape' || (event.key === 'Tab' && !event.ctrlKey && !event.metaKey && !event.altKey)
      || this.isApplicationExitShortcut(event)) return;
    if (event.cancelable) event.preventDefault();
  };

  /** Leave common tab/window/application close and OS quit commands to the browser/OS. */
  private isApplicationExitShortcut(event: KeyboardEvent) {
    const key = event.key.toLowerCase();
    if (event.altKey && key === 'f4') return true;
    if (event.ctrlKey && event.shiftKey && key === 'q') return true;
    if ((event.ctrlKey || event.metaKey) && (key === 'w' || key === 'q' || event.code === 'F4')) return true;
    if (event.metaKey && event.altKey && key === 'escape') return true;
    if (event.ctrlKey && event.altKey && key === 'delete') return true;
    return false;
  }

  private preventCanvasBrowserAction = (event: Event) => {
    if (event.cancelable) event.preventDefault();
  };

  private bindControls() {
    this.renderer.domElement.addEventListener('wheel', this.wheel, { passive: false });
    this.renderer.domElement.addEventListener('pointerdown', this.canvasPointerDown);
    this.renderer.domElement.addEventListener('pointermove', this.canvasPointerMove);
    this.renderer.domElement.addEventListener('pointerup', this.canvasPointerUp);
    this.renderer.domElement.addEventListener('pointercancel', this.canvasPointerUp);
    this.bindCanvasBrowserGuards(this.renderer.domElement);
    this.bindCanvasTouchControls(this.renderer.domElement);
    window.addEventListener('keydown', this.suppressBrowserDefaults, true);
    window.addEventListener('keydown', this.keyDown);
    window.addEventListener('keyup', this.keyUp);
    window.addEventListener('pointerdown', this.trackPointerInput, { passive: true });
    window.addEventListener('pointermove', this.trackPointerInput, { passive: true });
    window.addEventListener('pointerup', this.trackPointerInput, { passive: true });
    window.addEventListener('pointercancel', this.trackPointerInput, { passive: true });
    window.addEventListener('lostpointercapture', this.trackPointerInput, { passive: true });
    window.addEventListener('blur', this.clearKeys);
  }

  private keyDown = (event: KeyboardEvent) => {
    if (event.repeat) return;
    const target = event.target as HTMLElement | null;
    if (target && (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))) return;
    const key = event.key.toLowerCase();
    this.lastInputEvent = `keydown ${event.key}`;
    this.lastInputEventAt = performance.now();
    const skillAimAllowsMovement = this.skillAimActive
      ? Boolean(getSkillDefinition(this.skillAimSkillId)?.movement.allowInputWhileAiming)
      : Boolean(this.playerCharacter?.allowsMovementInputDuringSkill);
    if (this.skillAimActive) {
      if (skillAimAllowsMovement && ['w', 'a', 's', 'd'].includes(key)) {
        event.preventDefault();
        this.skillAimKeyboardMovementActive = true;
        this.heldKeys.add(key);
        this.moveTarget = null;
        this.moveWaypoints.length = 0;
        return;
      }
      event.preventDefault();
      return;
    }
    if (this.playerCharacter?.allowsMovementInputDuringSkill && ['w', 'a', 's', 'd'].includes(key)) {
      event.preventDefault();
      this.skillAimKeyboardMovementActive = true;
      this.heldKeys.add(key);
      this.moveTarget = null;
      this.moveWaypoints.length = 0;
      return;
    }
    if (this.developerMode) {
      if (['w', 'a', 's', 'd'].includes(key)) {
        event.preventDefault();
        this.heldKeys.add(key);
      }
      return;
    }
    if (event.code === 'Space') {
      event.preventDefault();
      this.setAttackHeld(true);
      return;
    }
    const skillSlot = SKILL_SLOT_BINDINGS.find(slot =>
      slot[this.controlSettings.desktopProfile === 'keyboard-only' ? 'keyboardOnlyKey' : 'mouseKeyboardKey'] === key
    );
    if (skillSlot) {
      event.preventDefault();
      const definition = getSkillDefinition(skillSlot.skillId);
      if (skillSlot.skillId && definition?.aim.mouseKeyboard === 'world-pointer' && this.controlSettings.desktopProfile === 'mouse-keyboard') {
        this.beginSkillAim(skillSlot.skillId, 'mouse', undefined, undefined, key);
      } else this.requestSkillSlot(skillSlot.index);
      return;
    }
    if (this.controlSettings.desktopProfile === 'keyboard-only' && ['w', 'a', 's', 'd'].includes(key)) {
      event.preventDefault();
      this.heldKeys.add(key);
      this.moveTarget = null;
      this.moveWaypoints.length = 0;
    }
  };

  private keyUp = (event: KeyboardEvent) => {
    const key = event.key.toLowerCase();
    this.lastInputEvent = `keyup ${event.key}`;
    this.lastInputEventAt = performance.now();
    this.heldKeys.delete(key);
    if (event.code === 'Space') this.setAttackHeld(false);
    if (['w', 'a', 's', 'd'].includes(key) && !['w', 'a', 's', 'd'].some(moveKey => this.heldKeys.has(moveKey))) {
      this.skillAimKeyboardMovementActive = false;
    }
    if (this.skillAimActive && this.skillAimMode === 'mouse' && key === this.skillAimReleaseKey) this.finishSkillAim(true);
  };

  private trackPointerInput = (event: PointerEvent) => {
    this.lastPointerEvent = `${event.type} ${event.pointerType || 'unknown'}`;
    this.lastPointerEventAt = performance.now();
    this.lastPointerX = event.clientX;
    this.lastPointerY = event.clientY;
  };

  private clearKeys = () => {
    this.finishSkillAim(false);
    this.setAttackHeld(false);
    this.heldKeys.clear();
    this.skillAimKeyboardMovementActive = false;
    this.moveTarget = null;
    this.moveWaypoints.length = 0;
    this.mouseMoveHeld = false;
    this.mousePointerId = null;
    this.mouseSteerDirection.set(0, 0, 0);
    this.targetApproachTarget = null;
    this.attackOnArrival = false;
  };

  /** Project a screen pointer onto the active registered walkable surface. */
  private getGroundPoint(clientX: number, clientY: number) {
    const canvas = this.renderer.domElement;
    const bounds = canvas.getBoundingClientRect();
    if (!bounds.width || !bounds.height) return null;
    this.pointerNdc.set(
      ((clientX - bounds.left) / bounds.width) * 2 - 1,
      -((clientY - bounds.top) / bounds.height) * 2 + 1
    );
    this.camera.updateMatrixWorld(true);
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    const surface = this.groundSurfaceSystem?.sampleRay(
      this.raycaster.ray, this.playerCharacter?.groundSurfaceId
    );
    return surface?.point ?? null;
  }

  /** Return the nearest combat target under a screen-space pointer. */
  private getCombatTargetAtPointer(clientX: number, clientY: number) {
    const canvas = this.renderer.domElement;
    const bounds = canvas.getBoundingClientRect();
    if (!bounds.width || !bounds.height) return null;
    this.pointerNdc.set(
      ((clientX - bounds.left) / bounds.width) * 2 - 1,
      -((clientY - bounds.top) / bounds.height) * 2 + 1
    );
    this.camera.updateMatrixWorld(true);
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    let targetHit: THREE.Object3D | null = null;
    let nearestHitDistance = Number.POSITIVE_INFINITY;
    for (const target of this.getCombatTargets()) {
      const hit = this.raycaster.intersectObject(target, true)[0];
      if (hit && hit.distance < nearestHitDistance) {
        targetHit = target;
        nearestHitDistance = hit.distance;
      }
    }
    return targetHit;
  }

  /** Sample the held cursor each frame; hovering a target changes movement into attack intent. */
  private updateHeldMouseMovement() {
    if (!this.mouseMoveHeld || this.mousePointerId === null || this.developerMode || this.skillAimActive || !this.playerCharacter || this.playerCharacter.isMovementLocked) {
      this.mouseSteerDirection.set(0, 0, 0);
      return;
    }

    const hoveredTarget = this.controlSettings.clickToAttack
      ? this.getCombatTargetAtPointer(this.mousePointerX, this.mousePointerY)
      : null;
    if (hoveredTarget) {
      const targetChanged = this.targetApproachTarget !== hoveredTarget;
      this.mouseSteerDirection.set(0, 0, 0);
      this.selectedAttackTarget = hoveredTarget;
      this.targetApproachTarget = hoveredTarget;
      this.attackOnArrival = true;
      this.setAttackHeld(true);
      if (targetChanged) {
        this.moveWaypoints = this.createTargetApproachRoute(hoveredTarget);
        this.moveTarget = this.moveWaypoints.length
          ? this.moveWaypoints[this.moveWaypoints.length - 1].clone()
          : null;
      }
      if (this.targetDistance(hoveredTarget) <= GameScene.ATTACK_RANGE) {
        this.moveTarget = null;
        this.moveWaypoints.length = 0;
      }
      return;
    }

    // Leaving a target while still holding the mouse returns to cursor steering.
    if (this.targetApproachTarget) {
      this.targetApproachTarget = null;
      this.attackOnArrival = false;
      this.selectedAttackTarget = null;
    }
    this.setAttackHeld(false);

    const destination = this.getGroundPoint(this.mousePointerX, this.mousePointerY);
    if (!destination) {
      this.mouseSteerDirection.set(0, 0, 0);
      return;
    }
    this.mouseSteerDirection.set(
      destination.x - this.playerCharacter.position.x,
      0,
      destination.z - this.playerCharacter.position.z
    );
    if (this.mouseSteerDirection.lengthSq() > 0.04) this.mouseSteerDirection.normalize();
    else this.mouseSteerDirection.set(0, 0, 0);
    this.moveTarget = null;
    this.moveWaypoints.length = 0;
  }

  /** Choose the shortest collision-safe point on the attack-range ring around a target. */
  private createTargetApproachRoute(target: THREE.Object3D) {
    const player = this.playerCharacter;
    const collision = this.collisionWorld;
    if (!player || !collision || this.targetDistance(target) <= GameScene.ATTACK_RANGE) {
      return [] as THREE.Vector3[];
    }
    let bestRoute: Array<{ x: number; z: number }> | null = null;
    let bestCost = Number.POSITIVE_INFINITY;
    const desiredRange = GameScene.TARGET_APPROACH_DISTANCE;
    for (let i = 0; i < 24; i++) {
      const angle = (i / 24) * Math.PI * 2;
      const x = target.position.x + Math.sin(angle) * desiredRange;
      const z = target.position.z + Math.cos(angle) * desiredRange;
      if (!collision.canOccupy(x, z, 0.35)) continue;
      const route = collision.findPath(player.position.x, player.position.z, x, z, 0.35);
      if (!route?.length) continue;
      let cost = 0;
      let previousX = player.position.x;
      let previousZ = player.position.z;
      for (const point of route) {
        cost += Math.hypot(point.x - previousX, point.z - previousZ);
        previousX = point.x;
        previousZ = point.z;
      }
      if (cost < bestCost) {
        bestCost = cost;
        bestRoute = route;
      }
    }
    return (bestRoute ?? []).map(point => new THREE.Vector3(point.x, 0, point.z));
  }

  private canvasPointerDown = (event: PointerEvent) => {
    const canvas = this.renderer.domElement;
    if (event.pointerType === 'mouse') {
      canvas.focus({ preventScroll: true });
      if (event.cancelable) event.preventDefault();
    }
    if (this.skillAimActive) {
      if (this.skillAimMode === 'mouse') this.updateSkillAim(event.clientX, event.clientY);
      return;
    }
    if (event.button !== 0 || event.pointerType !== 'mouse' || this.developerMode
      || this.controlSettings.desktopProfile !== 'mouse-keyboard' || this.playerCharacter?.isMovementLocked) return;
    canvas.setPointerCapture(event.pointerId);
    this.mousePointerId = event.pointerId;
    this.mousePointerX = event.clientX;
    this.mousePointerY = event.clientY;
    this.mouseMoveHeld = false;
    this.mouseSteerDirection.set(0, 0, 0);
    const bounds = canvas.getBoundingClientRect();
    if (!bounds.width || !bounds.height) return;
    this.pointerNdc.set(
      ((event.clientX - bounds.left) / bounds.width) * 2 - 1,
      -((event.clientY - bounds.top) / bounds.height) * 2 + 1
    );
    this.camera.updateMatrixWorld(true);
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    if (this.controlSettings.clickToAttack && !this.playerCharacter?.isUsingExclusiveSkill) {
      let targetHit: THREE.Object3D | null = null;
      let nearestHitDistance = Number.POSITIVE_INFINITY;
      for (const target of this.getCombatTargets()) {
        const hit = this.raycaster.intersectObject(target, true)[0];
        if (hit && hit.distance < nearestHitDistance) {
          targetHit = target;
          nearestHitDistance = hit.distance;
        }
      }
      if (targetHit) {
        this.selectedAttackTarget = targetHit;
        this.targetApproachTarget = targetHit;
        this.attackOnArrival = true;
        this.moveWaypoints = this.createTargetApproachRoute(targetHit);
        this.moveTarget = this.moveWaypoints.length ? this.moveWaypoints[this.moveWaypoints.length - 1].clone() : null;
        this.setAttackHeld(true);
        return;
      }
    }
    const destination = this.getGroundPoint(event.clientX, event.clientY);
    if (destination) {
      this.selectedAttackTarget = null;
      this.targetApproachTarget = null;
      this.attackOnArrival = false;
      this.setAttackHeld(false);
      this.mouseMoveHeld = true;
      this.updateHeldMouseMovement();
    }
  };

  private canvasPointerMove = (event: PointerEvent) => {
    if (this.skillAimActive && this.skillAimMode === 'mouse') {
      // Track the same physical pointer for both aim and any held ground-steer
      // input so steering can resume without requiring a new mouse press.
      this.mousePointerX = event.clientX;
      this.mousePointerY = event.clientY;
      this.updateSkillAim(event.clientX, event.clientY);
      return;
    }
    if (event.pointerType !== 'mouse' || this.mousePointerId !== event.pointerId) return;
    this.mousePointerX = event.clientX;
    this.mousePointerY = event.clientY;
  };

  private canvasPointerUp = (event: PointerEvent) => {
    if (event.pointerType !== 'mouse' || this.mousePointerId !== event.pointerId) return;
    this.mouseMoveHeld = false;
    this.mousePointerId = null;
    this.mouseSteerDirection.set(0, 0, 0);
    this.lastMovementResetReason = event.type === 'pointercancel'
      ? 'Browser canceled the held mouse pointer'
      : 'Mouse button released';
    this.setAttackHeld(false);
  };

  private canvasLostPointerCapture = (event: PointerEvent) => {
    if (event.pointerType !== 'mouse' || this.mousePointerId !== event.pointerId) return;
    this.mouseMoveHeld = false;
    this.mousePointerId = null;
    this.mouseSteerDirection.set(0, 0, 0);
    this.lastMovementResetReason = 'Mouse pointer capture was lost before pointer-up';
    this.setAttackHeld(false);
  };

  private wheel = (event: WheelEvent) => {
    event.preventDefault();
    this.adjustZoom(event.deltaY > 0 ? -0.1 : 0.1);
  };

  private bindCanvasTouchControls(canvas: HTMLCanvasElement) {
    canvas.addEventListener('touchstart', this.pinchStart, { passive: false });
    canvas.addEventListener('touchmove', this.pinchMove, { passive: false });
    canvas.addEventListener('touchend', this.pinchEnd, { passive: false });
    canvas.addEventListener('touchcancel', this.pinchEnd, { passive: false });
  }

  private unbindCanvasTouchControls(canvas: HTMLCanvasElement) {
    canvas.removeEventListener('touchstart', this.pinchStart);
    canvas.removeEventListener('touchmove', this.pinchMove);
    canvas.removeEventListener('touchend', this.pinchEnd);
    canvas.removeEventListener('touchcancel', this.pinchEnd);
  }

  private pinchStart = (event: TouchEvent) => {
    if (this.skillAimActive) {
      this.pinchStartDistance = 0;
      event.preventDefault();
      return;
    }
    if (event.touches.length !== 2) {
      this.pinchStartDistance = 0;
      return;
    }
    event.preventDefault();
    const first = event.touches[0];
    const second = event.touches[1];
    this.pinchStartDistance = Math.hypot(second.clientX - first.clientX, second.clientY - first.clientY);
    this.pinchStartZoom = this.zoomLevel;
  };

  private pinchMove = (event: TouchEvent) => {
    if (this.skillAimActive) {
      event.preventDefault();
      return;
    }
    if (event.touches.length !== 2 || this.pinchStartDistance <= 0) return;
    event.preventDefault();
    const first = event.touches[0];
    const second = event.touches[1];
    const distance = Math.hypot(second.clientX - first.clientX, second.clientY - first.clientY);
    if (distance <= 0) return;
    this.zoomLevel = THREE.MathUtils.clamp(this.pinchStartZoom * distance / this.pinchStartDistance, 0.6, 3.5);
    this.updateFrustum();
  };

  private pinchEnd = (event: TouchEvent) => {
    if (event.touches.length < 2) this.pinchStartDistance = 0;
  };

  private updateFrustum() {
    const aspect = Math.max(this.host.clientWidth, 1) / Math.max(this.host.clientHeight, 1);
    const halfHeight = 15 / this.zoomLevel;
    this.camera.left = -halfHeight * aspect;
    this.camera.right = halfHeight * aspect;
    this.camera.top = halfHeight;
    this.camera.bottom = -halfHeight;
    this.camera.updateProjectionMatrix();
  }

  private updateCameraFollow() {
    if (this.developerMode || !this.playerCharacter || this.realmIndex === 2) return;
    this.cameraTarget.set(
      this.playerCharacter.position.x,
      this.playerCharacter.position.y + this.playerCharacter.getVisualHeight() * 0.6,
      this.playerCharacter.position.z
    );
    this.camera.position.copy(this.cameraTarget).add(this.cameraOffset);
    this.camera.lookAt(this.cameraTarget);
  }

  /** Apply the shake after either camera mode updates its base position. */
  private applyCameraShake() {
    if (this.cameraShakeStrength <= 0 || this.cameraShakeElapsed >= this.cameraShakeDuration) return;
    const progress = this.cameraShakeElapsed / this.cameraShakeDuration;
    const envelope = Math.pow(1 - progress, 1.35);
    const time = this.cameraShakeElapsed;
    this.camera.updateMatrixWorld(true);
    const right = new THREE.Vector3().setFromMatrixColumn(this.camera.matrixWorld, 0).normalize();
    const up = new THREE.Vector3().setFromMatrixColumn(this.camera.matrixWorld, 1).normalize();
    const horizontal = (Math.sin(time * 78) + Math.sin(time * 119) * 0.28) * this.cameraShakeStrength * envelope;
    const vertical = (Math.cos(time * 91) + Math.sin(time * 137) * 0.2) * this.cameraShakeStrength * 0.38 * envelope;
    const offset = right.multiplyScalar(horizontal).addScaledVector(up, vertical);
    // Shift the camera and its look target together so the whole view visibly jolts.
    this.camera.position.add(offset);
    this.cameraTarget.add(offset);
    this.camera.lookAt(this.cameraTarget);
  }

  private updateDeveloperCameraPan(deltaSeconds: number) {
    if (!this.developerMode || deltaSeconds <= 0 || this.realmIndex === 2) return;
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
    direction.addScaledVector(screenRight, this.virtualStick.x);
    direction.addScaledVector(screenUp, this.virtualStick.y);
    if (direction.lengthSq() <= 0.0001) return;
    direction.normalize();
    this.cameraTarget.addScaledVector(direction, 12 * deltaSeconds);
    this.camera.position.copy(this.cameraTarget).add(this.cameraOffset);
    this.camera.lookAt(this.cameraTarget);
  }

  private resize() {
    this.updateFrustum();
    this.renderer.setSize(this.host.clientWidth, this.host.clientHeight);
  }

  private createTrainingDummyHealthBar(dummy: THREE.Group): TrainingDummyHealthBar {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 40;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Unable to create training dummy health bar canvas.');
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    const material = new THREE.SpriteMaterial({
      map: texture, transparent: true, depthTest: false, depthWrite: false
    });
    const sprite = new THREE.Sprite(material);
    sprite.name = 'training-dummy-health-bar';
    sprite.scale.set(1.65, 0.26, 1);
    const bounds = getObjectLocalBounds(dummy);
    const size = bounds.getSize(new THREE.Vector3());
    const anchors = {
      healthBarY: bounds.max.y + size.y * 0.12,
      damageNumberY: bounds.max.y + size.y * 0.08,
      visualHeight: size.y
    };
    dummy.userData.groundAnchors = anchors;
    sprite.position.set(0, anchors.healthBarY, 0);
    sprite.renderOrder = 25;
    dummy.add(sprite);
    const healthBar = { sprite, canvas, context, texture, lastRatio: -1 };
    this.drawTrainingDummyHealthBar(healthBar, 1);
    return healthBar;
  }

  private drawTrainingDummyHealthBar(healthBar: TrainingDummyHealthBar, ratio: number) {
    const { context, canvas } = healthBar;
    const clamped = THREE.MathUtils.clamp(ratio, 0, 1);
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.fillStyle = '#101820';
    context.fillRect(2, 2, 252, 36);
    context.fillStyle = clamped <= 0.3 ? '#d85b4b' : clamped <= 0.6 ? '#e2b94f' : '#65c982';
    context.fillRect(6, 6, 244 * clamped, 28);
    context.strokeStyle = 'rgba(235, 241, 238, 0.9)';
    context.lineWidth = 3;
    context.strokeRect(2, 2, 252, 36);
    healthBar.texture.needsUpdate = true;
    healthBar.lastRatio = clamped;
  }

  private updateTrainingDummyHealthBars() {
    for (const dummy of this.trainingDummies) {
      const state = this.dummyVisualStates.get(dummy);
      const stats = dummy.userData.characterStats as CharacterStats | undefined;
      if (!state || !stats) continue;
      const snapshot = stats.getSnapshot();
      const ratio = snapshot.maxHealth > 0 ? snapshot.currentHealth / snapshot.maxHealth : 0;
      if (Math.abs(ratio - state.healthBar.lastRatio) > 0.005) {
        this.drawTrainingDummyHealthBar(state.healthBar, ratio);
      }
    }
  }

  private prepareTrainingDummy(dummy: THREE.Group, healthBar: TrainingDummyHealthBar): TrainingDummyVisualState {
    const materials: DummyMaterialSnapshot[] = [];
    dummy.traverse(object => {
      if (!(object instanceof THREE.Mesh)) return;
      const sourceMaterials = Array.isArray(object.material) ? object.material : [object.material];
      const cloned = sourceMaterials.map(material => material.clone());
      object.material = Array.isArray(object.material) ? cloned : cloned[0];
      cloned.forEach(material => {
        if (!(material instanceof THREE.MeshStandardMaterial)) return;
        materials.push({
          material, color: material.color.clone(), emissive: material.emissive.clone(),
          emissiveIntensity: material.emissiveIntensity
        });
      });
    });
    const anchors = dummy.userData.groundAnchors as { visualHeight?: number } | undefined;
    return {
      materials, hitElapsed: 1, baseRotation: dummy.rotation.clone(),
      baseGroundPosition: dummy.position.clone(),
      groundNormal: (dummy.userData.groundNormal as THREE.Vector3 | undefined)?.clone() ?? new THREE.Vector3(0, 1, 0),
      hitLift: (anchors?.visualHeight ?? 0) * 0.055,
      healthBar
    };
  }

  private triggerDummyHit(dummy: THREE.Group) {
    const state = this.dummyVisualStates.get(dummy);
    if (state) state.hitElapsed = 0;
  }

  private updateDummyHit(delta: number) {
    for (const dummy of this.trainingDummies) {
      const state = this.dummyVisualStates.get(dummy);
      if (!state) continue;
      if (state.hitElapsed >= this.dummyHitDuration) {
        dummy.position.copy(state.baseGroundPosition);
        dummy.rotation.copy(state.baseRotation);
        dummy.scale.setScalar(1);
        continue;
      }
      state.hitElapsed = Math.min(this.dummyHitDuration, state.hitElapsed + delta);
      const progress = state.hitElapsed / this.dummyHitDuration;
      const pulse = Math.sin(progress * Math.PI);
      dummy.position.copy(state.baseGroundPosition).addScaledVector(state.groundNormal, pulse * state.hitLift);
      dummy.rotation.copy(state.baseRotation);
      dummy.rotation.z += Math.sin(progress * Math.PI * 2.2) * 0.075 * (1 - progress);
      dummy.rotation.x += Math.sin(progress * Math.PI * 1.6) * 0.035 * (1 - progress);
      dummy.scale.setScalar(1 + pulse * 0.035);
      const flash = Math.max(0, 1 - progress * 4.2);
      for (const entry of state.materials) {
        entry.material.color.copy(entry.color).lerp(new THREE.Color('#ffffff'), flash);
        entry.material.emissive.copy(entry.emissive).lerp(new THREE.Color('#ffffff'), flash * 0.85);
        entry.material.emissiveIntensity = entry.emissiveIntensity + flash * 0.8;
      }
      if (progress >= 1) {
        for (const entry of state.materials) {
          entry.material.color.copy(entry.color);
          entry.material.emissive.copy(entry.emissive);
          entry.material.emissiveIntensity = entry.emissiveIntensity;
        }
      }
    }
  }

  private spawnDamageNumber(dummy: THREE.Group, damage: number, critical: boolean) {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 256;
    const context = canvas.getContext('2d');
    if (!context) return;
    const label = String(Math.round(damage));
    const fontSize = critical ? 116 : 96;
    context.font = '900 ' + fontSize + 'px Arial, sans-serif';
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.lineJoin = 'round';
    context.lineWidth = critical ? 18 : 16;
    context.strokeStyle = '#080b0d';
    context.fillStyle = critical ? '#ffd83d' : '#ffffff';
    context.strokeText(label, 256, 132);
    context.fillText(label, 256, 132);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    const material = new THREE.SpriteMaterial({
      map: texture, transparent: true, depthTest: false, depthWrite: false
    });
    const sprite = new THREE.Sprite(material);
    const baseWidth = critical ? 2.35 : 1.85;
    const baseHeight = critical ? 1.18 : 0.94;
    sprite.scale.set(baseWidth, baseHeight, 1);
    sprite.renderOrder = 30;
    const anchors = dummy.userData.groundAnchors as { damageNumberY?: number } | undefined;
    if (anchors?.damageNumberY === undefined) return;
    const origin = dummy.localToWorld(new THREE.Vector3(0, anchors.damageNumberY, 0));
    this.camera.updateMatrixWorld(true);
    const right = new THREE.Vector3().setFromMatrixColumn(this.camera.matrixWorld, 0).normalize();
    const up = new THREE.Vector3().setFromMatrixColumn(this.camera.matrixWorld, 1).normalize();
    sprite.position.copy(origin);
    this.scene.add(sprite);
    this.damageNumbers.push({ sprite, elapsed: 0, duration: 0.92, origin, right, up, baseWidth, baseHeight });
  }

  private updateDamageNumbers(delta: number) {
    for (let i = this.damageNumbers.length - 1; i >= 0; i--) {
      const item = this.damageNumbers[i];
      item.elapsed += delta;
      const t = Math.min(1, item.elapsed / item.duration);
      // Rise, arc across, then descend: a single-stroke lowercase "n".
      const x = -0.34 + 0.68 * t;
      const y = t < 0.2
        ? 0.52 * (t / 0.2)
        : 0.52 - 0.46 * Math.pow((t - 0.2) / 0.8, 1.55);
      const bounce = Math.sin(Math.min(1, t * 1.8) * Math.PI) * 0.055;
      item.sprite.position.copy(item.origin)
        .addScaledVector(item.right, x)
        .addScaledVector(item.up, y + bounce);
      item.sprite.material.opacity = Math.max(0, 1 - Math.pow(t, 1.45));
      const scale = 1 + Math.sin(Math.min(1, t * 3) * Math.PI) * 0.08;
      item.sprite.scale.set(item.baseWidth * scale, item.baseHeight * scale, 1);
      if (t >= 1) {
        this.scene.remove(item.sprite);
        item.sprite.material.map?.dispose();
        item.sprite.material.dispose();
        this.damageNumbers.splice(i, 1);
      }
    }
  }

  private triggerCameraShake(strength: number, duration: number) {
    this.cameraShakeElapsed = 0;
    this.cameraShakeDuration = duration;
    this.cameraShakeStrength = Math.max(this.cameraShakeStrength, strength);
  }

  private animate = (now: number) => {
    this.frame = requestAnimationFrame(this.animate);
    const delta = Math.min(0.05, (now - this.lastFrameTime) / 1000);
    this.lastFrameTime = now;
    this.updateHeldMouseMovement();
    this.playerCharacter?.update(delta);
    const movementStart = this.playerCharacter?.position.clone() ?? null;
    this.updatePlayerMovement(delta);
    this.measuredMovementSpeed = movementStart && this.playerCharacter && delta > 0
      ? movementStart.distanceTo(this.playerCharacter.position) / delta
      : 0;
    const target = this.targetApproachTarget;
    const targetInRange = Boolean(target && this.getCombatTargets().includes(target)
      && this.targetDistance(target) <= GameScene.ATTACK_RANGE);
    if (targetInRange && target && this.playerCharacter) {
      const dx = target.position.x - this.playerCharacter.position.x;
      const dz = target.position.z - this.playerCharacter.position.z;
      this.playerCharacter.setFacing(Math.atan2(dx, dz));
      if (this.attackOnArrival && this.playerCharacter.canStartAttack) {
        this.requestAttack();
        if (this.playerCharacter.isAttacking) this.attackOnArrival = false;
      } else if (this.attackHeld && this.playerCharacter.canStartAttack) {
        this.requestAttack();
      }
    } else if (!target && this.attackHeld && this.playerCharacter?.canStartAttack) {
      this.requestAttack();
    }
    this.updateDummyHit(delta);
    this.updateTrainingDummyHealthBars();
    this.updateDamageNumbers(delta);
    if (this.cameraShakeElapsed < this.cameraShakeDuration) this.cameraShakeElapsed += delta;
    else this.cameraShakeStrength = 0;
    if (this.developerMode) this.updateDeveloperCameraPan(delta);
    else this.updateCameraFollow();
    // Use the updated camera and player position so a stationary pointer keeps
    // aiming at the same screen-space point while the knight repositions.
    if (this.skillAimActive && this.skillAimMode === 'mouse' && this.skillAimPointerValid) {
      this.updateSkillAim(this.skillAimPointerX, this.skillAimPointerY);
    }
    this.updateSkillAimIndicator();
    this.applyCameraShake();
    this.renderer.render(this.scene, this.camera);
  };

  private updatePlayerMovement(deltaSeconds: number) {
    const player = this.playerCharacter;
    if (this.developerMode || !player || deltaSeconds <= 0) return;
    // Mouse & Keyboard normally uses cursor steering, but WASD remains active
    // alongside Cleave aim and its committed hit/recovery phase.
    const skillAimAllowsMovement = this.skillAimActive
      && Boolean(getSkillDefinition(this.skillAimSkillId)?.movement.allowInputWhileAiming);
    const keyboardMovement = this.controlSettings.desktopProfile === 'keyboard-only'
      || skillAimAllowsMovement || this.skillAimKeyboardMovementActive || player.allowsMovementInputDuringSkill;
    const hasKeyboardMove = keyboardMovement && ['w', 'a', 's', 'd'].some(key => this.heldKeys.has(key));
    const hasDirectMove = hasKeyboardMove || this.virtualStick.lengthSq() > 0.01
      || this.mouseSteerDirection.lengthSq() > 0.01;
    const target = this.targetApproachTarget;
    const targetIsValid = Boolean(target && this.getCombatTargets().includes(target));
    if (target && !targetIsValid) {
      this.targetApproachTarget = null;
      this.attackOnArrival = false;
    }
    if (targetIsValid && target && this.targetDistance(target) <= GameScene.ATTACK_RANGE) {
      this.moveTarget = null;
      this.moveWaypoints.length = 0;
    }
    if (player.isMovementLocked && player.isAttacking && !player.canCancelAttack) return;
    if (player.isMovementLocked && player.isAttacking && player.canCancelAttack) {
      const hasMoveIntent = hasDirectMove || this.moveTarget !== null || this.moveWaypoints.length > 0
        || Boolean(targetIsValid && target && this.targetDistance(target) > GameScene.ATTACK_RANGE);
      if (hasMoveIntent) player.cancelAttack();
      else return;
    }
    const direction = new THREE.Vector3();
    if (hasDirectMove) {
      this.camera.updateMatrixWorld(true);
      const screenRight = new THREE.Vector3().setFromMatrixColumn(this.camera.matrixWorld, 0);
      screenRight.y = 0;
      screenRight.normalize();
      const screenUp = new THREE.Vector3().setFromMatrixColumn(this.camera.matrixWorld, 1);
      screenUp.y = 0;
      screenUp.normalize();
      if (keyboardMovement && this.heldKeys.has('d')) direction.add(screenRight);
      if (keyboardMovement && this.heldKeys.has('a')) direction.sub(screenRight);
      if (keyboardMovement && this.heldKeys.has('w')) direction.add(screenUp);
      if (keyboardMovement && this.heldKeys.has('s')) direction.sub(screenUp);
      direction.addScaledVector(screenRight, this.virtualStick.x);
      direction.addScaledVector(screenUp, this.virtualStick.y);
      direction.add(this.mouseSteerDirection);
      this.moveTarget = null;
      this.moveWaypoints.length = 0;
      this.targetApproachTarget = null;
      this.attackOnArrival = false;
    } else if (this.moveWaypoints.length) {
      while (this.moveWaypoints.length) {
        const waypoint = this.moveWaypoints[0];
        const dx = waypoint.x - player.position.x;
        const dz = waypoint.z - player.position.z;
        if (Math.hypot(dx, dz) > 0.18) {
          direction.set(dx, 0, dz);
          break;
        }
        this.moveWaypoints.shift();
      }
      if (!this.moveWaypoints.length) this.moveTarget = null;
    } else if (this.moveTarget) {
      const dx = this.moveTarget.x - player.position.x;
      const dz = this.moveTarget.z - player.position.z;
      if (Math.hypot(dx, dz) <= 0.18) this.moveTarget = null;
      else direction.set(dx, 0, dz);
    }
    const moving = direction.lengthSq() > 0.0001;
    player.setMoving(moving, !this.heldKeys.has('shift'));
    if (!moving) {
      this.updateSoftLock();
      return;
    }
    direction.normalize();
    const from = player.position;
    const speed = 9.0 * player.stats.getSnapshot().moveSpeedMultiplier;
    const step = speed * deltaSeconds;
    const destinationX = from.x + direction.x * step;
    const destinationZ = from.z + direction.z * step;
    const resolved = this.collisionWorld
      ? this.collisionWorld.move(from.x, from.z, destinationX, destinationZ, 0.35)
      : { x: destinationX, z: destinationZ };
    const ground = this.groundSurfaceSystem?.sampleAt(resolved.x, resolved.z, player.groundSurfaceId);
    if (!ground) {
      player.setMoving(false);
      return;
    }
    player.setPosition(ground);
    player.setFacing(Math.atan2(direction.x, direction.z));
    if (this.moveTarget && Math.hypot(resolved.x - from.x, resolved.z - from.z) < 0.0005) {
      this.moveTarget = null;
    }
    this.updateSoftLock();
  }

  setDeveloperMode(enabled: boolean) {
    this.finishSkillAim(false);
    this.developerMode = enabled;
    this.setAttackHeld(false);
    this.heldKeys.clear();
    this.virtualStick.set(0, 0);
    this.virtualStickSuppressedUntilNeutral = false;
    this.moveTarget = null;
    this.moveWaypoints.length = 0;
    this.selectedAttackTarget = null;
    this.targetApproachTarget = null;
    this.attackOnArrival = false;
    this.mouseMoveHeld = false;
    this.mousePointerId = null;
    this.mouseSteerDirection.set(0, 0, 0);
    if (!enabled) this.renderer.domElement.focus({ preventScroll: true });
    if (enabled && this.playerCharacter) {
      this.cameraTarget.set(
        this.playerCharacter.position.x,
        this.playerCharacter.position.y + this.playerCharacter.getVisualHeight() * 0.6,
        this.playerCharacter.position.z
      );
      this.camera.position.copy(this.cameraTarget).add(this.cameraOffset);
      this.camera.lookAt(this.cameraTarget);
    }
  }

  getDebugStats() {
    return { ...this.debugStats };
  }

  /** Live input and movement state for the optional cross-mode diagnostics overlay. */
  getInputDebugState() {
    const player = this.playerCharacter;
    return {
      lastInputEvent: this.lastInputEvent,
      inputAgeMs: this.lastInputEventAt ? Math.max(0, performance.now() - this.lastInputEventAt) : null,
      lastPointerEvent: this.lastPointerEvent,
      pointerAgeMs: this.lastPointerEventAt ? Math.max(0, performance.now() - this.lastPointerEventAt) : null,
      pointerX: Math.round(this.lastPointerX),
      pointerY: Math.round(this.lastPointerY),
      mouseMoveHeld: this.mouseMoveHeld,
      mouseSteerPointerTracked: this.mousePointerId !== null,
      mouseSteerMagnitude: Number(this.mouseSteerDirection.length().toFixed(2)),
      heldKeys: [...this.heldKeys].sort().join(' ') || '—',
      virtualStickMagnitude: Number(this.virtualStick.length().toFixed(2)),
      moveTargetActive: this.moveTarget !== null || this.moveWaypoints.length > 0,
      skillAimActive: this.skillAimActive,
      skillAimMode: this.skillAimMode ?? '—',
      movementLocked: player?.isMovementLocked ?? false,
      playerAttacking: player?.isAttacking ?? false,
      movementSpeed: Number(this.measuredMovementSpeed.toFixed(2)),
      movementResetReason: this.lastMovementResetReason
    };
  }

  getPlayerStats() {
    return this.playerCharacter?.stats.getSnapshot() ?? null;
  }

  allocatePlayerAttribute(attribute: AttributeName) {
    return this.playerCharacter?.stats.allocateAttribute(attribute) ?? false;
  }

  /** Free stat editing is available only while Developer Mode is active. */
  setDeveloperPlayerStats(attributes: Partial<Record<AttributeName, number>>, bonuses: Partial<ItemStatBonuses>) {
    if (!this.developerMode || !this.playerCharacter) return false;
    this.playerCharacter.stats.setDeveloperOverrides(attributes, bonuses);
    return true;
  }

  adjustZoom(delta: number) {
    if (!Number.isFinite(delta) || delta === 0) return;
    this.zoomLevel = THREE.MathUtils.clamp(this.zoomLevel + delta, 0.6, 3.5);
    this.updateFrustum();
  }

  resetZoom() {
    this.zoomLevel = 1;
    this.updateFrustum();
  }

  changeRealm() {
    this.buildRealm((this.realmIndex + 1) % 3);
  }

  dispose() {
    cancelAnimationFrame(this.frame);
    this.finishSkillAim(false);
    window.removeEventListener('keydown', this.suppressBrowserDefaults, true);
    window.removeEventListener('keydown', this.keyDown);
    window.removeEventListener('keyup', this.keyUp);
    window.removeEventListener('pointerdown', this.trackPointerInput);
    window.removeEventListener('pointermove', this.trackPointerInput);
    window.removeEventListener('pointerup', this.trackPointerInput);
    window.removeEventListener('pointercancel', this.trackPointerInput);
    window.removeEventListener('lostpointercapture', this.trackPointerInput);
    window.removeEventListener('blur', this.clearKeys);
    this.resizeObserver.disconnect();
    this.playerCharacter?.dispose();
    this.damageNumbers.forEach(item => {
      this.scene.remove(item.sprite);
      item.sprite.material.map?.dispose();
      item.sprite.material.dispose();
    });
    this.damageNumbers.length = 0;
    this.clearTrainingDummies();
    this.collisionWorld = null;
    this.groundSurfaceSystem = null;
    this.skillAimIndicator.traverse(object => {
      const renderable = object as THREE.Mesh;
      if (!('geometry' in renderable) || !('material' in renderable)) return;
      renderable.geometry.dispose();
      const materials = Array.isArray(renderable.material) ? renderable.material : [renderable.material];
      materials.forEach(material => material.dispose());
    });
    this.skillAimIndicator.removeFromParent();
    this.unbindCanvasBrowserGuards(this.renderer.domElement);
    this.unbindCanvasTouchControls(this.renderer.domElement);
    this.renderer.domElement.removeEventListener('wheel', this.wheel);
    this.renderer.domElement.removeEventListener('pointerdown', this.canvasPointerDown);
    this.renderer.domElement.removeEventListener('pointerup', this.canvasPointerUp);
    this.renderer.domElement.removeEventListener('pointercancel', this.canvasPointerUp);
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
