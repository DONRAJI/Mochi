import { FURNITURE_BASELINE, FURNITURE_IDS, HOUSING_FURNITURE, HOUSING_GRID_SIZE,
  furnitureFront, housingDepth, projectHousingCell, projectHousingPoint, type HousingLayout } from "./mochiHousingGrid";

export const ROOM_BACKGROUND = "/mochi/table/dining-room-expanded.webp";
export const ROOM_RESIDENT_BASELINE = .87;
export const ROOM_RESIDENT_WIDTH = 15.5;

export const ROOM_GRID_LINES = Array.from({ length: HOUSING_GRID_SIZE - 1 }, (_, i) => i + 1)
  .flatMap((i) => [
    { start: projectHousingPoint([i, 0]), end: projectHousingPoint([i, HOUSING_GRID_SIZE]), reverse: true },
    { start: projectHousingPoint([0, i]), end: projectHousingPoint([HOUSING_GRID_SIZE, i]), reverse: false },
  ]);

export function roomFurnitureSprites(layout: HousingLayout) {
  return FURNITURE_IDS.flatMap((id) => {
    const cell = layout[id];
    if (cell === null) return [];
    const { image, width, size } = HOUSING_FURNITURE[id];
    return [{ id, image, width, baseline: FURNITURE_BASELINE,
      ...projectHousingPoint(furnitureFront(id, cell)), depth: housingDepth(cell) + (size * 2 - 2) * 4 }];
  });
}

export function roomResidentSprite(cell: number) {
  return { ...projectHousingCell(cell), width: ROOM_RESIDENT_WIDTH, baseline: ROOM_RESIDENT_BASELINE, depth: housingDepth(cell) + 1 };
}
