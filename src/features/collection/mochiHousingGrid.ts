export const HOUSING_GRID_SIZE = 8;

export type HousingPoint = readonly [column: number, row: number];

// The four floor corners in dining-room.webp, expressed as a percentage of the stage.
const FLOOR = { center: 50, rear: 40.2, halfWidth: 42.5, halfDepth: 25 };

export function projectHousingPoint([column, row]: HousingPoint) {
  return {
    left: `${FLOOR.center + (column - row) * FLOOR.halfWidth / HOUSING_GRID_SIZE}%`,
    top: `${FLOOR.rear + (column + row) * FLOOR.halfDepth / HOUSING_GRID_SIZE}%`,
  };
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

export const HOUSING_FURNITURE = {
  table: { label: "작은 식탁", size: 2, image: "/mochi/table/furniture-table.webp", width: 23 },
  chairA: { label: "의자 1", size: 1, image: "/mochi/table/furniture-chair.webp", width: 13 },
  chairB: { label: "의자 2", size: 1, image: "/mochi/table/furniture-chair.webp", width: 13 },
} as const;

export type HousingFurniture = keyof typeof HOUSING_FURNITURE;
export const FURNITURE_IDS: HousingFurniture[] = ["table", "chairA", "chairB"];
export type HousingLayout = Record<HousingFurniture, number | null>;

const INITIAL_LAYOUT: HousingLayout = { table: housingCell(3, 3), chairA: housingCell(2, 4), chairB: housingCell(5, 3) };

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

export function canPlaceFurniture(layout: HousingLayout, id: HousingFurniture, cell: number, residents: ReadonlySet<number>) {
  const occupied = furnitureOccupied(layout, id);
  const cells = footprint(id, cell);
  return cells.length > 0 && cells.every((next) => !occupied.has(next) && !residents.has(next));
}

export function readHousingLayout(value: string | null): HousingLayout {
  if (!value) return { ...INITIAL_LAYOUT };
  try {
    const data: unknown = JSON.parse(value);
    if (!data || typeof data !== "object" || Array.isArray(data)) return { ...INITIAL_LAYOUT };
    const layout: HousingLayout = { table: null, chairA: null, chairB: null };
    for (const id of FURNITURE_IDS) {
      const cell: unknown = Object.hasOwn(data, id) ? (data as Partial<HousingLayout>)[id] : INITIAL_LAYOUT[id];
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
