import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { cardSeasonAt } from "./cardSeason";

const christmas = ["gingerbread", "hot-cocoa"];
const winter = ["bungeoppang", "hotteok"];

function at(when: string) {
  return cardSeasonAt(Date.parse(when))?.cardIds;
}

describe("시즌 카드 뽑기", () => {
  it("한국 시간 12월 1일에 크리스마스 팩을 연다", () => {
    expect(at("2026-11-30T14:59:59Z")).toBeUndefined();
    expect(at("2026-11-30T15:00:00Z")).toEqual(christmas);
  });

  it("12월 27일에 겨울 간식 팩으로 교체한다", () => {
    expect(at("2026-12-26T23:59:59+09:00")).toEqual(christmas);
    expect(at("2026-12-27T00:00:00+09:00")).toEqual(winter);
    expect(at("2027-01-01T00:00:00+09:00")).toEqual(winter);
  });

  it("윤년 2월 말일에도 겨울 팩을 유지하고 3월부터 쉰다", () => {
    expect(at("2028-02-29T23:59:59+09:00")).toEqual(winter);
    expect(at("2028-03-01T00:00:00+09:00")).toBeUndefined();
  });

  it("뽑을 수 있는 시즌 카드에는 이미지가 있다", () => {
    for (const id of [...christmas, ...winter]) {
      const image = join(process.cwd(), "public", "mochi-cards", `${id}.webp`);
      expect(existsSync(image), image).toBe(true);
    }
  });
});
