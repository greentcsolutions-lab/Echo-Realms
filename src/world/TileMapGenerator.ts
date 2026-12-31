export type GridCell = { x: number; z: number };
export type TileLandmarkKind = 'entry' | 'grove' | 'shrine' | 'storehouse' | 'ruin' | 'sanctum' | 'treasure-room';
export type TileLandmark = { kind: TileLandmarkKind; cell: GridCell };
export type TileMap = {
  cellSize: number;
  corridorRadius: number;
  mainPath: GridCell[];
  branchPaths: GridCell[][];
  corridorCells: GridCell[];
  roomCells: GridCell[];
  walkableCells: GridCell[];
  landmarks: TileLandmark[];
  entrance: GridCell;
  exit: GridCell;
};

const cellKey = (x: number, z: number) => `${x},${z}`;
function randomFrom(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6D2B79F5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}
function choose<T>(items: T[], random: () => number): T {
  return items[Math.floor(random() * items.length)];
}
function addCell(set: Map<string, GridCell>, x: number, z: number) {
  set.set(cellKey(x, z), { x, z });
}
function expandPath(path: GridCell[], radius: number, target: Map<string, GridCell>) {
  for (const cell of path) {
    for (let dz = -radius; dz <= radius; dz++) {
      for (let dx = -radius; dx <= radius; dx++) addCell(target, cell.x + dx, cell.z + dz);
    }
  }
}
function expandRoom(center: GridCell, radius: number, target: Map<string, GridCell>) {
  for (let dz = -radius; dz <= radius; dz++) {
    for (let dx = -radius; dx <= radius; dx++) addCell(target, center.x + dx, center.z + dz);
  }
}
function appendStep(path: GridCell[], x: number, z: number) {
  const last = path[path.length - 1];
  if (last.x === x && last.z === z) return;
  if (Math.abs(last.x - x) + Math.abs(last.z - z) !== 1) {
    throw new Error('Tile path attempted a non-adjacent step.');
  }
  path.push({ x, z });
}

/**
 * Generate topology before any Three.js objects exist.
 * The main route is a self-avoiding sequence of adjacent grid cells from
 * entrance to a distant exit. Branches are then attached to that route.
 */
