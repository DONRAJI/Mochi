import { z } from "zod";
import type { MealSlot } from "@/features/record/types";
import type { MealMode } from "./types";

const dateStr = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "날짜를 한 번만 더 봐줄래요?");

/** 주간 식단에 한 끼 담기 (PRD 5.3 — 추천/상세에서 "이 날에 담기"). */
export const addPlanSchema = z.object({
  date: dateStr,
  slot: z.enum(["breakfast", "lunch", "dinner", "snack"]).optional(),
  mode: z.enum(["cook", "eatout", "convenience"]),
  refId: z.string().max(60).optional(),
  title: z.string().min(1).max(60),
  emoji: z.string().max(8).optional(),
});

export type AddPlanRequest = z.infer<typeof addPlanSchema>;

/**
 * 여러 항목을 같은 날·같은 끼니에 한 번에 담기 — '다시 먹을 한 끼'(PRD 13.5-2).
 * 끼니는 꼭 받는다: 같은 날·같은 끼니의 계획이 화면에서 한 끼로 묶이기 때문이다.
 */
export const addPlansSchema = z.object({
  date: dateStr,
  slot: z.enum(["breakfast", "lunch", "dinner", "snack"]),
  items: z
    .array(
      z.object({
        mode: z.enum(["cook", "eatout", "convenience"]),
        refId: z.string().max(60).optional(),
        title: z.string().min(1).max(60),
      }),
    )
    .min(1)
    .max(6),
});

export type AddPlansRequest = z.infer<typeof addPlansSchema>;

/** 같은 끼니로 묶인 계획들을 '먹었어요' 한 번에. */
export const eatPlansSchema = z.object({ ids: z.array(z.string().min(1).max(40)).min(1).max(12) });

/** 계획 이동(드래그 재배치) — 다른 날짜(그리고 선택적으로 다른 끼니)로 옮긴다. */
export const movePlanSchema = z.object({
  date: dateStr,
  slot: z.enum(["breakfast", "lunch", "dinner", "snack"]).optional(),
});

export type MovePlanRequest = z.infer<typeof movePlanSchema>;

/** 주간 범위 조회 (from~to, YYYY-MM-DD 포함). */
export const planRangeSchema = z.object({ from: dateStr, to: dateStr });

/**
 * 오늘 이후 날짜만 (YYYY-MM-DD 문자열 비교). 자동 채우기는 먹을 수 있는 날만 채운다 —
 * 예전엔 한 주 전체를 채워, 수요일에 누르면 이미 지난 월·화 저녁에도 요리가 들어갔다.
 */
export function upcomingDates(dates: string[], today: string): string[] {
  return dates.filter((d) => d >= today);
}

/** 이번 주 빈 날 자동 채우기 (PRD 4.3) — 클라가 이번 주 날짜들을 넘긴다. */
export const autoFillSchema = z.object({ dates: z.array(dateStr).min(1).max(7) });
export type AutoFillRequest = z.infer<typeof autoFillSchema>;

export interface PlannedMealResponse {
  id: string;
  date: string; // YYYY-MM-DD
  slot: MealSlot | null;
  mode: MealMode;
  refId: string | null;
  title: string;
  emoji: string | null;
  eaten: boolean;
}

/** 오늘 계획 한 줄 — 같은 끼니의 계획들(끼니가 없는 예전 계획은 혼자 한 줄). */
export interface PlanMealGroup {
  key: string;
  slot: PlannedMealResponse["slot"];
  plans: PlannedMealResponse[];
}

/**
 * 같은 날의 계획을 끼니별 한 줄로 묶는다(PRD 13.5-2 — 같은 날·같은 끼니 = 한 끼).
 * 끼니가 지정되지 않은 예전 계획은 어느 끼니에 속하는지 모르니 따로 둔다. 입력 순서(아침→저녁 정렬)를 지킨다.
 */
export function groupPlansBySlot(plans: PlannedMealResponse[]): PlanMealGroup[] {
  const groups: PlanMealGroup[] = [];
  const bySlot = new Map<string, PlanMealGroup>();
  for (const plan of plans) {
    if (!plan.slot) {
      groups.push({ key: plan.id, slot: null, plans: [plan] });
      continue;
    }
    const found = bySlot.get(plan.slot);
    if (found) found.plans.push(plan);
    else {
      const group = { key: `slot:${plan.slot}`, slot: plan.slot, plans: [plan] };
      bySlot.set(plan.slot, group);
      groups.push(group);
    }
  }
  return groups;
}
