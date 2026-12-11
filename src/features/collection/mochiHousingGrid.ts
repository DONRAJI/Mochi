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

export const HOUSING_WALK_ROUTES: readonly (readonly HousingPoint[])[] = [
  [[2.5, 5.5], [1.5, 5.5], [1.5, 6.5], [2.5, 6.5]],
  [[5.5, 2.5], [5.5, 1.5], [6.5, 1.5], [6.5, 2.5]],
  [[5.5, 5.5], [6.5, 5.5], [6.5, 6.5], [5.5, 6.5]],
  [[2.5, 2.5], [1.5, 2.5], [1.5, 1.5], [2.5, 1.5]],
];
