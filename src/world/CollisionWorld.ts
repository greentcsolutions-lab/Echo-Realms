import type { LevelCollisionData } from './level/LevelDefinition';

export type CollisionRect = { x: number; z: number; halfWidth: number; halfDepth: number; tag?: string };

/** 2D X/Z collision map. Visual meshes are deliberately independent from collision data. */
export class CollisionWorld {
  readonly walkable: CollisionRect[] = [];
  readonly solids: CollisionRect[] = [];

  addWalkableRect(x: number, z: number, width: number, depth: number, tag?: string) {
    this.walkable.push({ x, z, halfWidth: width / 2, halfDepth: depth / 2, tag });
  }

  addSolidRect(x: number, z: number, width: number, depth: number, tag?: string) {
    this.solids.push({ x, z, halfWidth: width / 2, halfDepth: depth / 2, tag });
  }

  /** Export the runtime collision map into the serializable level format. */
  toLevelCollisionData(): LevelCollisionData {
    const serialize = (rects: CollisionRect[], prefix: string) => rects.map((rect, index) => ({
      id: `${prefix}-${index}`, x: rect.x, z: rect.z,
      width: rect.halfWidth * 2, depth: rect.halfDepth * 2,
      ...(rect.tag ? { tag: rect.tag } : {})
    }));
    return { walkable: serialize(this.walkable, 'walkable'), solids: serialize(this.solids, 'solid') };
  }

  /** Replace runtime collision data with serialized level collision data. */
  loadLevelCollisionData(data: LevelCollisionData) {
    this.walkable.length = 0;
    this.solids.length = 0;
    for (const rect of data.walkable) this.addWalkableRect(rect.x, rect.z, rect.width, rect.depth, rect.tag);
    for (const rect of data.solids) this.addSolidRect(rect.x, rect.z, rect.width, rect.depth, rect.tag);
  }

  private insideWalkable(x: number, z: number) {
    return this.walkable.some(r => Math.abs(x - r.x) <= r.halfWidth && Math.abs(z - r.z) <= r.halfDepth);
  }

  private overlapsSolid(x: number, z: number, radius: number) {
    return this.solids.some(r => {
      const dx = Math.max(Math.abs(x - r.x) - r.halfWidth, 0);
      const dz = Math.max(Math.abs(z - r.z) - r.halfDepth, 0);
      return dx * dx + dz * dz < radius * radius;
    });
  }

  /** Checks the center and eight perimeter samples so a player radius stays on walkable ground. */
  canOccupy(x: number, z: number, radius = 0.35) {
    const samples = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [0.707, 0.707], [0.707, -0.707], [-0.707, 0.707], [-0.707, -0.707]];
    return samples.every(([sx, sz]) => {
      const px = x + sx * radius;
      const pz = z + sz * radius;
      return this.insideWalkable(px, pz) && !this.overlapsSolid(px, pz, radius * 0.18);
    }) && !this.overlapsSolid(x, z, radius);
  }

  /** Moves toward a requested point in short swept steps, sliding along boundaries when blocked. */
  move(fromX: number, fromZ: number, toX: number, toZ: number, radius = 0.35) {
    const dx = toX - fromX;
    const dz = toZ - fromZ;
    const distance = Math.hypot(dx, dz);
    const stepCount = Math.max(1, Math.ceil(distance / Math.max(radius * 0.45, 0.12)));
    const stepX = dx / stepCount;
    const stepZ = dz / stepCount;
    let x = fromX;
    let z = fromZ;
    for (let i = 0; i < stepCount; i++) {
      const nextX = x + stepX;
      const nextZ = z + stepZ;
      if (this.canOccupy(nextX, nextZ, radius)) {
        x = nextX;
        z = nextZ;
        continue;
      }
      const xOnly = this.canOccupy(nextX, z, radius);
      const zOnly = this.canOccupy(x, nextZ, radius);
      if (xOnly && zOnly) {
        if (Math.abs(stepX) >= Math.abs(stepZ)) x = nextX;
        else z = nextZ;
      } else if (xOnly) {
        x = nextX;
      } else if (zOnly) {
        z = nextZ;
      } else {
        break;
      }
    }
    return { x, z };
  }
}
