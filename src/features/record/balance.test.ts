import { describe, it, expect } from "vitest";
import { balanceNudge, dailyBalanceMessage, mealKcals, mealsPerDay, type MealEntry } from "./balance";

describe("밸런싱 넛지 (PRD 11.5 — 경고 아닌 제안)", () => {
  it("데이터가 적으면 판단하지 않고 응원한다", () => {
    expect(balanceNudge([], null).kind).toBe("cheer");
    expect(balanceNudge([500], null).kind).toBe("cheer");
  });

  it("며칠 든든했으면 가벼운 쪽을 제안한다", () => {
    const n = balanceNudge([800, 750, 900], null);
    expect(n.kind).toBe("light");
    expect(n.message).toContain("가벼운");
  });

  it("가벼운 흐름이면 그대로 응원한다", () => {
    expect(balanceNudge([300, 350, 400], null).kind).toBe("steady");
  });

  it("TDEE가 낮으면 같은 섭취도 '든든'으로 본다(개인화)", () => {
    // 한 끼 평균 500. TDEE 1200 → 예산 400*1.15=460 < 500 → light
    expect(balanceNudge([500, 520, 480], 1200).kind).toBe("light");
    // TDEE 2400 → 예산 800*1.15=920 > 500 → steady
    expect(balanceNudge([500, 520, 480], 2400).kind).toBe("steady");
  });

  it("어떤 메시지도 경고·거친 단어를 쓰지 않는다(불변 #1)", () => {
    const banned = ["실패", "오류", "경고", "초과", "그만", "안 돼"];
    const all = [
      balanceNudge([], null),
      balanceNudge([900, 900, 900], null),
      balanceNudge([300, 300], null),
    ];
    for (const n of all) for (const w of banned) expect(n.message.includes(w)).toBe(false);
  });
});

describe("detail 예산 잔여 메시지 (#4 심화)", () => {
  it("여유가 있으면 남은 kcal을 알려준다", () => {
    expect(dailyBalanceMessage(1500, 1800)).toContain("300kcal 여유");
  });

  it("근소하면 딱 좋다", () => {
    expect(dailyBalanceMessage(1750, 1800)).toBe("오늘 딱 좋아요 😊");
  });

  it("넘겨도 경고가 아니라 내일 제안(죄책감 제로)", () => {
    const m = dailyBalanceMessage(2200, 1800);
    expect(m).toContain("400kcal");
    expect(m).toContain("내일은 가볍게");
    for (const w of ["초과", "경고", "실패", "안 돼"]) expect(m.includes(w)).toBe(false);
  });
});

describe("끼니 수 자동 반영 (PRD 13.5-1)", () => {
  const DAY = 24 * 60 * 60 * 1000;
  const base = Date.UTC(2026, 11, 1, 3); // 2026-12-01 12:00 KST
  const at = (day: number, kstHour: number) => base + day * DAY + (kstHour - 12) * 60 * 60 * 1000;
  const meal = (day: number, slot: MealEntry["slot"], kcal: number | null = 500, hour = 12): MealEntry => ({
    eatenAtMs: at(day, hour),
    slot,
    kcal,
  });

  it("기록한 날이 적으면 세 끼로 본다", () => {
    const entries = [0, 1, 2].flatMap((d) => [meal(d, "lunch"), meal(d, "dinner")]);
    expect(mealsPerDay(entries)).toBe(3);
  });

  it("하루 두 끼를 꾸준히 기록하면 두 끼로 본다", () => {
    const entries = [0, 1, 2, 3, 4, 5].flatMap((d) => [meal(d, "lunch"), meal(d, "dinner")]);
    expect(mealsPerDay(entries)).toBe(2);
  });

  it("세 끼를 기록하면 세 끼, 간식은 끼니로 세지 않는다", () => {
    const three = [0, 1, 2, 3, 4].flatMap((d) => [meal(d, "breakfast"), meal(d, "lunch"), meal(d, "dinner")]);
    expect(mealsPerDay(three)).toBe(3);
    const twoPlusSnack = [0, 1, 2, 3, 4].flatMap((d) => [meal(d, "lunch"), meal(d, "dinner"), meal(d, "snack")]);
    expect(mealsPerDay(twoPlusSnack)).toBe(2);
  });

  it("같은 끼니에 여러 개 기록해도 한 끼로 센다", () => {
    const entries = [0, 1, 2, 3, 4].flatMap((d) => [meal(d, "lunch"), meal(d, "lunch"), meal(d, "dinner"), meal(d, "dinner")]);
    expect(mealsPerDay(entries)).toBe(2);
  });

  it("슬롯이 없는 옛 기록은 한국 시각으로 끼니를 추정한다", () => {
    const entries = [0, 1, 2, 3, 4].flatMap((d) => [meal(d, null, 500, 12), meal(d, null, 500, 19)]);
    expect(mealsPerDay(entries)).toBe(2);
  });

  it("같은 끼니의 kcal은 합치고 최근 끼니부터 돌려준다", () => {
    const entries = [meal(0, "lunch", 300), meal(0, "lunch", 200), meal(1, "dinner", 700, 19), meal(1, "snack", null, 23)];
    expect(mealKcals(entries)).toEqual([700, 500]);
  });

  it("두 끼 먹는 사람의 한 끼는 더 넉넉하게 본다", () => {
    // TDEE 1800 · 한 끼 평균 750 → 세 끼 기준 690 초과(light), 두 끼 기준 1035 이하(steady)
    expect(balanceNudge([750, 760, 740], 1800, 3).kind).toBe("light");
    expect(balanceNudge([750, 760, 740], 1800, 2).kind).toBe("steady");
    // 프로필이 없을 때도 같은 방향 — 세 끼 600, 두 끼 900
    expect(balanceNudge([750, 760, 740], null, 3).kind).toBe("light");
    expect(balanceNudge([750, 760, 740], null, 2).kind).toBe("steady");
  });
});
