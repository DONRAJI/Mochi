import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { mochiSpriteSrc, SEASON_SPRITES, seasonAt, type MochiSeason } from "./season";

/** KST 날짜·시각 → epoch ms */
function kst(date: string, time = "12:00"): number {
  return Date.parse(`${date}T${time}:00+09:00`);
}

describe("seasonAt", () => {
  it("크리스마스: 12/1 ~ 12/26 (KST)", () => {
    expect(seasonAt(kst("2026-11-30"))).toBeNull();
    expect(seasonAt(kst("2026-12-01", "00:00"))).toBe("christmas");
    expect(seasonAt(kst("2026-12-25"))).toBe("christmas");
    expect(seasonAt(kst("2026-12-26", "23:59"))).toBe("christmas");
    expect(seasonAt(kst("2026-12-27", "00:00"))).toBeNull();
  });

  it("KST 기준이다 — UTC로는 11/30 15시여도 한국은 12/1", () => {
    expect(seasonAt(Date.parse("2026-11-30T15:00:00Z"))).toBe("christmas");
    expect(seasonAt(Date.parse("2026-11-30T14:59:00Z"))).toBeNull();
  });

  it("새해: 1/1 ~ 1/3", () => {
    expect(seasonAt(kst("2026-12-31"))).toBeNull();
    expect(seasonAt(kst("2027-01-01", "00:00"))).toBe("newyear");
    expect(seasonAt(kst("2027-01-03"))).toBe("newyear");
    expect(seasonAt(kst("2027-01-04"))).toBeNull();
  });

  it("설: 2027 설날(2/7) 전날 ~ 이틀 뒤 = 2/6 ~ 2/9", () => {
    expect(seasonAt(kst("2027-02-05"))).toBeNull();
    expect(seasonAt(kst("2027-02-06"))).toBe("newyear");
    expect(seasonAt(kst("2027-02-07"))).toBe("newyear");
    expect(seasonAt(kst("2027-02-09"))).toBe("newyear");
    expect(seasonAt(kst("2027-02-10"))).toBeNull();
  });

  it("설날 표에 없는 해는 설 기간 없이 1/1~1/3만", () => {
    expect(seasonAt(kst("2099-01-02"))).toBe("newyear");
    expect(seasonAt(kst("2099-02-01"))).toBeNull();
  });

  it("평소엔 시즌이 아니다", () => {
    expect(seasonAt(kst("2027-05-05"))).toBeNull();
    expect(seasonAt(kst("2027-09-15"))).toBeNull();
  });
});

describe("mochiSpriteSrc", () => {
  it("시즌이 아니면 기본 그림", () => {
    expect(mochiSpriteSrc("idle", kst("2027-05-05"))).toBe("/mochi/idle.png");
  });

  it("시즌이어도 그 포즈 그림이 없으면 기본 그림", () => {
    const christmasDay = kst("2026-12-25");
    for (const state of ["idle", "happy", "cheer", "sleepy"] as const) {
      const src = mochiSpriteSrc(state, christmasDay);
      if (SEASON_SPRITES.christmas.includes(state)) {
        expect(src).toBe(`/mochi/seasons/christmas/${state}.png`);
      } else {
        expect(src).toBe(`/mochi/${state}.png`);
      }
    }
  });

  it("목록에 있는 시즌 그림은 파일이 실제로 있다 (깨진 그림 방지)", () => {
    for (const season of Object.keys(SEASON_SPRITES) as MochiSeason[]) {
      for (const state of SEASON_SPRITES[season]) {
        const file = join(process.cwd(), "public", "mochi", "seasons", season, `${state}.png`);
        expect(existsSync(file), file).toBe(true);
      }
    }
  });
});
