import { housingCell, housingPath, nearestHousingCell } from "./mochiHousingGrid";
import { HOUSING_FRONT, housingFacingBetween, type HousingFacing } from "./mochiHousingFacing";

export const HOUSING_MOVE_MS = 780;

const SPAWNS = [housingCell(2, 6), housingCell(7, 3), housingCell(6, 7), housingCell(3, 2)];
const DESTINATIONS = [
  housingCell(3, 2), housingCell(6, 7), housingCell(2, 3), housingCell(8, 5),
  housingCell(2, 8), housingCell(7, 2), housingCell(4, 8), housingCell(4, 1),
];

export interface HousingResident {
  cell: number;
  from: number | null;
  target: number;
  rest: boolean;
  facing: HousingFacing;
  previousFacing: HousingFacing;
}

export function spawnHousingResidents(count: number, furniture: ReadonlySet<number>): HousingResident[] {
  const blocked = new Set(furniture);
  return SPAWNS.slice(0, count).map((spawn, index) => {
    const cell = nearestHousingCell(spawn, blocked);
    blocked.add(cell);
    return { cell, from: null, target: index, rest: false, facing: HOUSING_FRONT, previousFacing: HOUSING_FRONT };
  });
}

export function residentOccupied(residents: readonly HousingResident[]) {
  return new Set(residents.flatMap(({ cell, from }) => from === null ? [cell] : [cell, from]));
}

export function advanceHousingResidents(residents: HousingResident[], furniture: ReadonlySet<number>, paused: ReadonlySet<number>) {
  // Reserve the other characters' occupied cells and every destination chosen during this beat.
  const reserved = new Set([...furniture, ...residentOccupied(residents)]);
  return residents.map((resident, index) => {
    if (paused.has(index) || resident.from !== null) return resident;
    if (resident.rest) return { ...resident, rest: false };
    for (let offset = 0; offset < DESTINATIONS.length; offset++) {
      const target = (resident.target + offset) % DESTINATIONS.length;
      const goal = DESTINATIONS[target];
      const [step] = housingPath(resident.cell, goal, reserved);
      if (step === undefined) continue;
      reserved.add(step);
      return {
        cell: step,
        from: resident.cell,
        facing: housingFacingBetween(resident.cell, step),
        previousFacing: resident.facing,
        target: step === goal ? (target + 1) % DESTINATIONS.length : target,
        rest: step === goal,
      };
    }
    return resident;
  });
}
