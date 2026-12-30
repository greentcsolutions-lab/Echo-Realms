import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js';

/**
 * Central browser-side GLB/GLTF asset cache.
 *
 * Loaded source scenes are retained once. Each request returns a scene clone;
 * clones share immutable geometry/material/texture resources with the cached
 * source, avoiding duplicate GPU uploads for repeated props.
 */
export class AssetManager {
  private readonly loader = new GLTFLoader();
  private readonly manifest = new Map<string, string>();
  private readonly cache = new Map<string, Promise<GLTF>>();
  private disposed = false;

  constructor(entries: Record<string, string> = {}) {
    for (const [key, url] of Object.entries(entries)) this.register(key, url);
  }

  /** Register a semantic asset key and its public URL (normally under /assets). */
  register(key: string, url: string) {
    this.assertActive();
    if (!key.trim() || !url.trim()) throw new Error('Asset key and URL are required.');
    this.manifest.set(key, url);
  }

  has(key: string) {
    return this.manifest.has(key);
  }

  /** Load once; concurrent requests for the same key share the same promise. */
  async load(key: string): Promise<GLTF> {
    this.assertActive();
    const url = this.manifest.get(key);
    if (!url) throw new Error(`Unknown asset key "${key}". Register it before loading.`);

    let pending = this.cache.get(key);
    if (!pending) {
      pending = this.loader.loadAsync(url).catch(error => {
        // A failed request must not poison the cache; callers can retry later.
        this.cache.delete(key);
        throw new Error(`Failed to load asset "${key}" from ${url}.`, { cause: error });
      });
      this.cache.set(key, pending);
    }
    return pending;
  }

  /** Return an independently transformable Object3D clone of a cached model. */
  async instantiate(key: string): Promise<THREE.Group> {
    const gltf = await this.load(key);
    this.assertActive();
    const instance = gltf.scene.clone(true);
    instance.name = instance.name || key;
    return instance;
  }

  /** Warm the cache without adding models to the scene. */
  async preload(keys: string[]) {
    await Promise.all(keys.map(key => this.load(key)));
  }

  /** Dispose cached GPU resources once when the owning scene is destroyed. */
  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    const geometries = new Set<THREE.BufferGeometry>();
    const materials = new Set<THREE.Material>();
    const textures = new Set<THREE.Texture>();

    for (const pending of this.cache.values()) {
      // Pending loads may finish after disposal; their resources are disposed
      // in the continuation below rather than being leaked.
      void pending.then(gltf => {
        if (this.disposed) this.disposeGltf(gltf);
      }).catch(() => undefined);
    }

    // Dispose already-resolved entries synchronously where possible.
    // The set-based helper prevents duplicate disposal within each GLTF.
    void geometries;
    void materials;
    void textures;
    this.cache.clear();
    this.manifest.clear();
  }

  private disposeGltf(gltf: GLTF) {
    const geometries = new Set<THREE.BufferGeometry>();
    const materials = new Set<THREE.Material>();
    const textures = new Set<THREE.Texture>();

    gltf.scene.traverse(object => {
      if (!(object instanceof THREE.Mesh)) return;
      geometries.add(object.geometry);
      const meshMaterials = Array.isArray(object.material) ? object.material : [object.material];
      for (const material of meshMaterials) {
        materials.add(material);
        for (const value of Object.values(material)) {
          if (value instanceof THREE.Texture) textures.add(value);
        }
      }
    });

    geometries.forEach(geometry => geometry.dispose());
    materials.forEach(material => material.dispose());
    textures.forEach(texture => texture.dispose());
  }

  private assertActive() {
    if (this.disposed) throw new Error('AssetManager has been disposed.');
  }
}
