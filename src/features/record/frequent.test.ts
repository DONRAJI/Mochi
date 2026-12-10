import { describe, it, expect } from "vitest";
import { rankRecentCombos, type ComboSource } from "./frequent";

// 2026-12-0N 한국 시각 hh:00
const kst = (day: number, hour: number) =>
  new Date(Date.UTC(2026, 11, day, hour - 9)).toISOString();

const row = (
  title: string | null,
  day: number,
  hour: number,
  slot: string | null = null,
  mode = "eatout",
  refId: string | null = null,
): ComboSource => ({ mode, refId, title, slot, eatenAt: kst(day, hour) });

describe("다시 먹을 한 끼 (끼니 단위 조합)", () => {
  it("같은 날 같은 끼니에 따로 남긴 것을 한 끼로 묶는다", () => {
    const [combo] = rankRecentCombos([
      row("즉석밥", 3, 12, "lunch"),
      row("달걀", 3, 12, "lunch"),
      row("김", 3, 12, "lunch"),
    ]);
    expect(combo.items.map((i) => i.title)).toEqual(["즉석밥", "달걀", "김"]);
    expect(combo.count).toBe(1);
  });

  it("횟수는 음식 기록 수가 아니라 같은 조합을 먹은 끼니 수다", () => {
    const rows = [1, 2, 3].flatMap((d) => [row("즉석밥", d, 12, "lunch"), row("김", d, 12, "lunch")]);
    rows.push(row("즉석밥", 4, 19, "dinner")); // 즉석밥만 먹은 끼니는 다른 조합
    const combos = rankRecentCombos(rows);
    const riceAndGim = combos.find((c) => c.items.length === 2)!;
    expect(riceAndGim.count).toBe(3);
    expect(combos.find((c) => c.items.length === 1)!.count).toBe(1);
  });

  it("최근에 먹은 조합부터 보여준다", () => {
    const combos = rankRecentCombos([
      ...[1, 2, 3, 4].map((d) => row("샐러드", d, 12, "lunch")),
      row("두부덮밥", 5, 19, "dinner"),
    ]);
    expect(combos.map((c) => c.items[0].title)).toEqual(["두부덮밥", "샐러드"]);
  });

  it("간식과 이름 없는 기록(사진만)은 뺀다", () => {
    const combos = rankRecentCombos([
      row("아메리카노", 3, 15, "snack"),
      row(null, 3, 12, "lunch"),
      row("김밥", 3, 12, "lunch"),
    ]);
    expect(combos).toHaveLength(1);
    expect(combos[0].items.map((i) => i.title)).toEqual(["김밥"]);
  });

  it("카탈로그는 refId로, 직접 입력은 이름으로 같은 것을 가린다(띄어쓰기·대소문자 무시)", () => {
    const combos = rankRecentCombos([
      row("카페 라떼", 1, 12, "lunch"),
      row("카페라떼", 2, 12, "lunch"),
      row("김치찌개", 1, 19, "dinner", "cook", "r1"),
      row("김치찌개(수정)", 2, 19, "dinner", "cook", "r1"),
    ]);
    expect(combos).toHaveLength(2);
    expect(combos.every((c) => c.count === 2)).toBe(true);
  });

  it("끼니가 없는 옛 기록은 한국 시각으로 끼니를 추정한다", () => {
    const [combo] = rankRecentCombos([row("즉석밥", 3, 12), row("김", 3, 13)]);
    expect(combo.items).toHaveLength(2);
  });
});
