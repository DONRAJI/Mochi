import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  CARD_SEASONS,
  SEASON_GUARANTEE_EVERY,
  SEASON_RATE,
  activeCardSeasons,
  inSeasonCardIds,
  resolveSeasonalDraw,
} from "./cardSeason";

const christmas = ["gingerbread", "hot-cocoa"];
const winter = ["bungeoppang", "hotteok"];
const all = new Set([...christmas, ...winter]);

function ids(when: string) {
  return [...inSeasonCardIds(Date.parse(when))].sort();
}

describe("시즌 기간", () => {
  it("한국 시간 12월 1일에 크리스마스와 겨울 간식이 함께 열린다", () => {
    expect(ids("2026-11-30T14:59:59Z")).toEqual([]);
    expect(ids("2026-11-30T15:00:00Z")).toEqual([...christmas, ...winter].sort());
  });

  it("12월 27일부터는 겨울 간식만", () => {
    expect(ids("2026-12-26T23:59:59+09:00")).toEqual([...christmas, ...winter].sort());
    expect(ids("2026-12-27T00:00:00+09:00")).toEqual([...winter].sort());
    expect(ids("2027-01-15T12:00:00+09:00")).toEqual([...winter].sort());
  });

  it("윤년 2월 말일까지 겨울, 3월부터 쉰다", () => {
    expect(ids("2028-02-29T23:59:59+09:00")).toEqual([...winter].sort());
    expect(ids("2028-03-01T00:00:00+09:00")).toEqual([]);
    expect(activeCardSeasons(Date.parse("2027-07-01T12:00:00+09:00"))).toEqual([]);
  });

  it("시즌 카드에는 이미지가 있다", () => {
    for (const id of CARD_SEASONS.flatMap((s) => s.cardIds)) {
      const image = join(process.cwd(), "public", "mochi-cards", `${id}.webp`);
      expect(existsSync(image), image).toBe(true);
    }
  });
});

describe("일반 뽑기에 섞이는 시즌 카드", () => {
  const dec = Date.parse("2026-12-10T12:00:00+09:00");
  const jan = Date.parse("2027-01-10T12:00:00+09:00");
  const key = "2026-12-01";
  const base = {
    now: dec, owned: new Set<string>(), available: all, previous: { key, misses: 0 }, randPick: 0,
  };

  it("시즌 확률 안이면 시즌 카드, 밖이면 평소 뽑기", () => {
    expect(resolveSeasonalDraw({ ...base, rand: SEASON_RATE - 0.01 }).id).not.toBeNull();
    expect(resolveSeasonalDraw({ ...base, rand: SEASON_RATE })).toEqual({ id: null, key, misses: 1 });
  });

  it("시즌 카드 없이 네 번 뽑았으면 다섯 번째에 보장하고 초기화한다", () => {
    const next = resolveSeasonalDraw({
      ...base, rand: 0.99, previous: { key, misses: SEASON_GUARANTEE_EVERY - 1 },
    });
    expect(next).toEqual({ id: "gingerbread", key, misses: 0 });
    expect(resolveSeasonalDraw({ ...base, rand: 0.99, previous: next }).id).toBeNull();
  });

  it("일찍 뽑아도 초기화되며 새 시즌은 다른 해의 누적을 가져오지 않는다", () => {
    expect(resolveSeasonalDraw({ ...base, rand: 0, previous: { key, misses: 2 } }).misses).toBe(0);
    expect(resolveSeasonalDraw({
      ...base, rand: 0.99, previous: { key: "2025-12-01", misses: 4 },
    })).toEqual({ id: null, key, misses: 1 });
  });

  it("같은 겨울에는 크리스마스 팩이 닫히고 해를 넘겨도 진행이 이어진다", () => {
    expect(resolveSeasonalDraw({
      ...base, now: jan, rand: 0.99, previous: { key, misses: 4 },
    })).toEqual({ id: "bungeoppang", key, misses: 0 });
  });

  it("먼저 끝나는 크리스마스 카드부터, 아직 없는 카드만", () => {
    expect(christmas).toContain(resolveSeasonalDraw({ ...base, rand: 0 }).id);
    const owned = new Set(["gingerbread"]);
    expect(resolveSeasonalDraw({ ...base, owned, rand: 0, randPick: 0.99 }).id).toBe("hot-cocoa");
    const ownedChristmas = new Set(christmas);
    expect(winter).toContain(resolveSeasonalDraw({ ...base, owned: ownedChristmas, rand: 0 }).id);
  });

  it("이번 시즌 카드를 다 모으면 더는 섞지 않는다(중복 낭비 없음)", () => {
    expect(resolveSeasonalDraw({ ...base, owned: all, rand: 0, previous: { key, misses: 4 } }))
      .toEqual({ id: null, key: null, misses: 0 });
  });

  it("지난 시즌 카드는 나오지 않는다", () => {
    for (let i = 0; i < 20; i++) {
      const { id } = resolveSeasonalDraw({ ...base, now: jan, rand: 0, randPick: i / 20 });
      expect(winter).toContain(id);
    }
  });

  it("DB에 카드가 없으면(마이그레이션 전) 평소대로 뽑는다", () => {
    expect(resolveSeasonalDraw({ ...base, available: new Set(), rand: 0 }).id).toBeNull();
  });

  it("시즌이 아니면 평소대로 뽑는다", () => {
    const jul = Date.parse("2027-07-01T12:00:00+09:00");
    expect(resolveSeasonalDraw({ ...base, now: jul, rand: 0 }).id).toBeNull();
  });

  it("10번 뽑는 사용자는 크리스마스 카드 2장을 반드시 만난다(시즌 안 놓침)", () => {
    // 확률은 전부 빗나가고 보장만으로: 5·10번째 → 크리스마스 2장
    const owned = new Set<string>();
    let previous: { key: string | null; misses: number } = { key: null, misses: 0 };
    for (let n = 0; n < 10; n++) {
      const draw = resolveSeasonalDraw({ ...base, owned, previous, rand: 0.99 });
      previous = draw;
      if (draw.id) owned.add(draw.id);
    }
    expect([...owned].sort()).toEqual([...christmas].sort());
  });
});
