/**
 * 다음 한 끼 묶음 기록(PRD 13.5-2)의 원자성·멱등성 — 실제 DB 없이, 트랜잭션을 흉내 내는 메모리 DB로.
 * 가짜 $transaction은 상태를 복사해 그 위에서 돌리고 성공했을 때만 반영한다(실패하면 통째로 버림).
 * 그래서 "트랜잭션 밖에서 쓴 것"이 있으면 실패해도 남아 테스트가 잡아낸다.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { kstDayKey } from "@/lib/kst";

interface State {
  mealRecords: Record<string, unknown>[];
  users: Record<string, Record<string, unknown>>;
  streaks: Record<string, Record<string, unknown>>;
  collectionEntries: Record<string, unknown>[];
  plannedMeals: Record<string, unknown>[];
  seq: number;
}

const h = vi.hoisted(() => ({
  state: null as unknown as State,
  /** 이 이름의 음식을 기록하려 하면 실패(두 번째 항목 실패 재현) */
  failTitle: null as string | null,
  /** 사전 확인(이미 처리된 키?)을 이만큼 못 본 척 — 동시 요청 재현 */
  missPrecheck: 0,
}));

function clone(s: State): State {
  return structuredClone(s);
}

function client(s: State) {
  const match = (row: Record<string, unknown>, where: Record<string, unknown>) =>
    Object.entries(where).every(([k, v]) => {
      if (k === "userId_requestKey") {
        const w = v as { userId: string; requestKey: string };
        return row.userId === w.userId && row.requestKey === w.requestKey;
      }
      if (v && typeof v === "object" && !(v instanceof Date)) {
        const o = v as Record<string, unknown>;
        if ("in" in o) return (o.in as unknown[]).includes(row[k]);
        if ("not" in o) return row[k] !== o.not;
        if ("equals" in o) return String(row[k] ?? "").toLowerCase() === String(o.equals).toLowerCase();
      }
      if (v instanceof Date) return row[k] instanceof Date && (row[k] as Date).getTime() === v.getTime();
      return row[k] === v;
    });
  return {
    recipe: { findUnique: async () => null },
    menu: { findUnique: async () => null },
    convenienceItem: { findUnique: async () => null },
    foodNutrition: { findUnique: async () => null },
    mealRecord: {
      create: async ({ data }: { data: Record<string, unknown> }) => {
        if (h.failTitle && data.title === h.failTitle) throw new Error("db down");
        if (
          data.requestKey &&
          s.mealRecords.some((r) => r.userId === data.userId && r.requestKey === data.requestKey)
        ) {
          throw Object.assign(new Error("unique"), { code: "P2002" });
        }
        const row = { id: `rec${String(++s.seq).padStart(3, "0")}`, requestKey: null, ...data };
        s.mealRecords.push(row);
        return row;
      },
      findFirst: async ({ where }: { where: Record<string, unknown> }) =>
        s.mealRecords.find((r) => match(r, where)) ?? null,
      findUnique: async ({ where }: { where: Record<string, unknown> }) => {
        if (h.missPrecheck > 0) {
          h.missPrecheck -= 1;
          return null;
        }
        return s.mealRecords.find((r) => match(r, where)) ?? null;
      },
      findMany: async ({ where }: { where: Record<string, unknown> }) =>
        s.mealRecords.filter((r) => match(r, where)),
      updateMany: async ({ where, data }: { where: Record<string, unknown>; data: Record<string, unknown> }) => {
        const rows = s.mealRecords.filter((r) => match(r, where));
        rows.forEach((r) => Object.assign(r, data));
        return { count: rows.length };
      },
    },
    streak: {
      findUnique: async ({ where }: { where: { userId: string } }) => s.streaks[where.userId] ?? null,
      create: async ({ data }: { data: Record<string, unknown> }) => {
        s.streaks[data.userId as string] = { ...data };
        return data;
      },
      update: async ({ where, data }: { where: { userId: string }; data: Record<string, unknown> }) => {
        Object.assign(s.streaks[where.userId], data);
        return s.streaks[where.userId];
      },
    },
    collectionEntry: { findUnique: async () => null, create: async () => ({}) },
    user: {
      findUnique: async ({ where }: { where: { id: string } }) => s.users[where.id] ?? null,
      update: async ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
        const u = s.users[where.id];
        for (const [k, v] of Object.entries(data)) {
          u[k] = v && typeof v === "object" && "increment" in v ? (u[k] as number) + (v as { increment: number }).increment : v;
        }
        return u;
      },
    },
    plannedMeal: {
      findMany: async ({ where }: { where: Record<string, unknown> }) =>
        s.plannedMeals.filter((p) => match(p, where)),
      updateMany: async ({ where, data }: { where: Record<string, unknown>; data: Record<string, unknown> }) => {
        const rows = s.plannedMeals.filter((p) => match(p, where));
        rows.forEach((p) => Object.assign(p, data));
        return { count: rows.length };
      },
    },
  };
}

