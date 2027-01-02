import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { CharacterStats } from '../combat/CharacterStats';
import { SkillCooldowns } from '../combat/SkillCooldowns';
import { SkillActionLock } from '../combat/SkillActionLock';

/**
 * Owns the player model and its animation mixer. Movement is intentionally
 * kept separate so input/controller profiles can be added without coupling
 * them to the GLTF asset-loading lifecycle.
 */
export class PlayerCharacter {
  readonly stats = new CharacterStats();
  private readonly skillCooldowns = new SkillCooldowns();
  private readonly skillActionLock = new SkillActionLock();
  private basicAttackCooldownRemainingSeconds = 0;
  private basicAttackCooldownDurationSeconds = 0;
  private readonly root = new THREE.Group();
  private mixer: THREE.AnimationMixer | null = null;
  private disposed = false;
  private loaded = false;
  private idleAction: THREE.AnimationAction | null = null;
  private walkAction: THREE.AnimationAction | null = null;
  private runAction: THREE.AnimationAction | null = null;
  private attackAction: THREE.AnimationAction | null = null;
  private cleaveAction: THREE.AnimationAction | null = null;
  private whirlwindAction: THREE.AnimationAction | null = null;
  private model: THREE.Object3D | null = null;
  private activeSkillAllowsMovement = false;
  private whirlwindSpinModel: THREE.Object3D | null = null;
  private whirlwindSpinStartY = 0;
  private whirlwindSpinElapsedSeconds = 0;
  private readonly whirlwindSpinDurationSeconds = 0.72;
  private activeSkillAction: THREE.AnimationAction | null = null;
  private activeSkillId: string | null = null;
  private activeSkillImpactHandler: (() => void) | null = null;
  private activeSkillImpactFraction = 0.34;
  private activeAction: THREE.AnimationAction | null = null;
  private attackLocked = false;
  private moving = false;
  private running = true;
  private attackImpactTriggered = false;
  private attackImpactHandler: (() => void) | null = null;
  private sword: THREE.Object3D | null = null;
  private trailMesh: THREE.Mesh | null = null;
  private trailGeometry: THREE.BufferGeometry | null = null;
  private readonly trailSamples: Array<{ position: THREE.Vector3; bladeDirection: THREE.Vector3; age: number }> = [];
  private readonly trailLifetime = 0.36;
  private readonly maxTrailSamples = 32;
  private skillImpactEffect: {
    group: THREE.Group;
    elapsed: number;
    duration: number;
    fadeMaterials: Array<{ material: THREE.Material; baseOpacity: number }>;
  } | null = null;
  /** After the impact frame, movement input can cancel the remaining attack recovery. */
  private attackCancelable = false;

