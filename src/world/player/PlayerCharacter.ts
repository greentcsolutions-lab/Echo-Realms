import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

/**
 * Owns the player model and its animation mixer. Movement is intentionally
 * kept separate so input/controller profiles can be added without coupling
 * them to the GLTF asset-loading lifecycle.
 */
export class PlayerCharacter {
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

  /** Play the one-handed sword attack once; movement resumes when the clip finishes. */
  attack() {
    if (!this.loaded || !this.attackAction || this.attackLocked) return false;
    this.moving = false;
    this.attackLocked = true;
    this.attackAction.reset();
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
    const leftHand = bones.find(bone => {
      const name = normalized(bone.name);
      return name.endsWith('handl') || name.endsWith('lefthand') || name.includes('handleft');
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
    if (leftHand) {
      const shield = this.createShield();
      shield.name = 'Knight_Shield';
      shield.scale.setScalar(2);
      // Face the shield forward and move it out from the palm so it sits over
      // the hand instead of intersecting the Knight's fingers.
      // The shield mesh's local up axis is +Y. Rotate its outline around
      // the forward axis so the pointed bottom hangs vertically downward.
      // The shield outline is already upright in its local XY plane. Rotate
      // its face normal (+Z) directly toward the Knight's left/outside (+X),
      // so the back (-Z) sits against the back of the left hand. Do not roll
      // around Z: that was what made the shield lie sideways with its point
      // aimed left. Compensate for the bind-pose hand rotation, then let the
      // shield follow the animated hand normally.
      const shieldBackOnHand = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2);
      alignToModel(shield, leftHand, shieldBackOnHand);
      shield.position.set(0.075, 0.025, 0.12);
      leftHand.add(shield);
    } else {
      console.warn('[Echo Realms] Could not find the Knight left-hand bone for shield attachment.', bones.map(bone => bone.name));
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

  private createShield() {
    const shield = new THREE.Group();
    const shape = new THREE.Shape();
    shape.moveTo(-0.2, 0.25);
    shape.lineTo(0.2, 0.25);
    shape.lineTo(0.19, -0.08);
    shape.quadraticCurveTo(0.16, -0.25, 0, -0.34);
    shape.quadraticCurveTo(-0.16, -0.25, -0.19, -0.08);
    shape.closePath();
    const bodyGeometry = new THREE.ExtrudeGeometry(shape, { depth: 0.055, bevelEnabled: true, bevelSegments: 1, steps: 1, bevelSize: 0.012, bevelThickness: 0.012 });
    const body = new THREE.Mesh(bodyGeometry, new THREE.MeshStandardMaterial({ color: '#315b78', roughness: 0.62, metalness: 0.18 }));
    body.castShadow = true;
    body.receiveShadow = true;
    shield.add(body);
    const rimShape = new THREE.Shape();
    rimShape.moveTo(-0.205, 0.255);
    rimShape.lineTo(0.205, 0.255);
    rimShape.lineTo(0.195, -0.08);
    rimShape.quadraticCurveTo(0.16, -0.27, 0, -0.36);
    rimShape.quadraticCurveTo(-0.16, -0.27, -0.195, -0.08);
    rimShape.closePath();
    const rim = new THREE.Mesh(new THREE.ExtrudeGeometry(rimShape, { depth: 0.025, bevelEnabled: false, steps: 1 }), new THREE.MeshStandardMaterial({ color: '#c39a4a', metalness: 0.62, roughness: 0.4 }));
    rim.position.z = -0.012;
    rim.castShadow = true;
    shield.add(rim);
    const boss = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.035, 8), new THREE.MeshStandardMaterial({ color: '#d5dce0', metalness: 0.72, roughness: 0.3 }));
    boss.rotation.x = Math.PI / 2;
    boss.position.set(0, 0.015, 0.075);
    boss.castShadow = true;
    shield.add(boss);
    return shield;
  }

  update(deltaSeconds: number) {
    if (this.loaded && deltaSeconds > 0) this.mixer?.update(deltaSeconds);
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
    this.disposeObject(this.root);
    this.root.removeFromParent();
  }
}
