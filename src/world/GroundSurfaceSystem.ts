import * as THREE from 'three';

export type GroundSurfaceMetadata = {
  /** Stable identity shared by connected meshes that form one navigable surface. */
  id: string;
  /** Descriptive surface/material family; placement does not depend on a fixed list of types. */
  type: string;
  /** Walkable surfaces may support actors and pointer aiming. */
  walkable: boolean;
  /** Non-walkable terrain can still support decorative props and world fixtures. */
  supportsPlacement?: boolean;
  /** Small normal-direction bias used only to prevent coplanar visual flicker. */
  renderOffset?: number;
};

export type GroundSurfaceSample = {
  point: THREE.Vector3;
  normal: THREE.Vector3;
  surfaceId: string;
  surfaceType: string;
  walkable: boolean;
  renderOffset: number;
  object: THREE.Object3D;
  instanceId?: number;
};

/**
 * Resolves ground contact from explicitly tagged world meshes.
 *
 * Surface height and orientation come from ray/mesh intersection, never from
 * assumptions about a particular floor thickness or world Y coordinate.
 * Generated collision remains a separate X/Z gameplay system for now.
 */
export class GroundSurfaceSystem {
  private readonly raycaster = new THREE.Raycaster();
  private readonly surfaces: THREE.Object3D[] = [];
  private readonly bounds = new THREE.Box3();
  private readonly down = new THREE.Vector3(0, -1, 0);
  private readonly up = new THREE.Vector3(0, 1, 0);
  private readonly origin = new THREE.Vector3();
  private readonly normalMatrix = new THREE.Matrix3();
  private readonly instanceMatrix = new THREE.Matrix4();

  constructor(worldRoot: THREE.Object3D) {
    worldRoot.updateMatrixWorld(true);
    worldRoot.traverse(object => {
      const metadata = object.userData.groundSurface as GroundSurfaceMetadata | undefined;
      if (!metadata || (!metadata.walkable && !metadata.supportsPlacement) || !(object instanceof THREE.Mesh)) return;
      if (object instanceof THREE.InstancedMesh) object.computeBoundingBox();
      this.surfaces.push(object);
      this.bounds.union(new THREE.Box3().setFromObject(object));
    });
    if (this.surfaces.length === 0 || this.bounds.isEmpty()) {
      throw new Error('GroundSurfaceSystem requires at least one tagged walkable or placement-support surface mesh.');
    }
  }

  get surfaceCount() {
    return this.surfaces.length;
  }

  /** Sample the highest available surface, or prefer a connected active surface when supplied. */
  sampleAt(x: number, z: number, preferredSurfaceId?: string, walkableOnly = true): GroundSurfaceSample | null {
    const size = this.bounds.getSize(new THREE.Vector3());
    const probeMargin = Math.max(size.length() * 0.01, Number.EPSILON);
    this.origin.set(x, this.bounds.max.y + probeMargin, z);
    this.raycaster.set(this.origin, this.down);
    this.raycaster.near = 0;
    this.raycaster.far = this.bounds.max.y - this.bounds.min.y + probeMargin * 2;
    return this.sampleIntersections(this.raycaster.intersectObjects(this.surfaces, false), preferredSurfaceId, walkableOnly);
  }

  /** Project a camera/pointer ray onto the same registered walkable surfaces. */
  sampleRay(ray: THREE.Ray, preferredSurfaceId?: string, walkableOnly = true): GroundSurfaceSample | null {
    this.raycaster.ray.copy(ray);
    this.raycaster.near = 0;
    this.raycaster.far = Infinity;
    return this.sampleIntersections(this.raycaster.intersectObjects(this.surfaces, false), preferredSurfaceId, walkableOnly);
  }

  private sampleIntersections(
    intersections: THREE.Intersection[],
    preferredSurfaceId?: string,
    walkableOnly = true
  ): GroundSurfaceSample | null {
    const candidates = walkableOnly
      ? intersections.filter(hit => (hit.object.userData.groundSurface as GroundSurfaceMetadata | undefined)?.walkable)
      : intersections;
    if (!candidates.length) return null;
    const selected = preferredSurfaceId
      ? candidates.find(hit => {
          const metadata = hit.object.userData.groundSurface as GroundSurfaceMetadata | undefined;
          return metadata?.id === preferredSurfaceId;
        })
      : candidates[0];
    if (!selected) return null;
    const metadata = selected.object.userData.groundSurface as GroundSurfaceMetadata | undefined;
    if (!metadata) return null;

    const worldMatrix = selected.object.matrixWorld.clone();
    if (selected.object instanceof THREE.InstancedMesh && selected.instanceId !== undefined) {
      selected.object.getMatrixAt(selected.instanceId, this.instanceMatrix);
      worldMatrix.multiply(this.instanceMatrix);
    }
    this.normalMatrix.getNormalMatrix(worldMatrix);
    const normal = selected.face
      ? selected.face.normal.clone().applyMatrix3(this.normalMatrix).normalize()
      : this.up.clone();

    return {
      point: selected.point.clone(),
      normal,
      surfaceId: metadata.id,
      surfaceType: metadata.type,
      walkable: metadata.walkable,
      renderOffset: metadata.renderOffset ?? 0,
      object: selected.object,
      instanceId: selected.instanceId
    };
  }

  /** Position and orient an object to the sampled world surface, including nested parents. */
  static placeObject(object: THREE.Object3D, sample: GroundSurfaceSample, heading = 0, normalOffset = 0) {
    const worldPosition = sample.point.clone().addScaledVector(sample.normal, normalOffset);
    const alignToSurface = new THREE.Quaternion().setFromUnitVectors(
      new THREE.Vector3(0, 1, 0),
      sample.normal
    );
    const localHeading = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), heading);
    const worldOrientation = alignToSurface.multiply(localHeading);

    if (object.parent) {
      object.parent.updateWorldMatrix(true, false);
      const parentWorldOrientation = object.parent.getWorldQuaternion(new THREE.Quaternion()).invert();
      object.position.copy(object.parent.worldToLocal(worldPosition));
      object.quaternion.copy(parentWorldOrientation.multiply(worldOrientation));
    } else {
      object.position.copy(worldPosition);
      object.quaternion.copy(worldOrientation);
    }
  }
}
