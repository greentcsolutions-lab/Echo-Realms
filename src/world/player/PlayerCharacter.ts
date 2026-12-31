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

  constructor(
    private readonly scene: THREE.Scene,
    x: number,
    z: number,
    private readonly onStatus: (message: string) => void = () => undefined
  ) {
    this.root.name = 'EchoRealms_Player';
    this.root.position.set(x, 0, z);
    this.scene.add(this.root);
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
        if (idleClip) {
          this.mixer.clipAction(idleClip).reset().play();
          this.onStatus(`Player: Knight ready · idle animation · ${gltf.animations.length} clips`);
        } else {
          this.onStatus(`Player: Knight ready · no idle clip found · ${gltf.animations.length} clips`);
        }
        this.loaded = true;
      },
      undefined,
      error => {
        if (this.disposed) return;
        console.error('[Echo Realms] Failed to load player character.', error);
        this.onStatus('Player: failed to load Knight model. Check the character asset path.');
      }
    );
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
    this.disposeObject(this.root);
    this.root.removeFromParent();
  }
}
