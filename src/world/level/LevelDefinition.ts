/** Serializable, renderer-independent description of a single Echo Realms level. */
export type LevelLandmarkKind = 'entry' | 'grove' | 'shrine' | 'storehouse' | 'ruin' | 'sanctum' | 'treasure-room';
export type LevelNode = {
  id: string;
  x: number;
  z: number;
  route: 'main' | 'branch';
  landmark?: LevelLandmarkKind;
};
export type LevelConnection = {
  id: string;
  from: string;
  to: string;
  route: 'main' | 'branch';
  width: number;
};
export type LevelAssetKey = 'treeOak' | 'treePine' | 'rockLarge' | 'rockSmall' | 'bush' | 'stump' | 'cliffRock';
export type LevelAssetPlacement = { key: LevelAssetKey; x: number; z: number; height: number; rotation: number };
export type LevelCollisionRect = { id: string; x: number; z: number; width: number; depth: number; tag?: string };
export type LevelCollisionData = { walkable: LevelCollisionRect[]; solids: LevelCollisionRect[] };
export type LevelDefinition = {
  formatVersion: 1;
  id: string;
  name: string;
  seed: number;
  units: 'meters';
  entryNodeId: string;
  exitNodeId: string;
  nodes: LevelNode[];
  connections: LevelConnection[];
  assets: LevelAssetPlacement[];
  collision: LevelCollisionData;
};

/** Returns validation errors without requiring Three.js or creating render objects. */
export function validateLevelDefinition(level: LevelDefinition): string[] {
  const errors: string[] = [];
  if (level.formatVersion !== 1) errors.push('Unsupported level format version.');
  if (!level.id.trim()) errors.push('Level id is required.');
  if (!level.name.trim()) errors.push('Level name is required.');
  if (!Number.isFinite(level.seed)) errors.push('Level seed must be finite.');
  if (level.units !== 'meters') errors.push('Level units must be meters.');
  const nodeIds = new Set<string>();
  for (const node of level.nodes) {
    if (!node.id.trim()) errors.push('Every node needs an id.');
    if (nodeIds.has(node.id)) errors.push(`Duplicate node id: ${node.id}`);
    nodeIds.add(node.id);
    if (!Number.isFinite(node.x) || !Number.isFinite(node.z)) errors.push(`Node ${node.id} has invalid coordinates.`);
  }
  if (!nodeIds.has(level.entryNodeId)) errors.push('Entry node does not exist.');
  if (!nodeIds.has(level.exitNodeId)) errors.push('Exit node does not exist.');
  const connectionIds = new Set<string>();
  for (const connection of level.connections) {
    if (!connection.id.trim()) errors.push('Every connection needs an id.');
    if (connectionIds.has(connection.id)) errors.push(`Duplicate connection id: ${connection.id}`);
    connectionIds.add(connection.id);
    if (connection.from === connection.to) errors.push(`Connection ${connection.id} loops to itself.`);
    if (!nodeIds.has(connection.from) || !nodeIds.has(connection.to)) errors.push(`Connection ${connection.id} references a missing node.`);
    if (!Number.isFinite(connection.width) || connection.width <= 0) errors.push(`Connection ${connection.id} has an invalid width.`);
  }
  const validAssets = new Set<LevelAssetKey>(['treeOak','treePine','rockLarge','rockSmall','bush','stump','cliffRock']);
  for (const [index, asset] of level.assets.entries()) {
    if (!validAssets.has(asset.key)) errors.push(`Asset placement ${index} has an unknown key.`);
    if (![asset.x, asset.z, asset.height, asset.rotation].every(Number.isFinite) || asset.height <= 0) errors.push(`Asset placement ${index} has invalid transform values.`);
  }
  for (const [kind, rectangles] of [['walkable', level.collision.walkable], ['solid', level.collision.solids]] as const) {
    const ids = new Set<string>();
    for (const rect of rectangles) {
      if (!rect.id.trim()) errors.push(`Every ${kind} collision rectangle needs an id.`);
      if (ids.has(rect.id)) errors.push(`Duplicate ${kind} collision id: ${rect.id}`);
      ids.add(rect.id);
      if (![rect.x, rect.z, rect.width, rect.depth].every(Number.isFinite) || rect.width <= 0 || rect.depth <= 0) errors.push(`Collision rectangle ${rect.id} has invalid dimensions.`);
    }
  }
  if (level.entryNodeId && level.exitNodeId && nodeIds.has(level.entryNodeId) && nodeIds.has(level.exitNodeId)) {
    const adjacency = new Map<string, string[]>();
    for (const id of nodeIds) adjacency.set(id, []);
    for (const connection of level.connections) {
      adjacency.get(connection.from)?.push(connection.to);
      adjacency.get(connection.to)?.push(connection.from);
    }
    const visited = new Set<string>([level.entryNodeId]);
    const queue = [level.entryNodeId];
    while (queue.length) {
      const current = queue.shift()!;
      for (const next of adjacency.get(current) ?? []) if (!visited.has(next)) { visited.add(next); queue.push(next); }
    }
    if (!visited.has(level.exitNodeId)) errors.push('Exit is not reachable from the entry.');
  }

  // The primary route must connect entry to exit without relying on branch edges.
  if (nodeIds.has(level.entryNodeId) && nodeIds.has(level.exitNodeId)) {
    const mainAdjacency = new Map<string, string[]>();
    for (const node of level.nodes) if (node.route === 'main') mainAdjacency.set(node.id, []);
    for (const connection of level.connections) {
      if (connection.route !== 'main') continue;
      mainAdjacency.get(connection.from)?.push(connection.to);
      mainAdjacency.get(connection.to)?.push(connection.from);
    }
    const visitedMain = new Set<string>([level.entryNodeId]);
    const queueMain = [level.entryNodeId];
    while (queueMain.length) {
      const current = queueMain.shift()!;
      for (const next of mainAdjacency.get(current) ?? []) if (!visitedMain.has(next)) {
        visitedMain.add(next);
        queueMain.push(next);
      }
    }
    if (!visitedMain.has(level.exitNodeId)) errors.push('Main route does not provide an unbroken entrance-to-exit path.');
  }
  return errors;
}


