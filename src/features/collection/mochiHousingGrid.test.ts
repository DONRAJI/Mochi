import { describe, expect, it } from "vitest";
import { HOUSING_GRID_SIZE, HOUSING_WALK_ROUTES, projectHousingPoint } from "./mochiHousingGrid";

describe("모찌 식탁 격자", () => {
  it("바닥 중심을 두 대각선의 교차점에 놓는다", () => {
    const back = projectHousingPoint([0, 0]);
    const front = projectHousingPoint([HOUSING_GRID_SIZE, HOUSING_GRID_SIZE]);
    const middle = projectHousingPoint([HOUSING_GRID_SIZE / 2, HOUSING_GRID_SIZE / 2]);

    expect(middle.left).toBe(back.left);
    expect(middle.left).toBe(front.left);
    expect(parseFloat(middle.top)).toBe((parseFloat(back.top) + parseFloat(front.top)) / 2);
  });

  it("각 산책로는 방을 벗어나지 않으며 한 번에 한 방향으로 이동한다", () => {
    const occupied = new Set<string>();
    for (const route of HOUSING_WALK_ROUTES) {
      route.forEach(([column, row], index) => {
        const [nextColumn, nextRow] = route[(index + 1) % route.length];
        expect(column).toBeGreaterThan(0);
        expect(column).toBeLessThan(HOUSING_GRID_SIZE);
        expect(row).toBeGreaterThan(0);
        expect(row).toBeLessThan(HOUSING_GRID_SIZE);
        expect(Number(column === nextColumn) + Number(row === nextRow)).toBe(1);
        const key = `${column},${row}`;
        expect(occupied.has(key)).toBe(false);
        occupied.add(key);
      });
    }
  });
});
