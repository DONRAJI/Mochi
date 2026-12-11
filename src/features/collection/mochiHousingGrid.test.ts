import { describe, expect, it } from "vitest";
import {
  canPlaceFurniture, footprint, furnitureOccupied, HOUSING_GRID_SIZE, housingCell, housingCoordinates,
  housingPath, projectHousingPoint, readHousingLayout,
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
    expect(canPlaceFurniture(layout, "table", housingCell(7, 6), new Set())).toBe(false);
    expect(canPlaceFurniture(layout, "table", housingCell(1, 3), new Set())).toBe(false);
    expect(canPlaceFurniture(layout, "table", housingCell(0, 0), new Set([housingCell(0, 1)]))).toBe(false);
    expect(canPlaceFurniture(layout, "table", housingCell(0, 0), new Set())).toBe(true);
  });

  it("저장한 가구를 읽을 때 꺼낸 가구와 두 의자를 각각 복원한다", () => {
    const saved = { table: housingCell(0, 0), chairA: null, chairB: housingCell(7, 7) };
    expect(readHousingLayout(JSON.stringify(saved))).toEqual(saved);
    const overlaps = readHousingLayout(JSON.stringify({ ...saved, chairA: housingCell(0, 1) }));
    expect(overlaps.chairA).toBeNull();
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
    const initial = spawnHousingResidents(2, furnitureOccupied(layout));
    const first = advanceHousingResidents(initial, furnitureOccupied(layout), new Set([1]));
    expect(first[0].from).toBe(initial[0].cell);
    expect(first[1]).toBe(initial[1]);
    expect(canPlaceFurniture(layout, "chairA", first[0].from!, residentOccupied(first))).toBe(false);
    expect(canPlaceFurniture(layout, "chairA", first[0].cell, residentOccupied(first))).toBe(false);
    const chair = housingCell(1, 3);
    const updated = furnitureOccupied({ ...layout, chairA: chair });
    const settled = first.map((resident) => ({ ...resident, from: null }));
    const moved = advanceHousingResidents(settled, updated, new Set());
    expect(moved.every(({ cell }) => !updated.has(cell))).toBe(true);
    expect(new Set(moved.map(({ cell }) => cell)).size).toBe(2);
  });
});