vi.mock("@/server/db", () => ({
  db: new Proxy(
    {},
    {
      get(_t, prop) {
        if (prop === "$transaction") {
          return async (fn: (tx: unknown) => Promise<unknown>) => {
            const draft = clone(h.state);
            const result = await fn(client(draft));
            h.state = draft; // 성공했을 때만 커밋
            return result;
          };
        }
        return (client(h.state) as Record<string | symbol, unknown>)[prop];
      },
    },
  ),
}));
vi.mock("@/server/storage/photo-storage", () => ({ signMealPhoto: async () => null }));

const { markMealsEaten, setMealFeeling } = await import("./record.service");
const { eatPlans } = await import("./plan.service");

const USER = "user-1";

function reset() {
  h.failTitle = null;
  h.missPrecheck = 0;
  h.state = {
    mealRecords: [],
    users: { [USER]: { id: USER, mochiSeeds: 0, seedDay: null, seedsToday: 0, seedSlots: null } },
    streaks: {},
    collectionEntries: [],
    plannedMeals: [],
    seq: 0,
  };
}

const combo = (requestKey: string) => ({
  requestKey,
  slot: "lunch" as const,
  items: [
    { mode: "eatout" as const, title: "즉석밥" },
    { mode: "eatout" as const, title: "달걀" },
    { mode: "eatout" as const, title: "김" },
  ],
});

const todayPlan = (id: string, title: string, eaten = false) => ({
  id,
  userId: USER,
  date: new Date(`${kstDayKey()}T00:00:00.000Z`),
  slot: "lunch",
  mode: "eatout",
  refId: null,
  title,
  emoji: null,
  eaten,
});

describe("다시 먹을 한 끼 — 묶음 기록", () => {
  beforeEach(reset);

  it("세 항목이 한 끼로 남고, 기본 씨앗은 그 끼니에 한 번만", async () => {
    const res = await markMealsEaten(USER, combo("key-aaaa-0001"));
    expect(h.state.mealRecords.map((r) => r.title)).toEqual(["즉석밥", "달걀", "김"]);
    expect(new Set(h.state.mealRecords.map((r) => (r.eatenAt as Date).getTime())).size).toBe(1);
    expect(res.recordIds).toHaveLength(3);
    // 기본 1 + 첫 발견 보너스(첫 기록만) + 스트릭 — 항목마다 기본 씨앗이 붙지 않는다
    expect(h.state.users[USER].seedSlots).toBe("lunch");
    expect(res.seedsEarned).toBe(h.state.users[USER].mochiSeeds);
  });

  it("두 번째 항목에서 실패하면 첫 항목 기록·씨앗·스트릭이 하나도 남지 않는다", async () => {
    h.failTitle = "달걀";
    await expect(markMealsEaten(USER, combo("key-aaaa-0002"))).rejects.toThrow("db down");
    expect(h.state.mealRecords).toHaveLength(0);
    expect(h.state.users[USER].mochiSeeds).toBe(0);
    expect(h.state.users[USER].seedSlots).toBeNull();
    expect(h.state.streaks[USER]).toBeUndefined();
  });

  it("같은 요청을 다시 보내도 기록·씨앗이 늘지 않는다", async () => {
    const first = await markMealsEaten(USER, combo("key-aaaa-0003"));
    const seeds = h.state.users[USER].mochiSeeds;
    const again = await markMealsEaten(USER, combo("key-aaaa-0003"));
    expect(h.state.mealRecords).toHaveLength(3);
    expect(h.state.users[USER].mochiSeeds).toBe(seeds);
    expect(again.replayed).toBe(true);
    expect(again.seedsEarned).toBe(0);
    expect(again.recordIds).toEqual(first.recordIds);
  });

  it("동시에 들어온 같은 요청(유니크 충돌)도 한 번만 남긴다", async () => {
    await markMealsEaten(USER, combo("key-aaaa-0004"));
    // 사전 확인을 지나친 두 번째 요청을 흉내 — 저장 단계에서 P2002를 받고 재생 응답으로 돌아간다
    h.missPrecheck = 1;
    const again = await markMealsEaten(USER, combo("key-aaaa-0004"));
    expect(again.replayed).toBe(true);
    expect(h.state.mealRecords).toHaveLength(3);
  });

  it("다른 요청 키라면 같은 음식·같은 끼니라도 또 기록한다(실제로 또 먹을 수 있다)", async () => {
    await markMealsEaten(USER, combo("key-aaaa-0005"));
    const seeds = h.state.users[USER].mochiSeeds;
    const second = await markMealsEaten(USER, combo("key-aaaa-0006"));
    expect(h.state.mealRecords).toHaveLength(6);
    // 같은 끼니 두 번째 기록이라 기본 씨앗은 없다(기존 끼니 단위 규칙)
    expect(second.replayed).toBe(false);
    expect((h.state.users[USER].mochiSeeds as number) - (seeds as number)).toBe(second.seedsEarned);
  });
});

