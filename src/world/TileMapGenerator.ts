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
  const branchCount = Math.max(3, Math.min(16, Math.floor(options.branchCount ?? 12)));
  const segmentLength = options.segmentLength ?? 26;
  const mainSteps = Math.max(48, Math.round((8 + random() * 2) * segmentLength / cellSize));
  const startZ = Math.floor(random() * 11) - 5;
  const mainPath: GridCell[] = [{ x: 0, z: startZ }];
  let x = 0;
  let z = startZ;
  const zLimit = 8;

  // Build a continuous eastbound spine with a randomized starting row,
  // ending row, and bounded north/south drift.
  for (let column = 1; column <= mainSteps; column++) {
    x = column;
    appendStep(mainPath, x, z);
    // Keep the first seven steps straight so the authored chamber has one
    // predictable forward opening instead of accidental side-wall gaps.
    const drift = column <= 7 ? 0 : random() < 0.72 ? Math.floor(random() * 3) - 1 : 0;
    const targetZ = Math.max(-zLimit, Math.min(zLimit, z + drift));
    while (z !== targetZ) {
      z += Math.sign(targetZ - z);
      appendStep(mainPath, x, z);
    }
  }

  const branchPaths: GridCell[][] = [];
  const roomCells = new Map<string, GridCell>();
  // Fixed 9 x 9 tile entrance chamber (36 x 36 m). The long axis follows
  // the initial eastbound route before the complete map is rotated.
  const entrance = mainPath[0];
  for (let forward = -2; forward <= 6; forward++) {
    for (let lateral = -4; lateral <= 4; lateral++) {
      addCell(roomCells, entrance.x + forward, entrance.z + lateral);
    }
  }
  // Branches attach beyond the chamber so they cannot break its perimeter.
  const interior = mainPath.slice(14, Math.max(15, mainPath.length - 18));
  // Use distinct attachment points so the guaranteed bonus-room branches
  // don't all originate from the same stretch of the main route.
  const availableStarts = [...interior];
  for (let branchIndex = 0; branchIndex < branchCount; branchIndex++) {
    const startIndex = Math.floor(random() * availableStarts.length);
    const [startCell] = availableStarts.splice(startIndex, 1);
    const mainStartIndex = mainPath.findIndex(cell => cell.x === startCell.x && cell.z === startCell.z);
    const remaining = mainPath.length - mainStartIndex - 10;
    if (remaining < 6) continue;

    // Branches have three valid outcomes: reconnect to the main route,
    // terminate as a dead end, or open into a separate room.
    const outcomeRoll = random();
    const outcome: 'loop' | 'dead-end' | 'room' = branchIndex < 3
      ? 'room'
      : outcomeRoll < 0.42 ? 'loop' : outcomeRoll < 0.78 ? 'dead-end' : 'room';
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
        bx = Math.max(1, Math.min(mainSteps - 1, bx + forwardDirection));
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

  // The entry is already covered by its fixed 9 x 9 chamber. Other
  // landmarks retain their broad 5 x 5 tile room footprints.
  for (const landmark of landmarks) {
    if (landmark.kind !== 'entry') expandRoom(landmark.cell, 2, roomCells);
  }

  const corridorCells = new Map<string, GridCell>();
  expandPath(mainPath, corridorRadius, corridorCells);
  for (const path of branchPaths) expandPath(path, corridorRadius, corridorCells);
  // Room tiles are kept distinct from corridor tiles for wall and prop dressing.
  const walkableCells = new Map<string, GridCell>(corridorCells);
  for (const [key, cell] of roomCells) walkableCells.set(key, cell);

  // Rotate the complete layout into one of four cardinal orientations.
  // The entrance and exit remain at opposite outer edges of the map footprint.
  const rotation = Math.floor(random() * 4);
  const transform = (cell: GridCell): GridCell => {
    if (rotation === 1) return { x: -cell.z, z: cell.x };
    if (rotation === 2) return { x: -cell.x, z: -cell.z };
    if (rotation === 3) return { x: cell.z, z: -cell.x };
    return { x: cell.x, z: cell.z };
  };
  const transformedMainPath = mainPath.map(transform);
  const transformedBranches = branchPaths.map(path => path.map(transform));
  const transformedCorridors = [...corridorCells.values()].map(transform);
  const transformedRooms = [...roomCells.values()].map(transform);
  const transformedWalkable = [...walkableCells.values()].map(transform);
  const transformedLandmarks = landmarks.map(landmark => ({ ...landmark, cell: transform(landmark.cell) }));

  const result: TileMap = {
    cellSize,
    corridorRadius,
    mainPath: transformedMainPath,
    branchPaths: transformedBranches,
    corridorCells: transformedCorridors,
    roomCells: transformedRooms,
    walkableCells: transformedWalkable,
    landmarks: transformedLandmarks,
    entrance: transform(mainPath[0]),
    exit: transform(mainPath[mainPath.length - 1])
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
  const bounds = map.walkableCells.reduce((value, cell) => ({
    minX: Math.min(value.minX, cell.x),
    maxX: Math.max(value.maxX, cell.x),
    minZ: Math.min(value.minZ, cell.z),
    maxZ: Math.max(value.maxZ, cell.z)
  }), {
    minX: Number.POSITIVE_INFINITY,
    maxX: Number.NEGATIVE_INFINITY,
    minZ: Number.POSITIVE_INFINITY,
    maxZ: Number.NEGATIVE_INFINITY
  });
  const horizontal = Math.abs(map.exit.x - map.entrance.x) >= Math.abs(map.exit.z - map.entrance.z);
  const axisMin = horizontal ? bounds.minX : bounds.minZ;
  const axisMax = horizontal ? bounds.maxX : bounds.maxZ;
  const entryAxis = horizontal ? map.entrance.x : map.entrance.z;
  const exitAxis = horizontal ? map.exit.x : map.exit.z;
  const span = Math.max(1, axisMax - axisMin);
  const entryFraction = (entryAxis - axisMin) / span;
  const exitFraction = (exitAxis - axisMin) / span;
  if (!(entryFraction <= 1 / 3 && exitFraction >= 2 / 3)
    && !(exitFraction <= 1 / 3 && entryFraction >= 2 / 3)) {
    throw new Error('Generated entrance and exit must remain in opposite outer thirds of the map.');
  }
  for (const branch of map.branchPaths) {
    if (!branch.length || !mainKeys.has(cellKey(branch[0].x, branch[0].z)) || !isAdjacentPath(branch)) {
      throw new Error('Generated branch is disconnected or contains a non-adjacent step.');
    }
    // Branches may reconnect, terminate naturally, or finish in a room.
    // Only the main route is required to reach the exit.
  }
  const roomKeys = new Set(map.roomCells.map(cell => cellKey(cell.x, cell.z)));
  const bonusRoomBranches = map.branchPaths.filter(branch => {
    const end = branch[branch.length - 1];
    return roomKeys.has(cellKey(end.x, end.z));
  });
  if (bonusRoomBranches.length < 3) {
    throw new Error('Generated map must contain at least three bonus-room branches.');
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
