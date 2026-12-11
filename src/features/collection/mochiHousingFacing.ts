import { housingCoordinates } from "./mochiHousingGrid";

export type HousingFacing = 45 | 135 | 225 | 315;
export const HOUSING_FRONT: HousingFacing = 315;

export function housingFacingBetween(from: number, to: number): HousingFacing {
  const [column, row] = housingCoordinates(from);
  const [nextColumn, nextRow] = housingCoordinates(to);
  if (nextColumn > column) return 45;
  if (nextRow < row) return 135;
  if (nextColumn < column) return 225;
  return 315;
}

export function nearestFacingAngle(current: number, facing: number) {
  return current + ((facing - current + 540) % 360 + 360) % 360 - 180;
}

export function housingTurnSeconds(from: HousingFacing, to: HousingFacing) {
  const distance = Math.abs(nearestFacingAngle(from, to) - from);
  return distance === 0 ? 0 : distance === 180 ? .34 : .24;
}

export function housingGreetingFacing(facing: HousingFacing): HousingFacing {
  return facing < 180 ? 45 : 315;
}

export const HOUSING_VIEW_ANGLES = [45, 90, 135, 225, 270, 315] as const;

export function housingViewOpacity(angle: number, index: number) {
  const view = HOUSING_VIEW_ANGLES[index];
  const previous = HOUSING_VIEW_ANGLES[index - 1] ?? HOUSING_VIEW_ANGLES.at(-1)! - 360;
  const next = HOUSING_VIEW_ANGLES[index + 1] ?? HOUSING_VIEW_ANGLES[0] + 360;
  const relative = nearestFacingAngle(view, angle);
  if (relative < previous || relative > next) return 0;
  const progress = relative < view ? (relative - previous) / (view - previous) : (next - relative) / (next - view);
  return progress * progress * (3 - 2 * progress);
}