describe("오늘 계획 한 줄 '먹었어요'", () => {
  beforeEach(reset);

  it("남은 항목만 기록하고 전부 먹음으로 표시한다", async () => {
    h.state.plannedMeals = [todayPlan("p1", "즉석밥", true), todayPlan("p2", "달걀"), todayPlan("p3", "김")];
    const res = await eatPlans(USER, ["p1", "p2", "p3"]);
    expect(h.state.mealRecords.map((r) => r.title)).toEqual(["달걀", "김"]);
    expect(res.recordIds).toHaveLength(2);
    expect(h.state.plannedMeals.every((p) => p.eaten)).toBe(true);
  });

  it("두 번째 항목에서 실패하면 먹음 표시·기록·씨앗이 모두 되돌아간다", async () => {
    h.state.plannedMeals = [todayPlan("p1", "즉석밥"), todayPlan("p2", "달걀")];
    h.failTitle = "달걀";
    await expect(eatPlans(USER, ["p1", "p2"])).rejects.toThrow("db down");
    expect(h.state.mealRecords).toHaveLength(0);
    expect(h.state.plannedMeals.every((p) => !p.eaten)).toBe(true);
    expect(h.state.users[USER].mochiSeeds).toBe(0);
  });

  it("이미 다 먹은 줄을 다시 누르면 아무것도 늘지 않는다", async () => {
    h.state.plannedMeals = [todayPlan("p1", "즉석밥"), todayPlan("p2", "달걀")];
    await eatPlans(USER, ["p1", "p2"]);
    const seeds = h.state.users[USER].mochiSeeds;
    await expect(eatPlans(USER, ["p1", "p2"])).rejects.toMatchObject({ status: 409 });
    expect(h.state.mealRecords).toHaveLength(2);
    expect(h.state.users[USER].mochiSeeds).toBe(seeds);
  });

  it("다른 사람 계획은 건드리지 못한다", async () => {
    h.state.plannedMeals = [{ ...todayPlan("p1", "즉석밥"), userId: "someone" }];
    await expect(eatPlans(USER, ["p1"])).rejects.toMatchObject({ status: 403 });
  });
});

describe("먹고 나서 한 탭 (PRD 13.5-3)", () => {
  beforeEach(reset);

  it("묶음으로 남긴 한 끼 전체에 반응이 붙고, 씨앗·스트릭은 그대로", async () => {
    const res = await markMealsEaten(USER, combo("key-feel-0001"));
    const seeds = h.state.users[USER].mochiSeeds;
    const streak = structuredClone(h.state.streaks[USER]);
    await setMealFeeling(USER, { recordIds: res.recordIds, feeling: "full" });
    expect(h.state.mealRecords.map((r) => r.feeling)).toEqual(["full", "full", "full"]);
    expect(h.state.users[USER].mochiSeeds).toBe(seeds);
    expect(h.state.streaks[USER]).toEqual(streak);
  });

  it("다시 누르면 바뀌고, null이면 지운다", async () => {
    const res = await markMealsEaten(USER, combo("key-feel-0002"));
    await setMealFeeling(USER, { recordIds: res.recordIds, feeling: "full" });
    await setMealFeeling(USER, { recordIds: res.recordIds, feeling: "light" });
    expect(h.state.mealRecords.every((r) => r.feeling === "light")).toBe(true);
    await setMealFeeling(USER, { recordIds: res.recordIds, feeling: null });
    expect(h.state.mealRecords.every((r) => r.feeling === null)).toBe(true);
  });

  it("남의 기록에는 붙지 않는다", async () => {
    const res = await markMealsEaten(USER, combo("key-feel-0003"));
    await expect(setMealFeeling("someone", { recordIds: res.recordIds, feeling: "full" })).rejects.toMatchObject({
      status: 404,
    });
    expect(h.state.mealRecords.every((r) => r.feeling === undefined)).toBe(true);
  });
});
