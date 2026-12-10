import "server-only";
import { db } from "@/server/db";
import { BATCH_TX_OPTIONS, recordMealsTx } from "./record.service";
import { getRecommendations } from "./recommend.service";
import { AppError } from "@/lib/api-response";
import { kstDayKey } from "@/lib/kst";
import { upcomingDates } from "@/features/recommend/plan";
import { AUTO_FILL_POOL, pickAutoFillRecipes } from "@/features/recommend/autoFill";
import { messages } from "@/lib/messages";
import type {
  AddPlanRequest,
  AddPlansRequest,
  MovePlanRequest,
  PlannedMealResponse,
} from "@/features/recommend/plan";
import {
  weekdayOf,
  slotKey,
  planPresetApply,
  type SavePresetRequest,
  type ApplyPresetRequest,
  type ApplyPresetResult,
  type PresetResponse,
} from "@/features/recommend/preset";
import type { MealMode } from "@/features/recommend/types";
import type { MealBatchResponse, MealRecordResponse, MealSlot } from "@/features/record/types";

/**
 * 주간 식단 계획 (PRD 4.3·5.3). record(과거)와 대칭인 미래 끼니.
 * 소유자 검증은 서비스 레이어에서(security.md §4). 계획을 '먹었어요'하면 기존 기록 루프로 이어진다.
 */
function toPlan(row: {
  id: string;
  date: Date;
  slot: string | null;
  mode: string;
  refId: string | null;
  title: string;
  emoji: string | null;
  eaten: boolean;
}): PlannedMealResponse {
  return {
    id: row.id,
    date: row.date.toISOString().slice(0, 10),
    slot: row.slot as MealSlot | null,
    mode: row.mode as MealMode,
    refId: row.refId,
    title: row.title,
    emoji: row.emoji,
    eaten: row.eaten,
  };
}

export async function listPlan(
  userId: string,
  from: string,
  to: string,
): Promise<PlannedMealResponse[]> {
  const rows = await db.plannedMeal.findMany({
    where: { userId, date: { gte: new Date(from), lte: new Date(to) } },
    orderBy: [{ date: "asc" }, { createdAt: "asc" }],
  });
  return rows.map(toPlan);
}

/**
 * 이번 주 빈 날을 cook 추천으로 자동 채운다 (PRD 4.3 위클리 루프).
 * 이미 계획된 날·**지난 날**(한국 날짜 기준)은 건너뛰고, 추천 상위 후보 안에서 순위 가중치로 섞어 배정한다
 * (autoFill.ts — 누를 때마다 다르게, 임박 재료 요리는 가까운 날부터, 이번 주에 담긴 요리는 제외).
 * 응답은 넘겨받은 한 주 전체를 돌려준다(화면이 주 단위로 그린다).
 */
export async function autoFillWeek(
  userId: string,
  dates: string[],
): Promise<PlannedMealResponse[]> {
  const existing = await db.plannedMeal.findMany({
    where: { userId, date: { in: dates.map((d) => new Date(d)) } },
    select: { date: true, refId: true },
  });
  const planned = new Set(existing.map((e) => e.date.toISOString().slice(0, 10)));
  // 클라도 오늘 이후만 보내지만, 서버가 한 번 더 거른다(한국 날짜 — 서버는 UTC).
  const empty = upcomingDates(dates, kstDayKey()).filter((d) => !planned.has(d));

  if (empty.length > 0) {
    const recs = await getRecommendations("cook", userId, 0, AUTO_FILL_POOL);
    const alreadyThisWeek = new Set(
      existing.map((e) => e.refId).filter((id): id is string => !!id),
    );
    const picks = pickAutoFillRecipes(recs, empty.length, alreadyThisWeek);
    if (picks.length > 0) {
      await Promise.all(
        empty.map((date, i) => {
          const r = picks[i];
          // 자동 채우기는 '오늘 저녁 뭐 먹지'가 기본 — 하루 대표 한 끼(저녁)로 배정(끼니 구조 유지).
          return db.plannedMeal.create({
            data: {
              userId,
              date: new Date(date),
              slot: "dinner",
              mode: "cook",
              refId: r.id,
              title: r.name,
              emoji: r.emoji,
            },
          });
        }),
      );
    }
  }
  return listPlan(userId, dates[0], dates[dates.length - 1]);
}

export async function addPlan(userId: string, input: AddPlanRequest): Promise<PlannedMealResponse> {
  const row = await db.plannedMeal.create({
    data: {
      userId,
      date: new Date(input.date),
      slot: input.slot,
      mode: input.mode,
      refId: input.refId,
      title: input.title,
      emoji: input.emoji,
    },
  });
  return toPlan(row);
}

