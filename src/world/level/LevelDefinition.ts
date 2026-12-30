/** Serializable, renderer-independent description of a single Echo Realms level. */
export type LevelLandmarkKind = 'entry' | 'grove' | 'shrine' | 'storehouse' | 'ruin' | 'sanctum';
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
    if (connectionIds.has(connection.id)) errors.push(`Duplicate connection id: ${connection.id}`);
    connectionIds.add(connection.id);
    if (connection.from === connection.to) errors.push(`Connection ${connection.id} loops to itself.`);
    if (!nodeIds.has(connection.from) || !nodeIds.has(connection.to)) errors.push(`Connection ${connection.id} references a missing node.`);
    if (!Number.isFinite(connection.width) || connection.width <= 0) errors.push(`Connection ${connection.id} has an invalid width.`);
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
  return errors;
}
