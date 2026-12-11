export const HOUSING_GRID_SIZE = 10;
const PREVIOUS_GRID_SIZE = 8;

export type HousingPoint = readonly [column: number, row: number];

// The four floor corners in dining-room-expanded.webp, as a percentage of the stage.
const FLOOR = { center: 50, rear: 40.2, halfWidth: 42.5, halfDepth: 25 };

function projectPercent([column, row]: HousingPoint): HousingPoint {
  return [FLOOR.center + (column - row) * FLOOR.halfWidth / HOUSING_GRID_SIZE,
    FLOOR.rear + (column + row) * FLOOR.halfDepth / HOUSING_GRID_SIZE];
}

export function projectHousingPoint(point: HousingPoint) {
  const [left, top] = projectPercent(point);
  return { left: `${left}%`, top: `${top}%` };
}

export const HOUSING_CELLS = Array.from({ length: HOUSING_GRID_SIZE ** 2 }, (_, index) => index);

export function housingCoordinates(cell: number): HousingPoint {
  return [cell % HOUSING_GRID_SIZE, Math.floor(cell / HOUSING_GRID_SIZE)];
}

export function housingCell(column: number, row: number) {
  return row * HOUSING_GRID_SIZE + column;
}

export function projectHousingCell(cell: number) {
  const [column, row] = housingCoordinates(cell);
  return projectHousingPoint([column + .5, row + .5]);
}

export function housingDepth(cell: number) {
  const [column, row] = housingCoordinates(cell);
  return (column + row + 1) * 4;
}

export const HOUSING_CELL_WIDTH = FLOOR.halfWidth * 2 / HOUSING_GRID_SIZE;
export const HOUSING_CELL_HEIGHT = FLOOR.halfDepth * 2 / HOUSING_GRID_SIZE;
export const HOUSING_GRID_LINE_WIDTH = Math.hypot(FLOOR.halfWidth, FLOOR.halfDepth);
export const HOUSING_GRID_LINE_ANGLE = Math.atan2(FLOOR.halfDepth, FLOOR.halfWidth) * 180 / Math.PI;

export const HOUSING_FURNITURE = {
  table: { label: "작은 식탁", size: 2, image: "/mochi/table/furniture-table.webp", width: 19, bounds: [5, 35, 251, 241] },
  chairA: { label: "의자 1", size: 1, image: "/mochi/table/furniture-chair.webp", width: 11, bounds: [44, 8, 211, 241] },
  chairB: { label: "의자 2", size: 1, image: "/mochi/table/furniture-chair.webp", width: 11, bounds: [44, 8, 211, 241] },
} as const;

export const FURNITURE_BASELINE = .94;

export type HousingFurniture = keyof typeof HOUSING_FURNITURE;
export const FURNITURE_IDS: HousingFurniture[] = ["table", "chairA", "chairB"];
export type HousingLayout = Record<HousingFurniture, number | null>;

const INITIAL_LAYOUT: HousingLayout = { table: housingCell(4, 4), chairA: housingCell(3, 5), chairB: housingCell(6, 4) };

export function footprint(id: HousingFurniture, cell: number) {
  if (!Number.isInteger(cell) || cell < 0 || cell >= HOUSING_CELLS.length) return [];
  const [column, row] = housingCoordinates(cell);
  const { size } = HOUSING_FURNITURE[id];
  if (column + size > HOUSING_GRID_SIZE || row + size > HOUSING_GRID_SIZE) return [];
  return Array.from({ length: size ** 2 }, (_, i) => housingCell(column + i % size, row + Math.floor(i / size)));
}

export function furnitureOccupied(layout: HousingLayout, except?: HousingFurniture) {
  return new Set(FURNITURE_IDS.flatMap((id) => {
    const cell = layout[id];
    return id !== except && cell !== null ? footprint(id, cell) : [];
  }));
}

export function furnitureFront(id: HousingFurniture, cell: number): HousingPoint {
  const [column, row] = housingCoordinates(cell);
  const { size } = HOUSING_FURNITURE[id];
  return [column + size, row + size];
}

