import { describe, expect, it } from "vitest";
import {
  canPlaceFurniture, footprint, HOUSING_GRID_SIZE, housingCell, housingCoordinates,
  housingNavigationBlocked, housingPath, projectHousingPoint, readHousingLayout, saveHousingLayout,
} from "./mochiHousingGrid";
import { advanceHousingResidents, residentOccupied, spawnHousingResidents } from "./mochiHousingMovement";

describe("모찌 식탁 격자", () => {
  it("바닥 중심을 두 대각선의 교차점에 놓는다", () => {
    const back = projectHousingPoint([0, 0]);
    const front = projectHousingPoint([HOUSING_GRID_SIZE, HOUSING_GRID_SIZE]);
    const middle = projectHousingPoint([HOUSING_GRID_SIZE / 2, HOUSING_GRID_SIZE / 2]);

    expect(middle.left).toBe(back.left);
    expect(middle.left).toBe(front.left);
    expect(parseFloat(middle.top)).toBe((parseFloat(back.top) + parseFloat(front.top)) / 2);
  });

  it("식탁은 2×2칸이며 경계, 다른 가구, 모찌와 겹치는 위치에 놓을 수 없다", () => {
    const layout = readHousingLayout(null);
    expect(footprint("table", housingCell(3, 3))).toHaveLength(4);
    expect(canPlaceFurniture(layout, "table", housingCell(9, 6), new Set())).toBe(false);
    expect(canPlaceFurniture(layout, "table", housingCell(2, 4), new Set())).toBe(false);
    expect(canPlaceFurniture(layout, "table", housingCell(0, 0), new Set([housingCell(0, 1)]))).toBe(false);
    expect(canPlaceFurniture(layout, "table", housingCell(0, 0), new Set())).toBe(true);
  });

  it("저장한 가구를 읽을 때 꺼낸 가구와 두 의자를 각각 복원한다", () => {
    const saved = { table: housingCell(0, 0), chairA: null, chairB: housingCell(7, 7) };
    expect(readHousingLayout(saveHousingLayout(saved))).toEqual(saved);
    const overlaps = readHousingLayout(saveHousingLayout({ ...saved, chairA: housingCell(0, 1) }));
    expect(overlaps.chairA).toBeNull();
  });

  it("이전 8×8 배치를 가운데로 옮기고 꺼내 둔 가구는 그대로 제외한다", () => {
    expect(readHousingLayout(JSON.stringify({ table: 3 * 8 + 3, chairA: null, chairB: 7 * 8 + 7 })))
      .toEqual({ table: housingCell(4, 4), chairA: null, chairB: housingCell(8, 8) });
  });

  it("이동 경로는 가구 바로 옆 칸에도 여유를 둔다", () => {
    const layout = { table: housingCell(4, 4), chairA: null, chairB: null };
    const blocked = housingNavigationBlocked(layout);
    expect(blocked.has(housingCell(3, 4))).toBe(true);
    expect(blocked.has(housingCell(1, 1))).toBe(false);
    expect(housingPath(housingCell(2, 4), housingCell(7, 4), blocked).length).toBeGreaterThan(7);
    expect(canPlaceFurniture(layout, "chairA", housingCell(1, 0), new Set([housingCell(2, 0)]))).toBe(false);
  });

  it("의자의 등받이가 바닥 칸 바깥에 보이는 대각선도 피한다", () => {
    const chair = housingCell(2, 4);
    const coveredByBack = housingCell(1, 3);
    const layout = { table: null, chairA: chair, chairB: null };
    expect(footprint("chairA", chair)).not.toContain(coveredByBack);
    expect(housingNavigationBlocked(layout).has(coveredByBack)).toBe(true);
    expect(canPlaceFurniture({ ...layout, chairA: null }, "chairA", chair, new Set([coveredByBack]))).toBe(false);

    const path = housingPath(housingCell(1, 2), housingCell(0, 4), housingNavigationBlocked(layout));
    expect(path.length).toBeGreaterThan(0);
    expect(path).not.toContain(coveredByBack);
  });

  it("식탁을 만나면 옆 칸으로 돌아가고 막힌 모서리에서는 경로를 만들지 않는다", () => {
    const start = housingCell(2, 3);
    const goal = housingCell(5, 3);
    const blocked = new Set(footprint("table", housingCell(3, 3)));
    const path = housingPath(start, goal, blocked);
    expect(path).toHaveLength(5);
    expect(path.at(-1)).toBe(goal);
    expect(path.every((cell) => !blocked.has(cell))).toBe(true);
    [start, ...path].slice(0, -1).forEach((cell, index) => {
      const [column, row] = housingCoordinates(cell);
      const [x, y] = housingCoordinates(path[index]);
      expect(Math.abs(column - x) + Math.abs(row - y)).toBe(1);
    });
    expect(housingPath(0, goal, new Set([housingCell(0, 1), housingCell(1, 0)]))).toEqual([]);
  });

  it("가구를 옮겨도 기어가는 모찌의 출발·도착 칸을 보존하고 새 경로에서 가구를 피한다", () => {
    const layout = readHousingLayout(null);
    const initial = spawnHousingResidents(2, housingNavigationBlocked(layout));
    const first = advanceHousingResidents(initial, housingNavigationBlocked(layout), new Set([1]));
    expect(first[0].from).toBe(initial[0].cell);
    expect(first[1]).toBe(initial[1]);
    expect(canPlaceFurniture(layout, "chairA", first[0].from!, residentOccupied(first))).toBe(false);
    expect(canPlaceFurniture(layout, "chairA", first[0].cell, residentOccupied(first))).toBe(false);
    const chair = housingCell(1, 3);
    const updated = housingNavigationBlocked({ ...layout, chairA: chair });
    const settled = first.map((resident) => ({ ...resident, from: null }));
    const moved = advanceHousingResidents(settled, updated, new Set());
    expect(moved.every(({ cell }) => !updated.has(cell))).toBe(true);
    expect(new Set(moved.map(({ cell }) => cell)).size).toBe(2);
  });
});
