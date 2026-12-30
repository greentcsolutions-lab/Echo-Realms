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

  /** Moves toward a requested point, sliding along an obstacle or walkable boundary when blocked. */
  move(fromX: number, fromZ: number, toX: number, toZ: number, radius = 0.35) {
    if (this.canOccupy(toX, toZ, radius)) return { x: toX, z: toZ };
    const xOnly = this.canOccupy(toX, fromZ, radius);
    const zOnly = this.canOccupy(fromX, toZ, radius);
    if (xOnly && zOnly) {
      const dx = toX - fromX;
      const dz = toZ - fromZ;
      return Math.abs(dx) >= Math.abs(dz) ? { x: toX, z: fromZ } : { x: fromX, z: toZ };
    }
    if (xOnly) return { x: toX, z: fromZ };
    if (zOnly) return { x: fromX, z: toZ };
    return { x: fromX, z: fromZ };
  }
}