function furnitureClearance(id: HousingFurniture, origin: number, occupied: number[]) {
  if (!occupied.length) return [];
  const { width, bounds } = HOUSING_FURNITURE[id];
  const [x, y] = projectPercent(furnitureFront(id, origin));
  const [left, top, right, bottom] = bounds.map((edge) => edge / 256);
  // Pad by half a step so a line between two valid tile centers cannot cross the sprite.
  const paddingX = HOUSING_CELL_WIDTH / 4;
  const paddingY = HOUSING_CELL_HEIGHT / 4;
  const projected = HOUSING_CELLS.filter((cell) => {
    const [column, row] = housingCoordinates(cell);
    const [cx, cy] = projectPercent([column + .5, row + .5]);
    return cx >= x + (left - .5) * width - paddingX && cx <= x + (right - .5) * width + paddingX &&
      cy >= y + (top - FURNITURE_BASELINE) * width - paddingY && cy <= y + (bottom - FURNITURE_BASELINE) * width + paddingY;
  });
  return [...occupied, ...occupied.flatMap(adjacentCells), ...projected];
}

export function canPlaceFurniture(layout: HousingLayout, id: HousingFurniture, cell: number, residents: ReadonlySet<number>) {
  const occupied = furnitureOccupied(layout, id);
  const cells = footprint(id, cell);
  return cells.length > 0 && cells.every((next) => !occupied.has(next)) &&
    (!residents.size || furnitureClearance(id, cell, cells).every((next) => !residents.has(next)));
}

export function housingNavigationBlocked(layout: HousingLayout) {
  return new Set(FURNITURE_IDS.flatMap((id) => {
    const origin = layout[id];
    return origin === null ? [] : furnitureClearance(id, origin, footprint(id, origin));
  }));
}

export function saveHousingLayout(layout: HousingLayout) {
  return JSON.stringify({ grid: HOUSING_GRID_SIZE, items: layout });
}

export function readHousingLayout(value: string | null): HousingLayout {
  if (!value) return { ...INITIAL_LAYOUT };
  try {
    const data: unknown = JSON.parse(value);
    if (!data || typeof data !== "object" || Array.isArray(data)) return { ...INITIAL_LAYOUT };
    const wrapped = "grid" in data;
    const items = wrapped && data.grid === HOUSING_GRID_SIZE && "items" in data ? data.items : data;
    if (!items || typeof items !== "object" || Array.isArray(items) || (wrapped && items === data)) return { ...INITIAL_LAYOUT };
    const layout: HousingLayout = { table: null, chairA: null, chairB: null };
    for (const id of FURNITURE_IDS) {
      const stored: unknown = Object.hasOwn(items, id) ? (items as Partial<HousingLayout>)[id] : undefined;
      let cell = stored === undefined ? INITIAL_LAYOUT[id] : stored;
      if (!wrapped && typeof stored === "number" && Number.isInteger(stored) && stored >= 0 && stored < PREVIOUS_GRID_SIZE ** 2) {
        cell = housingCell(stored % PREVIOUS_GRID_SIZE + 1, Math.floor(stored / PREVIOUS_GRID_SIZE) + 1);
      } else if (!wrapped && typeof stored === "number") {
        cell = null;
      }
      if (typeof cell === "number" && canPlaceFurniture(layout, id, cell, new Set())) layout[id] = cell;
    }
    return layout;
  } catch {
    return { ...INITIAL_LAYOUT };
  }
}

function adjacentCells(cell: number) {
  const [column, row] = housingCoordinates(cell);
  return [
    ...(column > 0 ? [cell - 1] : []),
    ...(column < HOUSING_GRID_SIZE - 1 ? [cell + 1] : []),
    ...(row > 0 ? [cell - HOUSING_GRID_SIZE] : []),
    ...(row < HOUSING_GRID_SIZE - 1 ? [cell + HOUSING_GRID_SIZE] : []),
  ];
}

/** Breadth-first search returns every entered cell, excluding the origin. */
export function housingPath(start: number, goal: number, blocked: ReadonlySet<number>): number[] {
  if (start === goal || blocked.has(goal)) return [];
  const queue = [start];
  const visited = new Map<number, number>([[start, start]]);
  for (let index = 0; index < queue.length; index++) {
    for (const step of adjacentCells(queue[index])) {
      if (blocked.has(step) || visited.has(step)) continue;
      visited.set(step, queue[index]);
      if (step === goal) {
        const path = [step];
        let previous = queue[index];
        while (previous !== start) {
          path.unshift(previous);
          previous = visited.get(previous)!;
        }
        return path;
      }
      queue.push(step);
    }
  }
  return [];
}

export function nearestHousingCell(start: number, blocked: ReadonlySet<number>) {
  const [column, row] = housingCoordinates(start);
  const distance = (cell: number) => {
    const [x, y] = housingCoordinates(cell);
    return Math.abs(x - column) + Math.abs(y - row);
  };
  return HOUSING_CELLS.filter((cell) => !blocked.has(cell)).sort((a, b) => distance(a) - distance(b))[0];
}