  constructor(
    private readonly scene: THREE.Scene,
    x: number,
    z: number,
    private readonly onStatus: (message: string) => void = () => undefined
  ) {
    this.root.name = 'EchoRealms_Player';
    this.root.position.set(x, 0.25, z);
    this.scene.add(this.root);
    // A dynamic ribbon is updated from the sword tip's world-space motion each frame.
    const trailPositions = new Float32Array(this.maxTrailSamples * 2 * 3);
    const trailColors = new Float32Array(this.maxTrailSamples * 2 * 3);
    const trailIndices: number[] = [];
    for (let i = 0; i < this.maxTrailSamples - 1; i++) {
      const a = i * 2;
      trailIndices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
    this.trailGeometry = new THREE.BufferGeometry();
    this.trailGeometry.setAttribute('position', new THREE.BufferAttribute(trailPositions, 3).setUsage(THREE.DynamicDrawUsage));
    this.trailGeometry.setAttribute('color', new THREE.BufferAttribute(trailColors, 3).setUsage(THREE.DynamicDrawUsage));
    this.trailGeometry.setIndex(trailIndices);
    this.trailGeometry.setDrawRange(0, 0);
    const trailMaterial = new THREE.MeshBasicMaterial({
      color: '#bfeaff', vertexColors: true, transparent: true, opacity: 0.9,
      depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending
    });
    this.trailMesh = new THREE.Mesh(this.trailGeometry, trailMaterial);
    this.trailMesh.name = 'Sword_Tip_Trailing_Ribbon';
    this.trailMesh.frustumCulled = false;
    this.trailMesh.renderOrder = 5;
    this.scene.add(this.trailMesh);
    const shadowCanvas=document.createElement('canvas');
    shadowCanvas.width=128;shadowCanvas.height=128;
    const context=shadowCanvas.getContext('2d');
    if(context){
      const gradient=context.createRadialGradient(64,64,5,64,64,62);
      gradient.addColorStop(0,'rgba(12,16,18,0.34)');
      gradient.addColorStop(0.45,'rgba(12,16,18,0.19)');
      gradient.addColorStop(1,'rgba(12,16,18,0)');
      context.fillStyle=gradient;context.fillRect(0,0,128,128);
      const texture=new THREE.CanvasTexture(shadowCanvas);
      const shadow=new THREE.Mesh(
        new THREE.PlaneGeometry(1.45,1.05),
        new THREE.MeshBasicMaterial({map:texture,transparent:true,depthWrite:false,opacity:0.8})
      );
      shadow.name='Knight_Contact_Shadow';
      shadow.rotation.x=-Math.PI/2;
      shadow.position.y=0.008;
      shadow.renderOrder=1;
      this.root.add(shadow);
    }
    this.onStatus('Player: loading Knight model…');

    const loader = new GLTFLoader();
    loader.load(
      '/assets/characters/player/knight.glb',
      gltf => {
        if (this.disposed) {
          this.disposeObject(gltf.scene);
          return;
        }

        const model = gltf.scene;
        this.model = model;
        model.name = 'Knight_Model';
        model.updateMatrixWorld(true);
        const initialBounds = new THREE.Box3().setFromObject(model);
        const initialSize = initialBounds.getSize(new THREE.Vector3());
        if (initialBounds.isEmpty() || initialSize.y < 0.001) {
          this.onStatus('Player: Knight model has invalid geometry bounds.');
          return;
        }

        model.scale.setScalar(2.0 / initialSize.y);
        model.updateMatrixWorld(true);
        const bounds = new THREE.Box3().setFromObject(model);
        model.position.y -= bounds.min.y;

        model.traverse(object => {
          if (!(object instanceof THREE.Mesh)) return;
          object.castShadow = true;
          object.receiveShadow = true;
          object.frustumCulled = true;
        });

        this.root.add(model);
        this.attachEquipment(model);
        this.mixer = new THREE.AnimationMixer(model);
        this.mixer.addEventListener('finished', this.onAnimationFinished);

        const idleClip = gltf.animations.find(clip => /idle/i.test(clip.name));
        const walkClip = gltf.animations.find(clip => /walk/i.test(clip.name));
        const runClip = gltf.animations.find(clip => /run/i.test(clip.name));
        const attackClip = gltf.animations.find(clip => /melee.*attack|attack.*slice/i.test(clip.name));
        const cleaveClip = gltf.animations.find(clip => /cleave|heavy.*attack|great.*swing|overhead.*attack|power.*slash/i.test(clip.name));
        const whirlwindClip = gltf.animations.find(clip => /whirlwind|spin|360|twirl/i.test(clip.name));
        this.idleAction = idleClip ? this.mixer.clipAction(idleClip) : null;
        this.walkAction = walkClip ? this.mixer.clipAction(walkClip) : null;
        this.runAction = runClip ? this.mixer.clipAction(runClip) : null;
        this.attackAction = attackClip ? this.mixer.clipAction(attackClip) : null;
        this.cleaveAction = cleaveClip ? this.mixer.clipAction(cleaveClip) : null;
        this.whirlwindAction = whirlwindClip ? this.mixer.clipAction(whirlwindClip) : null;
        this.activeAction = this.idleAction ?? this.walkAction ?? this.runAction;
        this.activeAction?.reset().fadeIn(0.18).play();
        this.loaded = true;
        this.onStatus(`Player: Knight ready · ${idleClip ? 'idle' : 'no idle'} / ${walkClip ? 'walk' : 'no walk'} / ${runClip ? 'run' : 'no run'} / ${attackClip ? 'attack ready' : 'no attack clip'} / ${cleaveClip ? 'cleave clip ready' : 'cleave uses heavy fallback'} / ${whirlwindClip ? 'whirlwind clip ready' : 'whirlwind uses procedural spin'} · ${gltf.animations.length} clips`);
      },
      undefined,
      error => {
        if (this.disposed) return;
        console.error('[Echo Realms] Failed to load player character.', error);
        this.onStatus('Player: failed to load Knight model. Check the character asset path.');
      }
    );
  }

  private getLocomotionAction() {
    return !this.moving
      ? (this.idleAction ?? this.walkAction ?? this.runAction)
      : this.running
        ? (this.runAction ?? this.walkAction ?? this.idleAction)
        : (this.walkAction ?? this.runAction ?? this.idleAction);
  }

  private playLocomotion() {
    const nextAction = this.getLocomotionAction();
    if (!nextAction) return;
    if (nextAction !== this.activeAction) {
      nextAction.reset().fadeIn(0.12).play();
      this.activeAction?.fadeOut(0.12);
      this.activeAction = nextAction;
    }
    this.syncLocomotionTimeScale();
  }

  /** Keep the footstep cadence in sync with the actual movement-speed bonus. */
  private syncLocomotionTimeScale() {
    if (!this.activeAction || this.activeAction === this.attackAction || this.activeAction === this.activeSkillAction) return;
    const moveSpeed = this.stats.getSnapshot().moveSpeedMultiplier;
    this.activeAction.setEffectiveTimeScale(moveSpeed);
  }

  setMoving(moving: boolean, running = true) {
    if (!this.loaded) return;
    const changed = this.moving !== moving || (moving && this.running !== running);
    this.moving = moving;
    this.running = running;
    if (changed && !this.attackLocked) this.playLocomotion();
  }

  setAttackImpactHandler(handler: (() => void) | null) {
    this.attackImpactHandler = handler;
  }

  /**
   * Play the one-handed sword attack once.
   * Attack Speed is the sole basic-attack timing modifier: it scales both
   * animation playback and the interval before the next swing can begin.
   */
  attack() {
    if (!this.canStartAttack || !this.attackAction) return false;
    const attackSpeed = this.stats.getSnapshot().attackSpeedMultiplier;
    const baseAnimationDuration = this.attackAction.getClip().duration;
    this.basicAttackCooldownDurationSeconds = baseAnimationDuration / attackSpeed;
    this.basicAttackCooldownRemainingSeconds = this.basicAttackCooldownDurationSeconds;

    this.moving = false;
    this.attackLocked = true;
    this.attackCancelable = false;
    this.attackImpactTriggered = false;
    this.trailSamples.length = 0;
    this.updateTrailGeometry();
    this.attackAction.reset();
    this.attackAction.setEffectiveTimeScale(attackSpeed);
    this.attackAction.setLoop(THREE.LoopOnce, 1);
    this.attackAction.clampWhenFinished = true;
    this.attackAction.fadeIn(0.06).play();
    this.activeAction?.fadeOut(0.06);
    this.activeAction = this.attackAction;
    return true;
  }

  get isAttacking() {
    return this.attackLocked;
  }

  get canStartAttack() {
    return this.loaded && Boolean(this.attackAction)
      && !this.skillActionLock.isExclusiveActive
      && this.basicAttackCooldownRemainingSeconds <= 0;
  }

  get attackCooldownRemaining() {
    return this.basicAttackCooldownRemainingSeconds;
  }

  get attackCooldownDuration() {
    return this.basicAttackCooldownDurationSeconds;
  }

  /** True while an exclusive skill owns the character action. */
  get isUsingExclusiveSkill() {
    return this.skillActionLock.isExclusiveActive;
  }

  /** Exclusive actions normally lock movement; Whirlwind is deliberately mobile. */
  get isMovementLocked() {
    return this.attackLocked && !this.activeSkillAllowsMovement;
  }

  /** Check readiness before GameScene interrupts current movement or inputs. */
  canActivateExclusiveSkill(skillId: string) {
    const hasAnimation = skillId === 'whirlwind'
      ? Boolean(this.whirlwindAction || this.attackAction || this.cleaveAction)
      : Boolean(this.cleaveAction || this.attackAction);
    return this.loaded && hasAnimation
      && this.skillActionLock.canStart('exclusive')
      && this.skillCooldowns.isReady(skillId);
  }

  /**
   * Execute Cleave. Prefer a dedicated authored clip. If the GLB has no
   * dedicated Cleave/heavy-swing clip, slow the basic sword clip and give it
   * a wider gold trail so the skill remains visually distinct.
   */
  activateCleave(skillId: string, onImpact: () => void) {
    if (!this.canActivateExclusiveSkill(skillId)) return false;
    const action = this.cleaveAction ?? this.attackAction;
    if (!action || !this.skillActionLock.acquire(skillId, 'exclusive')) return false;

    this.interruptBasicAttack();
    this.activeSkillId = skillId;
    this.activeSkillAction = action;
    this.activeSkillImpactHandler = onImpact;
    this.activeSkillImpactFraction = this.cleaveAction ? 0.34 : 0.31;
    this.startSkillCooldown(skillId, 5.0);
    this.moving = false;
    this.attackLocked = true;
    this.attackCancelable = false;
    this.attackImpactTriggered = false;
    this.trailSamples.length = 0;
    this.updateTrailGeometry();
    action.reset();
    action.setEffectiveTimeScale(this.cleaveAction ? 1 : 0.84);
    action.setLoop(THREE.LoopOnce, 1);
    action.clampWhenFinished = true;
    action.fadeIn(0.055).play();
    this.activeAction?.fadeOut(0.055);
    this.activeAction = action;
    return true;
  }

  /**
   * Execute one quick 360-degree Whirlwind hit. Movement remains available at
   * normal player speed; target selection and facing are intentionally untouched.
   * Prefer an authored spin clip, otherwise rotate the model once over 0.72 s
   * while playing the available sword-attack clip.
   */
  activateWhirlwind(skillId: string, onImpact: () => void) {
    if (!this.canActivateExclusiveSkill(skillId)) return false;
    const action = this.whirlwindAction ?? this.attackAction ?? this.cleaveAction;
    if (!action || !this.skillActionLock.acquire(skillId, 'exclusive')) return false;

    this.interruptBasicAttack();
    this.activeSkillId = skillId;
    this.activeSkillAction = action;
    this.activeSkillImpactHandler = onImpact;
    this.activeSkillImpactFraction = 0.48;
    this.activeSkillAllowsMovement = true;
    this.startSkillCooldown(skillId, 4.0);
    this.attackLocked = true;
    this.attackCancelable = false;
    this.attackImpactTriggered = false;
    this.trailSamples.length = 0;
    this.updateTrailGeometry();

    this.whirlwindSpinElapsedSeconds = 0;
    this.whirlwindSpinModel = this.whirlwindAction ? null : this.model;
    this.whirlwindSpinStartY = this.model?.rotation.y ?? 0;
    action.reset();
    action.setEffectiveTimeScale(action.getClip().duration / this.whirlwindSpinDurationSeconds);
    action.setLoop(THREE.LoopOnce, 1);
    action.clampWhenFinished = true;
    action.fadeIn(0.045).play();
    this.activeAction?.fadeOut(0.045);
    this.activeAction = action;
    return true;
  }

  /** An exclusive skill interrupts an ordinary attack, including its recovery. */
  private interruptBasicAttack() {
    this.attackAction?.stop();
    if (this.activeAction === this.attackAction) this.activeAction = null;
    this.attackLocked = false;
    this.attackCancelable = false;
    this.attackImpactTriggered = false;
    this.trailSamples.length = 0;
    this.updateTrailGeometry();
  }

  private finishActiveSkill() {
    if (!this.activeSkillId) return;
    this.skillActionLock.release(this.activeSkillId);
    // LoopOnce + clampWhenFinished holds the final pose; fade it out before
    // returning to locomotion so the completed skill cannot remain blended in.
    this.activeSkillAction?.fadeOut(0.08);
    if (this.whirlwindSpinModel) this.whirlwindSpinModel.rotation.y = this.whirlwindSpinStartY;
    this.whirlwindSpinModel = null;
    this.whirlwindSpinElapsedSeconds = 0;
    this.activeSkillAllowsMovement = false;
    this.activeSkillId = null;
    this.activeSkillAction = null;
    this.activeSkillImpactHandler = null;
    this.attackLocked = false;
    this.attackCancelable = false;
    this.attackImpactTriggered = false;
    this.activeAction = null;
    this.playLocomotion();
    this.updateTrailGeometry();
  }

  /** Remaining time for a named active skill; basic attacks use Attack Speed instead. */
  getSkillCooldownRemaining(skillId: string) {
    return this.skillCooldowns.getRemaining(skillId);
  }

  /** Last started duration for a named active skill. */
  getSkillCooldownDuration(skillId: string) {
    return this.skillCooldowns.getDuration(skillId);
  }

  /** Configure a skill-specific cooldown scale without changing its animation. */
  setSkillCooldownScale(skillId: string, scale: number) {
    this.skillCooldowns.setCooldownScale(skillId, scale);
  }

  /** Start an active skill cooldown. CDR applies here, never to the basic attack. */
  startSkillCooldown(skillId: string, baseDurationSeconds: number, minimumDurationSeconds = 0.05) {
    const cooldownReduction = this.stats.getSnapshot().cooldownReduction;
    return this.skillCooldowns.start(skillId, baseDurationSeconds, cooldownReduction, minimumDurationSeconds);
  }

  get canCancelAttack() {
    return this.attackLocked && this.attackCancelable;
  }

  cancelAttack() {
    if (!this.attackLocked || !this.attackCancelable) return false;
    this.attackLocked = false;
    this.attackCancelable = false;
    this.attackAction?.fadeOut(0.08);
    this.activeAction = null;
    this.playLocomotion();
    return true;
  }

  private onAnimationFinished = (event: { action: THREE.AnimationAction }) => {
    if (this.activeSkillId && event.action === this.activeSkillAction) {
      this.finishActiveSkill();
      return;
    }
    if (event.action !== this.attackAction) return;
    this.attackLocked = false;
    this.attackCancelable = false;
    this.attackAction?.fadeOut(0.08);
    this.activeAction = null;
    this.playLocomotion();
  };

  private attachEquipment(model: THREE.Object3D) {
    const bones: THREE.Bone[] = [];
    model.traverse(object => { if (object instanceof THREE.Bone) bones.push(object); });
    const normalized = (name: string) => name.toLowerCase().replace(/[^a-z]/g, '');
    const rightHand = bones.find(bone => {
      const name = normalized(bone.name);
      return name.endsWith('handr') || name.endsWith('righthand') || name.includes('handright');
    });
    model.updateMatrixWorld(true);
    const modelWorldQuaternion = model.getWorldQuaternion(new THREE.Quaternion());
    const modelWorldInverse = modelWorldQuaternion.clone().invert();
    const alignToModel = (item: THREE.Object3D, hand: THREE.Bone, desiredModelRotation: THREE.Quaternion) => {
      hand.updateWorldMatrix(true, false);
      const handWorldQuaternion = hand.getWorldQuaternion(new THREE.Quaternion());
      const handRelativeRotation = modelWorldInverse.clone().multiply(handWorldQuaternion);
      item.quaternion.copy(handRelativeRotation.invert().multiply(desiredModelRotation));
    };

    if (rightHand) {
      const sword = this.createSword();
      this.sword = sword;
      sword.name = 'Knight_Sword';
      sword.scale.setScalar(2);
      alignToModel(sword, rightHand, new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, 0, 0)));
      sword.position.set(0, -0.035, 0.025);
      rightHand.add(sword);
    } else {
      console.warn('[Echo Realms] Could not find the Knight right-hand bone for sword attachment.', bones.map(bone => bone.name));
    }
  }

  private createSword() {
    const sword = new THREE.Group();
    const steel = new THREE.MeshStandardMaterial({ color: '#c7d5dc', metalness: 0.72, roughness: 0.32 });
    const darkSteel = new THREE.MeshStandardMaterial({ color: '#596b78', metalness: 0.55, roughness: 0.42 });
    const leather = new THREE.MeshStandardMaterial({ color: '#68452f', roughness: 0.82 });
    const gold = new THREE.MeshStandardMaterial({ color: '#d2a64b', metalness: 0.55, roughness: 0.38 });
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.43, 0.025), steel);
    blade.position.y = 0.31;
    blade.castShadow = true;
    sword.add(blade);
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.043, 0.12, 4), steel);
    tip.position.y = 0.585;
    tip.castShadow = true;
    sword.add(tip);
    const guard = new THREE.Mesh(new THREE.BoxGeometry(0.23, 0.055, 0.065), gold);
    guard.position.y = 0.075;
    guard.castShadow = true;
    sword.add(guard);
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.027, 0.027, 0.19, 6), leather);
    grip.position.y = -0.045;
    grip.castShadow = true;
    sword.add(grip);
    const pommel = new THREE.Mesh(new THREE.SphereGeometry(0.052, 6, 5), gold);
    pommel.position.y = -0.16;
    pommel.castShadow = true;
    sword.add(pommel);
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.034, 0.045, 6), darkSteel);
    collar.position.y = 0.105;
    sword.add(collar);
    return sword;
  }

  private updateTrailGeometry() {
    const geometry = this.trailGeometry;
    const mesh = this.trailMesh;
    if (!geometry || !mesh) return;
    const samples = this.trailSamples;
    const positions = geometry.getAttribute('position') as THREE.BufferAttribute;
    const colors = geometry.getAttribute('color') as THREE.BufferAttribute;
    const count = Math.min(samples.length, this.maxTrailSamples);
    const skillColor = this.activeSkillId === 'cleave'
      ? { r: 1, g: 0.91, b: 0.62 }
      : { r: 1, g: 0.68, b: 0.34 };
    for (let i = 0; i < count; i++) {
      const sample = samples[i];
      const progress = i / Math.max(count - 1, 1);
      const ageFade = THREE.MathUtils.clamp(1 - sample.age / this.trailLifetime, 0, 1);
      const skillRibbonWidth = this.activeSkillId === 'cleave' ? 0.48
        : this.activeSkillId === 'whirlwind' ? 0.38 : 0;
      const taper = 0.025 + (this.activeSkillId ? skillRibbonWidth : 0.075) * progress;
      const tangent = i < count - 1
        ? samples[i + 1].position.clone().sub(sample.position)
        : (count > 1 ? sample.position.clone().sub(samples[i - 1].position) : new THREE.Vector3(0, 0, 1));
      if (tangent.lengthSq() < 0.000001) tangent.set(0, 0, 1);
      tangent.normalize();
      const side = sample.bladeDirection.clone().cross(tangent);
      if (side.lengthSq() < 0.000001) side.set(1, 0, 0);
      side.normalize().multiplyScalar(taper * ageFade);
      const left = sample.position.clone().add(side);
      const right = sample.position.clone().sub(side);
      positions.setXYZ(i * 2, left.x, left.y, left.z);
      positions.setXYZ(i * 2 + 1, right.x, right.y, right.z);
      const brightness = ageFade * (0.35 + 0.65 * progress);
      if (this.activeSkillId) {
        colors.setXYZ(i * 2, brightness * skillColor.r, brightness * skillColor.g, brightness * skillColor.b);
        colors.setXYZ(i * 2 + 1, brightness * skillColor.r, brightness * skillColor.g, brightness * skillColor.b);
      } else {
        colors.setXYZ(i * 2, brightness, brightness, brightness);
        colors.setXYZ(i * 2 + 1, brightness, brightness, brightness);
      }
    }
    positions.needsUpdate = true;
    colors.needsUpdate = true;
    geometry.setDrawRange(0, Math.max(0, (count - 1) * 6));
    mesh.visible = count > 1;
  }

  /** Spawn a high-contrast, three-dimensional skill accent at the animation-timed hit frame. */
  private spawnSkillImpactEffect(skillId: string) {
    if (skillId !== 'cleave' && skillId !== 'whirlwind') return;
    if (this.skillImpactEffect) {
      this.scene.remove(this.skillImpactEffect.group);
      this.disposeObject(this.skillImpactEffect.group);
      this.skillImpactEffect = null;
    }

    const isCleave = skillId === 'cleave';
    const group = new THREE.Group();
    group.name = isCleave ? 'Cleave_Impact_Effect' : 'Whirlwind_Impact_Effect';
    group.position.set(this.root.position.x, 0.025, this.root.position.z);
    group.rotation.y = this.root.rotation.y;
    const fadeMaterials: Array<{ material: THREE.Material; baseOpacity: number }> = [];
    const addFadeMaterial = <T extends THREE.Material & { opacity: number }>(material: T, opacity: number) => {
      material.transparent = true;
      material.opacity = opacity;
      material.depthWrite = false;
      material.depthTest = false;
      material.toneMapped = false;
      fadeMaterials.push({ material, baseOpacity: opacity });
      return material;
    };

    // Both skills get a large ground-plane sweep that remains visible over floor
    // materials. Cleave uses a forward arc; Whirlwind fills the full circle.
    const arcStart = isCleave ? 0.28 : 0;
    const arcLength = isCleave ? 2.58 : Math.PI * 2;
    const groundGeometry = new THREE.RingGeometry(
      isCleave ? 1.0 : 1.38,
      isCleave ? 2.05 : 2.0,
      isCleave ? 48 : 64,
      1,
      arcStart,
      arcLength
    );
    const groundMaterial = addFadeMaterial(new THREE.MeshBasicMaterial({
      color: isCleave ? '#ffcf65' : '#ffad45',
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide
    }), 0.98);
    const groundArc = new THREE.Mesh(groundGeometry, groundMaterial);
    groundArc.rotation.x = -Math.PI / 2;
    groundArc.position.y = 0.025;
    groundArc.renderOrder = 40;
    group.add(groundArc);

    // The defining Cleave shape is a bright upright blade arc at chest height,
    // not merely a thin ring lying flat against the floor.
    if (isCleave) {
      const slashGeometry = new THREE.RingGeometry(0.86, 1.72, 48, 1, 0.28, 2.58);
      const slashMaterial = addFadeMaterial(new THREE.MeshBasicMaterial({
        color: '#fff2bd',
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide
      }), 1);
      const slash = new THREE.Mesh(slashGeometry, slashMaterial);
      slash.position.set(0, 1.28, 0.72);
      slash.renderOrder = 42;
      group.add(slash);

      const edgeGeometry = new THREE.RingGeometry(1.65, 1.88, 48, 1, 0.28, 2.58);
      const edgeMaterial = addFadeMaterial(new THREE.MeshBasicMaterial({
        color: '#ff9d35',
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide
      }), 0.82);
      const edge = new THREE.Mesh(edgeGeometry, edgeMaterial);
      edge.position.set(0, 1.28, 0.72);
      edge.renderOrder = 41;
      group.add(edge);
    } else {
      // Whirlwind gets a waist-height circular blade band as well as its floor ring.
      const haloGeometry = new THREE.TorusGeometry(1.55, 0.16, 10, 64);
      const haloMaterial = addFadeMaterial(new THREE.MeshBasicMaterial({
        color: '#ffe3a0',
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide
      }), 0.95);
      const halo = new THREE.Mesh(haloGeometry, haloMaterial);
      halo.rotation.x = Math.PI / 2;
      halo.position.y = 1.02;
      halo.renderOrder = 42;
      group.add(halo);

      const innerHaloGeometry = new THREE.TorusGeometry(1.08, 0.075, 8, 48);
      const innerHaloMaterial = addFadeMaterial(new THREE.MeshBasicMaterial({
        color: '#ff9d35',
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide
      }), 0.82);
      const innerHalo = new THREE.Mesh(innerHaloGeometry, innerHaloMaterial);
      innerHalo.rotation.x = Math.PI / 2;
      innerHalo.position.y = 0.78;
      innerHalo.renderOrder = 41;
      group.add(innerHalo);
    }

    const sparkPositions: number[] = [];
    const sparkCount = isCleave ? 22 : 36;
    for (let i = 0; i < sparkCount; i++) {
      const t = i / sparkCount;
      if (isCleave) {
        const angle = 0.28 + t * 2.58;
        const radius = 1.72 + (i % 4) * 0.11;
        sparkPositions.push(-Math.cos(angle) * radius, 1.28 + Math.sin(angle) * radius, 0.78 + (i % 3) * 0.035);
      } else {
        const angle = t * Math.PI * 2;
        const radius = 1.68 + (i % 4) * 0.13;
        sparkPositions.push(Math.sin(angle) * radius, 0.3 + (i % 5) * 0.27, Math.cos(angle) * radius);
      }
    }
    const sparkGeometry = new THREE.BufferGeometry();
    sparkGeometry.setAttribute('position', new THREE.Float32BufferAttribute(sparkPositions, 3));
    const sparkMaterial = addFadeMaterial(new THREE.PointsMaterial({
      color: '#fff4d1',
      size: isCleave ? 0.24 : 0.2,
      sizeAttenuation: true,
      blending: THREE.AdditiveBlending
    }), 1);
    const sparks = new THREE.Points(sparkGeometry, sparkMaterial);
    sparks.renderOrder = 43;
    group.add(sparks);

    this.scene.add(group);
    this.skillImpactEffect = {
      group,
      elapsed: 0,
      duration: isCleave ? 0.72 : 0.9,
      fadeMaterials
    };
  }

  private updateSkillImpactEffect(deltaSeconds: number) {
    const effect = this.skillImpactEffect;
    if (!effect) return;
    effect.elapsed += deltaSeconds;
    const progress = THREE.MathUtils.clamp(effect.elapsed / effect.duration, 0, 1);
    const expansion = 0.82 + progress * (effect.group.name === 'Cleave_Impact_Effect' ? 0.72 : 0.9);
    effect.group.scale.setScalar(expansion);
    // Follow the player during Whirlwind so the circular band stays around the
    // moving character; Cleave retains the exact strike origin and facing.
    if (effect.group.name === 'Whirlwind_Impact_Effect') {
      effect.group.position.x = this.root.position.x;
      effect.group.position.z = this.root.position.z;
      effect.group.rotation.y += deltaSeconds * 2.2;
    }
    for (const entry of effect.fadeMaterials) {
      const material = entry.material as THREE.Material & { opacity: number };
      material.opacity = entry.baseOpacity * (1 - progress);
    }
    if (progress >= 1) {
      this.scene.remove(effect.group);
      this.disposeObject(effect.group);
      this.skillImpactEffect = null;
    }
  }

  private sampleSwordTip(deltaSeconds: number) {
    if (!this.sword) return;
    this.sword.updateWorldMatrix(true, false);
    const tip = this.sword.localToWorld(new THREE.Vector3(0, 0.645, 0));
    const base = this.sword.localToWorld(new THREE.Vector3(0, 0.08, 0));
    const bladeDirection = tip.clone().sub(base).normalize();
    const previous = this.trailSamples[this.trailSamples.length - 1];
    if (!previous || previous.position.distanceToSquared(tip) > 0.000004) {
      this.trailSamples.push({ position: tip, bladeDirection, age: 0 });
      if (this.trailSamples.length > this.maxTrailSamples) this.trailSamples.shift();
    }
    for (const sample of this.trailSamples) sample.age += deltaSeconds;
    while (this.trailSamples.length && this.trailSamples[0].age > this.trailLifetime) this.trailSamples.shift();
    this.updateTrailGeometry();
  }

  update(deltaSeconds: number) {
    if (!this.loaded || deltaSeconds <= 0) return;
    this.basicAttackCooldownRemainingSeconds = Math.max(0, this.basicAttackCooldownRemainingSeconds - deltaSeconds);
    this.skillCooldowns.update(deltaSeconds);
    this.updateSkillImpactEffect(deltaSeconds);
    // Stats can change while the player is already moving, so refresh playback
    // speed continuously rather than only when switching idle/walk/run clips.
    this.syncLocomotionTimeScale();
    this.mixer?.update(deltaSeconds);
    if (this.whirlwindSpinModel) {
      this.whirlwindSpinElapsedSeconds = Math.min(this.whirlwindSpinDurationSeconds, this.whirlwindSpinElapsedSeconds + deltaSeconds);
      const progress = this.whirlwindSpinElapsedSeconds / this.whirlwindSpinDurationSeconds;
      this.whirlwindSpinModel.rotation.y = this.whirlwindSpinStartY + Math.PI * 2 * progress;
    }
    // Sample continuously during the actual swing, not at the impact event.
    const currentSwingAction = this.activeSkillId ? this.activeSkillAction : this.attackAction;
    if (this.attackLocked && currentSwingAction?.isRunning()) {
      this.sampleSwordTip(deltaSeconds);
    } else if (this.trailSamples.length) {
      for (const sample of this.trailSamples) sample.age += deltaSeconds;
      while (this.trailSamples.length && this.trailSamples[0].age > this.trailLifetime) this.trailSamples.shift();
      this.updateTrailGeometry();
    }
    if (this.activeSkillId && !this.attackImpactTriggered && this.activeSkillAction &&
        this.activeSkillAction.time >= this.activeSkillAction.getClip().duration * this.activeSkillImpactFraction) {
      this.attackImpactTriggered = true;
      this.spawnSkillImpactEffect(this.activeSkillId);
      this.activeSkillImpactHandler?.();
    } else if (this.attackLocked && !this.activeSkillId && !this.attackImpactTriggered && this.attackAction &&
        this.attackAction.time >= this.attackAction.getClip().duration * 0.24) {
      this.attackImpactTriggered = true;
      this.attackCancelable = true;
      this.attackImpactHandler?.();
    }
  }

  get position() {
    return this.root.position;
  }

  setPosition(x: number, z: number) {
    this.root.position.x = x;
    this.root.position.z = z;
  }

  setFacing(radians: number) {
    this.root.rotation.y = radians;
  }

  getFacing() {
    return this.root.rotation.y;
  }

  private disposeObject(object: THREE.Object3D) {
    object.traverse(child => {
      const renderable = child as THREE.Mesh | THREE.Points | THREE.Line;
      if (!('geometry' in renderable) || !('material' in renderable)) return;
      renderable.geometry.dispose();
      const materials = Array.isArray(renderable.material) ? renderable.material : [renderable.material];
      materials.forEach(material => material.dispose());
    });
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.mixer?.stopAllAction();
    this.mixer = null;
    this.idleAction = null;
    this.walkAction = null;
    this.runAction = null;
    this.attackAction = null;
    this.cleaveAction = null;
    this.whirlwindAction = null;
    this.model = null;
    this.whirlwindSpinModel = null;
    this.activeSkillAllowsMovement = false;
    this.activeSkillAction = null;
    this.activeSkillId = null;
    this.activeSkillImpactHandler = null;
    this.skillActionLock.reset();
    this.activeAction = null;
    this.attackLocked = false;
    this.attackCancelable = false;
    this.attackImpactHandler = null;
    this.sword = null;
    if (this.skillImpactEffect) {
      this.scene.remove(this.skillImpactEffect.group);
      this.disposeObject(this.skillImpactEffect.group);
      this.skillImpactEffect = null;
    }
    if (this.trailMesh) {
      this.trailMesh.removeFromParent();
      this.trailGeometry?.dispose();
      const material = this.trailMesh.material;
      if (Array.isArray(material)) material.forEach(item => item.dispose());
      else material.dispose();
    }
    this.trailMesh = null;
    this.trailGeometry = null;
    this.trailSamples.length = 0;
    this.disposeObject(this.root);
    this.root.removeFromParent();
  }
}