export function generateTileMap(seed: number, options: {
  cellSize?: number;
  pathWidth?: number;
  segmentLength?: number;
  branchCount?: number;
  biome?: 'shattered-reach' | 'hollow-march';
} = {}): TileMap {
  const random = randomFrom(seed);
  const cellSize = options.cellSize ?? 4;
  const pathWidth = options.pathWidth ?? 12;
  const corridorRadius = Math.max(1, Math.floor((pathWidth / cellSize) / 2));
  const branchCount = Math.max(0, Math.min(16, Math.floor(options.branchCount ?? 12)));
  const segmentLength = options.segmentLength ?? 26;
  const mainSteps = Math.max(48, Math.round((8 + random() * 2) * segmentLength / cellSize));
  const mainPath: GridCell[] = [{ x: 0, z: 0 }];
  let x = 0;
  let z = 0;
  const zLimit = 5;

  // Advance one tile east at a time, with small north/south detours.
  // Every vertical adjustment is also an explicit adjacent tile step.
  for (let column = 1; column <= mainSteps; column++) {
    x = column;
    appendStep(mainPath, x, z);
    const drift = random() < 0.62 ? Math.floor(random() * 3) - 1 : 0;
    const targetZ = Math.max(-zLimit, Math.min(zLimit, z + drift));
    while (z !== targetZ) {
      z += Math.sign(targetZ - z);
      appendStep(mainPath, x, z);
    }
  }
  // Finish at a predictable exit row without teleporting across tiles.
  while (z !== 0) {
    z -= Math.sign(z);
    appendStep(mainPath, x, z);
  }

  const branchPaths: GridCell[][] = [];
  const roomCells = new Map<string, GridCell>();
  const interior = mainPath.slice(6, Math.max(7, mainPath.length - 18));
  for (let branchIndex = 0; branchIndex < branchCount; branchIndex++) {
    const startCell = choose(interior, random);
    const mainStartIndex = mainPath.findIndex(cell => cell.x === startCell.x && cell.z === startCell.z);
    const remaining = mainPath.length - mainStartIndex - 10;
    if (remaining < 6) continue;

    // Branches have three valid outcomes: reconnect to the main route,
    // terminate as a dead end, or open into a separate room.
    const outcomeRoll = random();
    const outcome: 'loop' | 'dead-end' | 'room' =
      outcomeRoll < 0.42 ? 'loop' : outcomeRoll < 0.78 ? 'dead-end' : 'room';
    const direction = random() < 0.5 ? -1 : 1;
    const path: GridCell[] = [{ x: startCell.x, z: startCell.z }];
    let bx = startCell.x;
    let bz = startCell.z;
    const sideLength = 3 + Math.floor(random() * 5);

    // Leave the main route first, then make a few orthogonal turns so branches
    // read as paths rather than identical straight spokes.
    for (let i = 0; i < sideLength; i++) {
      bz += direction;
      appendStep(path, bx, bz);
    }
    const travelLength = outcome === 'loop'
      ? 4 + Math.floor(random() * 9)
      : 5 + Math.floor(random() * 10);
    const forwardDirection = random() < 0.78 ? 1 : -1;
    for (let i = 0; i < travelLength; i++) {
      const turn = random();
      if (turn < 0.72) {
        bx += forwardDirection;
      } else {
        bz += random() < 0.5 ? -1 : 1;
      }
      appendStep(path, bx, bz);
    }

    if (outcome === 'loop') {
      // Join a later main-route tile. The branch is optional, but reconnects.
      const targetOffset = 6 + Math.floor(random() * Math.max(1, Math.min(15, remaining - 5)));
      const target = mainPath[Math.min(mainPath.length - 2, mainStartIndex + targetOffset)];
      while (bx !== target.x) {
        bx += Math.sign(target.x - bx);
        appendStep(path, bx, bz);
      }
      while (bz !== target.z) {
        bz += Math.sign(target.z - bz);
        appendStep(path, bx, bz);
      }
    } else if (outcome === 'room') {
      // A room is a wider destination at the end of its own branch.
      const roomRadius = 2 + Math.floor(random() * 2);
      expandRoom({ x: bx, z: bz }, roomRadius, roomCells);
    }
    // Dead-end branches intentionally stop without reconnecting or creating a room.
    branchPaths.push(path);
  }
  const landmarks: TileLandmark[] = [
    { kind: 'entry', cell: mainPath[0] },
    { kind: 'sanctum', cell: mainPath[mainPath.length - 1] },
  ];
  const landmarkIndices = [
    Math.floor(mainPath.length * 0.22),
    Math.floor(mainPath.length * 0.50),
    Math.floor(mainPath.length * 0.76)
  ];
  const standardKinds: TileLandmarkKind[] = ['grove', 'shrine', 'storehouse', 'ruin'];
  const hollowKinds: TileLandmarkKind[] = ['grove', 'shrine', 'ruin'];
  for (let i = 0; i < landmarkIndices.length; i++) {
    landmarks.push({
      kind: options.biome === 'hollow-march' ? hollowKinds[i] : choose(standardKinds, random),
      cell: mainPath[landmarkIndices[i]]
    });
  }

  // Entry, exit and landmark spaces are broad 5 x 5 tile rooms.
  for (const landmark of landmarks) expandRoom(landmark.cell, 2, roomCells);

  const corridorCells = new Map<string, GridCell>();
  expandPath(mainPath, corridorRadius, corridorCells);
  for (const path of branchPaths) expandPath(path, corridorRadius, corridorCells);
  // Room tiles are kept distinct from corridor tiles for wall and prop dressing.
  const walkableCells = new Map<string, GridCell>(corridorCells);
  for (const [key, cell] of roomCells) walkableCells.set(key, cell);

  const result: TileMap = {
    cellSize,
    corridorRadius,
    mainPath,
    branchPaths,
    corridorCells: [...corridorCells.values()],
    roomCells: [...roomCells.values()],
    walkableCells: [...walkableCells.values()],
    landmarks,
    entrance: mainPath[0],
    exit: mainPath[mainPath.length - 1]
  };
  validateTileMap(result);
  return result;
}

/** Fail generation before rendering if the logical tile network violates its guarantees. */
export function validateTileMap(map: TileMap): void {
  const isAdjacentPath = (path: GridCell[]) => path.every((cell, index) => index === 0
    || Math.abs(cell.x - path[index - 1].x) + Math.abs(cell.z - path[index - 1].z) === 1);
  if (map.mainPath.length < 2 || !isAdjacentPath(map.mainPath)) {
    throw new Error('Generated main route is not a continuous adjacent-tile path.');
  }
  const mainKeys = new Set(map.mainPath.map(cell => cellKey(cell.x, cell.z)));
  if (!mainKeys.has(cellKey(map.entrance.x, map.entrance.z))
    || !mainKeys.has(cellKey(map.exit.x, map.exit.z))) {
    throw new Error('Generated entrance or exit is missing from the main route.');
  }
  for (const branch of map.branchPaths) {
    if (!branch.length || !mainKeys.has(cellKey(branch[0].x, branch[0].z)) || !isAdjacentPath(branch)) {
      throw new Error('Generated branch is disconnected or contains a non-adjacent step.');
    }
    // Branches may reconnect, terminate naturally, or finish in a room.
    // Only the main route is required to reach the exit.
  }
  const walkable = new Set(map.walkableCells.map(cell => cellKey(cell.x, cell.z)));
  const entryKey = cellKey(map.entrance.x, map.entrance.z);
  const visited = new Set<string>([entryKey]);
  const queue = [map.entrance];
  while (queue.length) {
    const cell = queue.shift()!;
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nextKey = cellKey(cell.x + dx, cell.z + dz);
      if (walkable.has(nextKey) && !visited.has(nextKey)) {
        visited.add(nextKey);
        queue.push({ x: cell.x + dx, z: cell.z + dz });
      }
    }
  }
  if (!visited.has(cellKey(map.exit.x, map.exit.z))) {
    throw new Error('Generated exit is not reachable through walkable tiles.');
  }
  if (visited.size !== walkable.size) {
    throw new Error('Generated map contains a disconnected walkable tile region.');
  }
}