/** Safely parse imported JSON and report structural or semantic validation errors. */
export function parseLevelDefinition(input: unknown): { level: LevelDefinition | null; errors: string[] } {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return { level: null, errors: ['Level data must be a JSON object.'] };
  const candidate = input as Partial<LevelDefinition>;
  const errors: string[] = [];
  if (candidate.formatVersion !== 1) errors.push('Unsupported or missing level format version.');
  if (typeof candidate.id !== 'string' || typeof candidate.name !== 'string') errors.push('Level id and name must be strings.');
  if (!Array.isArray(candidate.nodes)) errors.push('Level nodes must be an array.');
  if (!Array.isArray(candidate.connections)) errors.push('Level connections must be an array.');
  if (!Array.isArray(candidate.assets)) errors.push('Level assets must be an array.');
  if (!candidate.collision || !Array.isArray(candidate.collision.walkable) || !Array.isArray(candidate.collision.solids)) errors.push('Level collision data must contain walkable and solids arrays.');
  if (errors.length) return { level: null, errors };
  const parsed = candidate as LevelDefinition;
  const validationErrors = validateLevelDefinition(parsed);
  return validationErrors.length ? { level: null, errors: validationErrors } : { level: parsed, errors: [] };
}

/** Stable, human-readable JSON for saving authored or generated levels. */
export function serializeLevelDefinition(level: LevelDefinition): string {
  const errors = validateLevelDefinition(level);
  if (errors.length) throw new Error(`Cannot serialize invalid level: ${errors.join('; ')}`);
  return JSON.stringify(level, null, 2);
}
