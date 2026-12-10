import { describe, it, expect } from "vitest";
import { groupPlansBySlot, type PlannedMealResponse } from "./plan";

const plan = (id: string, slot: PlannedMealResponse["slot"], eaten = false): PlannedMealResponse => ({
  id,
  date: "2026-12-10",
  slot,
  mode: "eatout",
  refId: null,
  title: id,
  emoji: null,
  eaten,
});

describe("오늘 계획을 끼니별 한 줄로 (PRD 13.5-2)", () => {
  it("같은 끼니의 계획은 한 줄로 묶는다", () => {
    const groups = groupPlansBySlot([plan("즉석밥", "lunch"), plan("달걀", "lunch"), plan("김", "lunch")]);
    expect(groups).toHaveLength(1);
    expect(groups[0].plans.map((p) => p.id)).toEqual(["즉석밥", "달걀", "김"]);
  });

  it("끼니가 다르면 따로, 순서는 그대로", () => {
    const groups = groupPlansBySlot([plan("토스트", "breakfast"), plan("두부덮밥", "lunch"), plan("김", "lunch")]);
    expect(groups.map((g) => g.slot)).toEqual(["breakfast", "lunch"]);
    expect(groups[1].plans).toHaveLength(2);
  });

  it("끼니가 없는 예전 계획은 하나씩 따로 둔다", () => {
    const groups = groupPlansBySlot([plan("샐러드", null), plan("김밥", null), plan("두부덮밥", "dinner")]);
    expect(groups).toHaveLength(3);
    expect(groups.slice(0, 2).every((g) => g.plans.length === 1)).toBe(true);
  });
});