/** 계획 이동(드래그 재배치) — 소유자 검증 후 날짜(그리고 선택적 끼니) 변경. */
export async function movePlan(
  userId: string,
  id: string,
  input: MovePlanRequest,
): Promise<PlannedMealResponse> {
  const plan = await db.plannedMeal.findUnique({ where: { id } });
  if (!plan || plan.userId !== userId) {
    throw new AppError("FORBIDDEN", messages.error.FORBIDDEN, 403);
  }
  const row = await db.plannedMeal.update({
    where: { id },
    data: { date: new Date(input.date), ...(input.slot ? { slot: input.slot } : {}) },
  });
  return toPlan(row);
}

export async function removePlan(userId: string, id: string): Promise<void> {
  const plan = await db.plannedMeal.findUnique({ where: { id } });
  if (!plan || plan.userId !== userId) {
    throw new AppError("FORBIDDEN", messages.error.FORBIDDEN, 403);
  }
  await db.plannedMeal.delete({ where: { id } });
}

/** 계획한 끼니를 '먹었어요' → 기존 기록 루프(스트릭·도감·모찌) + 계획을 완료 처리. */
export async function eatPlan(userId: string, id: string): Promise<MealRecordResponse> {
  return eatPlans(userId, [id]);
}

/**
 * 같은 끼니로 묶인 계획들을 '먹었어요' 한 번으로(PRD 13.5-2) — 홈의 오늘 계획 한 줄.
 *
 * '먹음' 표시·식사 기록·씨앗이 **한 트랜잭션**이다: 두 번째 음식에서 실패하면 첫 음식 기록도, 먹음 표시도,
 * 씨앗도 함께 되돌아간다. 예전엔 먹음 표시와 기록이 따로라 실패 시 표시를 손으로 되돌렸다.
 * 이미 먹은 항목은 건너뛰고 남은 것만 기록한다. 각 항목의 '먹음' 표시는 조건부(eaten=false)라,
 * 같은 요청이 동시에 두 번 와도 뒤의 것은 앞의 커밋을 기다렸다가 아무것도 못 가져간다.
 */
export async function eatPlans(userId: string, ids: string[]): Promise<MealBatchResponse> {
  const unique = [...new Set(ids)];
  const plans = await db.plannedMeal.findMany({ where: { id: { in: unique } } });
  if (plans.length !== unique.length || plans.some((p) => p.userId !== userId)) {
    throw new AppError("FORBIDDEN", messages.error.FORBIDDEN, 403);
  }
  // 기록은 늘 누른 시각(오늘)으로 남는다 — 목요일 계획을 수요일에 '먹었어요'하면 기록은 수요일인데
  // 달력은 목요일에 '먹음 ✓'이 붙어 어긋났다. 오늘(한국 날짜) 계획만 받는다(화면도 오늘 칸에만 버튼).
  const today = kstDayKey();
  if (plans.some((p) => p.date.toISOString().slice(0, 10) !== today)) {
    throw new AppError("VALIDATION", "오늘 식단만 '먹었어요'로 남길 수 있어요 🙂", 400);
  }
  const order = new Map(unique.map((id, i) => [id, i]));
  plans.sort((a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0));

  const now = new Date();
  return db.$transaction(async (tx) => {
    const claimed: typeof plans = [];
    for (const plan of plans) {
      const res = await tx.plannedMeal.updateMany({
        where: { id: plan.id, userId, eaten: false },
        data: { eaten: true },
      });
      if (res.count === 1) claimed.push(plan);
    }
    if (claimed.length === 0) {
      throw new AppError("VALIDATION", "이미 먹었어요로 남겨둔 끼니예요 🙂", 409);
    }
    return recordMealsTx(
      tx,
      userId,
      claimed.map((plan) => ({
        mode: plan.mode,
        slot: plan.slot ?? undefined,
        refId: plan.refId ?? undefined,
        // 카탈로그 밖에서 담은 계획은 refId가 없다 — 이름을 넘기지 않으면 이름 없는 기록이 됐다.
        title: plan.refId ? undefined : plan.title,
        rarity: "common" as const,
      })),
      now,
    );
  }, BATCH_TX_OPTIONS);
}

/**
 * '다시 먹을 한 끼'를 오늘 계획에 담기 — 여러 항목을 같은 날·같은 끼니로 한 번에(전부 담기거나 하나도 안 담김).
 * 같은 끼니에 이미 있던 계획과는 화면에서 한 줄로 묶인다(담기 전에 화면이 미리 알려준다).
 */
export async function addPlans(userId: string, input: AddPlansRequest): Promise<PlannedMealResponse[]> {
  const rows = await db.plannedMeal.createManyAndReturn({
    data: input.items.map((item) => ({
      userId,
      date: new Date(input.date),
      slot: input.slot,
      mode: item.mode,
      refId: item.refId,
      title: item.title,
    })),
  });
  return rows.map(toPlan);
}

