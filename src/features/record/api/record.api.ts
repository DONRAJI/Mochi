import { fetcher, FetchError } from "@/lib/fetcher";
import type { Nudge } from "../balance";
import type { MealCombo } from "../frequent";
import type {
  MarkMealRequest,
  MarkMealsRequest,
  MealBatchResponse,
  MealFeelingRequest,
  MealRecordResponse,
  ProfileRequest,
  ProfileResponse,
  StreakResponse,
  TodayMealResponse,
  WeightLogResponse,
  DailyBudgetResponse,
  MealHistoryResponse,
} from "../types";

export function fetchMealCombos(): Promise<MealCombo[]> {
  return fetcher<MealCombo[]>("/api/records/frequent");
}

/** 먹고 나서 한 탭 — 방금 남긴 한 끼에 든든·적당·허전(PRD 13.5-3). */
export function setMealFeeling(input: MealFeelingRequest): Promise<{ updated: number }> {
  return fetcher<{ updated: number }>("/api/records/meals/feeling", {
    method: "PATCH",
    body: JSON.stringify(input),
  });
}

/** 다시 먹을 한 끼를 지금 먹었어요 — 같은 requestKey로 재시도하면 서버가 한 번만 처리한다. */
export function markMealsEaten(input: MarkMealsRequest): Promise<MealBatchResponse> {
  return fetcher<MealBatchResponse>("/api/records/meals/batch", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function fetchTodayMeals(): Promise<TodayMealResponse[]> {
  return fetcher<TodayMealResponse[]>("/api/records/today");
}

/** 회고 타임라인 — 월(month) 안에서 page 단위 (마이 '기록 되돌아보기'). month 없으면 최근 달. */
export function fetchMealHistory(params: {
  month?: string;
  page: number;
  size: number;
}): Promise<MealHistoryResponse> {
  const q = new URLSearchParams();
  if (params.month) q.set("month", params.month);
  q.set("page", String(params.page));
  q.set("size", String(params.size));
  return fetcher<MealHistoryResponse>(`/api/records/history?${q.toString()}`);
}

export function deleteMeal(id: string): Promise<{ done: true }> {
  return fetcher<{ done: true }>(`/api/records/meals/${id}`, { method: "DELETE" });
}

export function fetchDailyBudget(): Promise<DailyBudgetResponse> {
  return fetcher<DailyBudgetResponse>("/api/records/budget");
}

export function fetchNudge(): Promise<Nudge> {
  return fetcher<Nudge>("/api/records/nudge");
}

export function fetchProfile(): Promise<ProfileResponse> {
  return fetcher<ProfileResponse>("/api/records/profile");
}

export function saveProfile(input: ProfileRequest): Promise<ProfileResponse> {
  return fetcher<ProfileResponse>("/api/records/profile", {
    method: "PUT",
    body: JSON.stringify(input),
  });
}

export function markMealEaten(input: MarkMealRequest): Promise<MealRecordResponse> {
  return fetcher<MealRecordResponse>("/api/records/meals", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

/**
 * 사진 한 장 기록(PRD 8-3) — multipart라 fetcher(JSON) 대신 직접 fetch. Content-Type은 브라우저가 설정.
 * opts.refId를 주면 특정 레시피에 사진을 붙인 기록(내 사진이 그 레시피 카드에 표시, B안).
 */
export async function recordPhoto(
  file: Blob,
  opts?: { mode?: string; slot?: string; refId?: string; rarity?: string },
): Promise<MealRecordResponse> {
  const form = new FormData();
  form.append("photo", file, "meal.jpg");
  form.append("mode", opts?.mode ?? "eatout");
  if (opts?.slot) form.append("slot", opts.slot);
  if (opts?.refId) form.append("refId", opts.refId);
  if (opts?.rarity) form.append("rarity", opts.rarity);
  const res = await fetch("/api/records/photo", { method: "POST", body: form });
  const body = await res.json().catch(() => null);
  if (!body?.success) {
    throw new FetchError(
      body?.error?.code ?? "INTERNAL",
      body?.error?.message ?? "사진을 올리지 못했어요.",
      res.status,
    );
  }
  return body.data as MealRecordResponse;
}

export function fetchStreak(): Promise<StreakResponse> {
  return fetcher<StreakResponse>("/api/records/streak");
}

/** 월별/연도별 정리 뷰까지 그리려면 넉넉한 기록이 필요 — 최근 1년치를 한 번에. */
export function fetchWeights(size = 365): Promise<WeightLogResponse[]> {
  return fetcher<WeightLogResponse[]>(`/api/records/weight?size=${size}`);
}

export function addWeight(weight: number): Promise<WeightLogResponse> {
  return fetcher<WeightLogResponse>("/api/records/weight", {
    method: "POST",
    body: JSON.stringify({ weight }),
  });
}
