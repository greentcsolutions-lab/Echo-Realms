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
  private activeAction: THREE.AnimationAction | null = null;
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
        this.mixer = new THREE.AnimationMixer(model);

        const idleClip = gltf.animations.find(clip => /idle/i.test(clip.name));
        const walkClip = gltf.animations.find(clip => /walk/i.test(clip.name));
        const runClip = gltf.animations.find(clip => /run/i.test(clip.name));
        this.idleAction = idleClip ? this.mixer.clipAction(idleClip) : null;
        this.walkAction = walkClip ? this.mixer.clipAction(walkClip) : null;
        this.runAction = runClip ? this.mixer.clipAction(runClip) : null;
        this.activeAction = this.idleAction ?? this.walkAction ?? this.runAction;
        this.activeAction?.reset().fadeIn(0.18).play();
        this.loaded = true;
        this.onStatus(`Player: Knight ready · ${idleClip ? 'idle' : 'no idle'} / ${walkClip ? 'walk' : 'no walk'} / ${runClip ? 'run' : 'no run'} · ${gltf.animations.length} clips`);
      },
      undefined,
      error => {
        if (this.disposed) return;
        console.error('[Echo Realms] Failed to load player character.', error);
        this.onStatus('Player: failed to load Knight model. Check the character asset path.');
      }
    );
  }

  /** Blend between idle, walking, and running without restarting unchanged clips. */
  setMoving(moving: boolean, running = true) {
    if (!this.loaded) return;
    const changed = this.moving !== moving || (moving && this.running !== running);
    this.moving = moving;
    this.running = running;
    if (!changed) return;
    const nextAction = !moving
      ? (this.idleAction ?? this.walkAction ?? this.runAction)
      : running
        ? (this.runAction ?? this.walkAction ?? this.idleAction)
        : (this.walkAction ?? this.runAction ?? this.idleAction);
    if (!nextAction || nextAction === this.activeAction) return;
    nextAction.reset().fadeIn(0.2).play();
    this.activeAction?.fadeOut(0.2);
    this.activeAction = nextAction;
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
    this.activeAction = null;
    this.disposeObject(this.root);
    this.root.removeFromParent();
  }
}