// ── 주간 프리셋 (매주 비슷하게 먹는 사람이 한 주치를 저장해 반복 적용) ──────────────

/** 내 프리셋 목록 — 적용 시트에서 고르게. 항목까지 함께 준다(개수 표시·미리보기용). */
export async function listPresets(userId: string): Promise<PresetResponse[]> {
  const rows = await db.mealPreset.findMany({
    where: { userId },
    orderBy: { createdAt: "desc" },
    include: { items: { orderBy: [{ weekday: "asc" }, { slot: "asc" }] } },
  });
  return rows.map((p) => ({
    id: p.id,
    name: p.name,
    itemCount: p.items.length,
    items: p.items.map((i) => ({
      weekday: i.weekday,
      slot: i.slot as MealSlot | null,
      mode: i.mode as MealMode,
      refId: i.refId,
      title: i.title,
      emoji: i.emoji,
    })),
  }));
}

/**
 * 이번 주 계획을 프리셋으로 저장 — 빈 화면에서 만들게 하지 않고, 이미 짜둔 주를 재사용한다.
 * 날짜가 아니라 **요일**로 저장해야 다음 주에도 쓸 수 있다(preset.ts).
 */
export async function savePreset(
  userId: string,
  input: SavePresetRequest,
): Promise<PresetResponse> {
  const rows = await db.plannedMeal.findMany({
    where: { userId, date: { in: input.dates.map((d) => new Date(d)) } },
    orderBy: { date: "asc" },
  });
  if (rows.length === 0) {
    throw new AppError("VALIDATION", "저장할 식단이 아직 없어요. 먼저 한 끼 담아볼까요?", 400);
  }

  const created = await db.mealPreset.create({
    data: {
      userId,
      name: input.name,
      items: {
        create: rows.map((r) => ({
          weekday: weekdayOf(r.date.toISOString().slice(0, 10)),
          slot: r.slot,
          mode: r.mode,
          refId: r.refId,
          title: r.title,
          emoji: r.emoji,
        })),
      },
    },
    include: { items: true },
  });

  return {
    id: created.id,
    name: created.name,
    itemCount: created.items.length,
    items: created.items.map((i) => ({
      weekday: i.weekday,
      slot: i.slot as MealSlot | null,
      mode: i.mode as MealMode,
      refId: i.refId,
      title: i.title,
      emoji: i.emoji,
    })),
  };
}

/**
 * 프리셋을 그 주에 적용 — **빈 자리만 채운다.** 이미 담아둔 끼니나 먹은 기록은 건드리지 않는다
 * (덮어쓰면 공들여 짠 계획이 조용히 사라진다). 무엇을 건너뛰었는지 개수로 알려준다.
 */
export async function applyPreset(
  userId: string,
  presetId: string,
  input: ApplyPresetRequest,
): Promise<ApplyPresetResult> {
  const preset = await db.mealPreset.findFirst({
    where: { id: presetId, userId }, // 소유자 검증 (security.md §4)
    include: { items: true },
  });
  if (!preset) throw new AppError("NOT_FOUND", messages.error.NOT_FOUND, 404);

  const dates = input.dates.map((d) => new Date(d));
  const existing = await db.plannedMeal.findMany({
    where: { userId, date: { in: dates } },
    select: { date: true, slot: true },
  });
  const occupied = new Set(
    existing.map((e) =>
      slotKey(weekdayOf(e.date.toISOString().slice(0, 10)), e.slot as MealSlot | null),
    ),
  );

  const { toCreate, skipped } = planPresetApply(
    input.dates,
    preset.items.map((i) => ({
      weekday: i.weekday,
      slot: i.slot as MealSlot | null,
      mode: i.mode as MealMode,
      refId: i.refId,
      title: i.title,
      emoji: i.emoji,
    })),
    occupied,
  );

  if (toCreate.length > 0) {
    await db.plannedMeal.createMany({
      data: toCreate.map((c) => ({
        userId,
        date: new Date(c.date),
        slot: c.slot,
        mode: c.mode,
        refId: c.refId,
        title: c.title,
        emoji: c.emoji,
      })),
    });
  }
  return { added: toCreate.length, skipped };
}

/** 프리셋 삭제 — 소유자 검증. 항목은 cascade로 함께 지워진다. */
export async function removePreset(userId: string, presetId: string): Promise<void> {
  const { count } = await db.mealPreset.deleteMany({ where: { id: presetId, userId } });
  if (count === 0) throw new AppError("NOT_FOUND", messages.error.NOT_FOUND, 404);
}
