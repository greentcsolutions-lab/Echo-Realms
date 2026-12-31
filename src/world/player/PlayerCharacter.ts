import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { CharacterStats } from '../combat/CharacterStats';

/**
 * Owns the player model and its animation mixer. Movement is intentionally
 * kept separate so input/controller profiles can be added without coupling
 * them to the GLTF asset-loading lifecycle.
 */
export class PlayerCharacter {
  readonly stats = new CharacterStats();
  private readonly root = new THREE.Group();
  private mixer: THREE.AnimationMixer | null = null;
  private disposed = false;
  private loaded = false;
  private idleAction: THREE.AnimationAction | null = null;
  private walkAction: THREE.AnimationAction | null = null;
  private runAction: THREE.AnimationAction | null = null;
  private attackAction: THREE.AnimationAction | null = null;
  private activeAction: THREE.AnimationAction | null = null;
  private attackLocked = false;
  private moving = false;
  private running = true;
  private attackImpactTriggered = false;
  private attackImpactHandler: (() => void) | null = null;
  private swipeEffect: THREE.Mesh | null = null;
  private swipeRemaining = 0;

  constructor(
    private readonly scene: THREE.Scene,
    x: number,
    z: number,
    private readonly onStatus: (message: string) => void = () => undefined
  ) {
    this.root.name = 'EchoRealms_Player';
    // Generated floor tiles are 0.25 units thick, so their walkable top is y=0.25.
    this.root.position.set(x, 0.25, z);
    this.scene.add(this.root);
    const swipeGeometry = new THREE.TorusGeometry(0.82, 0.055, 5, 28, Math.PI * 0.92);
    const swipeMaterial = new THREE.MeshBasicMaterial({ color: '#e6f4ff', transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide });
    this.swipeEffect = new THREE.Mesh(swipeGeometry, swipeMaterial);
    this.swipeEffect.name = 'Sword_Swipe_Trail';
    this.swipeEffect.position.set(0, 1.22, 0.82);
    this.swipeEffect.rotation.z = -Math.PI * 0.42;
    this.swipeEffect.visible = false;
    this.root.add(this.swipeEffect);
    // A soft contact shadow keeps the Knight grounded even when the directional
    // shadow map misses a small character or loses precision at this zoom.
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
        model.name = 'Knight_Model';
        model.updateMatrixWorld(true);
        const initialBounds = new THREE.Box3().setFromObject(model);
        const initialSize = initialBounds.getSize(new THREE.Vector3());
        if (initialBounds.isEmpty() || initialSize.y < 0.001) {
          this.onStatus('Player: Knight model has invalid geometry bounds.');
          return;
        }

        // KayKit characters are authored at a consistent human scale. A
        // 2.0-world-unit target keeps the player readable beside the props.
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
        this.idleAction = idleClip ? this.mixer.clipAction(idleClip) : null;
        this.walkAction = walkClip ? this.mixer.clipAction(walkClip) : null;
        this.runAction = runClip ? this.mixer.clipAction(runClip) : null;
        this.attackAction = attackClip ? this.mixer.clipAction(attackClip) : null;
        this.activeAction = this.idleAction ?? this.walkAction ?? this.runAction;
        this.activeAction?.reset().fadeIn(0.18).play();
        this.loaded = true;
        this.onStatus(`Player: Knight ready · ${idleClip ? 'idle' : 'no idle'} / ${walkClip ? 'walk' : 'no walk'} / ${runClip ? 'run' : 'no run'} / ${attackClip ? 'attack ready' : 'no attack clip'} · ${gltf.animations.length} clips`);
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
    if (!nextAction || nextAction === this.activeAction) return;
    nextAction.reset().fadeIn(0.18).play();
    this.activeAction?.fadeOut(0.18);
    this.activeAction = nextAction;
  }

  /** Blend between idle, walking, and running without interrupting an attack. */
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

  /** Play the one-handed sword attack once; movement resumes when the clip finishes. */
  attack() {
    if (!this.loaded || !this.attackAction || this.attackLocked) return false;
    this.moving = false;
    this.attackLocked = true;
    this.attackImpactTriggered = false;
    this.attackAction.reset();
    this.attackAction.setEffectiveTimeScale(this.stats.getSnapshot().attackSpeedMultiplier);
    this.attackAction.setLoop(THREE.LoopOnce, 1);
    this.attackAction.clampWhenFinished = true;
    this.attackAction.fadeIn(0.1).play();
    this.activeAction?.fadeOut(0.1);
    this.activeAction = this.attackAction;
    return true;
  }

  get isAttacking() {
    return this.attackLocked;
  }

  private onAnimationFinished = (event: { action: THREE.AnimationAction }) => {
    if (event.action !== this.attackAction) return;
    this.attackLocked = false;
    this.attackAction?.fadeOut(0.1);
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
    // Align equipment to the Knight's model axes rather than inheriting the
    // hand bones' splayed bind-pose rotations. The items remain parented to the
    // hands, so their positions still follow the animation.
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
      sword.name = 'Knight_Sword';
      sword.scale.setScalar(2);
      // The sword is built along local +Y; rotate that axis to the Knight's
      // forward (+Z) direction, compensating for the hand's bind-pose angle.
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
    // ConeGeometry already points along +Y; keep its point facing away from
    // the guard and toward the end of the blade.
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


  update(deltaSeconds: number) {
    if (this.loaded && deltaSeconds > 0) {
      this.mixer?.update(deltaSeconds);
      if (this.attackLocked && !this.attackImpactTriggered && this.attackAction &&
          this.attackAction.time >= this.attackAction.getClip().duration * 0.42) {
        this.attackImpactTriggered = true;
        this.swipeRemaining = 0.24;
        if (this.swipeEffect) {
          this.swipeEffect.visible = true;
          (this.swipeEffect.material as THREE.MeshBasicMaterial).opacity = 0.95;
        }
        this.attackImpactHandler?.();
      }
      if (this.swipeRemaining > 0) {
        this.swipeRemaining = Math.max(0, this.swipeRemaining - deltaSeconds);
        if (this.swipeEffect) {
          const material = this.swipeEffect.material as THREE.MeshBasicMaterial;
          material.opacity = 0.95 * (this.swipeRemaining / 0.24);
          this.swipeEffect.rotation.z += deltaSeconds * 1.8;
          if (this.swipeRemaining === 0) this.swipeEffect.visible = false;
        }
      }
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
      if (!(child instanceof THREE.Mesh)) return;
      child.geometry.dispose();
      const materials = Array.isArray(child.material) ? child.material : [child.material];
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
    this.activeAction = null;
    this.attackLocked = false;
    this.attackImpactHandler = null;
    this.swipeEffect = null;
    this.disposeObject(this.root);
    this.root.removeFromParent();
  }
}
