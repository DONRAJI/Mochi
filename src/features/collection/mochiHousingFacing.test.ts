import { describe, expect, it } from "vitest";
import { housingCell } from "./mochiHousingGrid";
import {
  HOUSING_VIEW_ANGLES, housingFacingBetween, housingGreetingFacing, housingTurnSeconds,
  housingViewOpacity, nearestFacingAngle,
} from "./mochiHousingFacing";

describe("모찌 방 방향 전환", () => {
  it("격자의 네 방향을 앞과 뒤로 구분한다", () => {
    const center = housingCell(4, 4);
    expect(housingFacingBetween(center, housingCell(5, 4))).toBe(45);
    expect(housingFacingBetween(center, housingCell(4, 3))).toBe(135);
    expect(housingFacingBetween(center, housingCell(3, 4))).toBe(225);
    expect(housingFacingBetween(center, housingCell(4, 5))).toBe(315);
    expect(housingGreetingFacing(135)).toBe(45);
    expect(housingGreetingFacing(225)).toBe(315);
  });

  it("반 바퀴 전환은 더 짧은 회전보다 시간을 길게 두고 360도 경계를 연속해서 지난다", () => {
    expect(housingTurnSeconds(45, 225)).toBeGreaterThan(housingTurnSeconds(45, 135));
    expect(housingTurnSeconds(315, 315)).toBe(0);
    expect(nearestFacingAngle(315, 45)).toBe(405);
    expect(nearestFacingAngle(45, 315)).toBe(-45);
  });

  it("옆모습을 지나 뒷모습으로 돌고 중간 방향에서도 이미지가 비지 않는다", () => {
    expect(housingViewOpacity(90, 1)).toBe(1);
    expect(housingViewOpacity(135, 2)).toBe(1);
    expect(housingViewOpacity(-90, 4)).toBe(1);
    for (let degrees = -360; degrees <= 720; degrees += 3) {
      const visible = HOUSING_VIEW_ANGLES.reduce((sum, _, index) => sum + housingViewOpacity(degrees, index), 0);
      expect(visible).toBeCloseTo(1);
    }
  });
});
