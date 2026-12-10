"use client";

import {
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
  type QueryKey,
} from "@tanstack/react-query";
import * as planApi from "../api/plan.api";
import { weekDates } from "../week";
import type { AddPlanRequest, AddPlansRequest, MovePlanRequest, PlannedMealResponse } from "../plan";
import { makeTempCanceller } from "@/lib/optimistic-temp";
import { useMealRecorded } from "@/features/record/hooks/useRecord";

/** 이번 주(월~일) 계획. queryKey에 from/to를 넣어 주가 바뀌면 자동 갱신. */
export function usePlanWeek() {
  const week = weekDates(new Date());
  const from = week[0];
  const to = week[6];
  return useQuery({
    queryKey: ["plan", from, to],
    queryFn: () => planApi.fetchPlan(from, to),
    retry: false,
  });
}

// ── 낙관적 업데이트 헬퍼 (담기·삭제·먹었어요·이동 공용) ──
// 서버 왕복을 기다리지 않고 캐시부터 바꿔 화면이 즉시 반응하게 한다(conventions.md).
type PlanSnapshot = [QueryKey, PlannedMealResponse[] | undefined][];

/** 진행 중 조회를 멈추고 현재 캐시를 스냅샷(실패 시 복구용). */
async function snapshotPlan(qc: QueryClient): Promise<PlanSnapshot> {
  await qc.cancelQueries({ queryKey: ["plan"] });
  return qc.getQueriesData<PlannedMealResponse[]>({ queryKey: ["plan"] });
}
/** 캐시의 모든 주간 계획 목록에 updater 적용. */
function patchPlan(qc: QueryClient, fn: (list: PlannedMealResponse[]) => PlannedMealResponse[]) {
  qc.setQueriesData<PlannedMealResponse[]>({ queryKey: ["plan"] }, (old) => (old ? fn(old) : old));
}
/** 실패 시 스냅샷으로 조용히 복구(죄책감 제로). */
function rollbackPlan(qc: QueryClient, prev: PlanSnapshot | undefined) {
  prev?.forEach(([key, data]) => qc.setQueryData(key, data));
}

// 냉장고와 같은 가드 — 진행 중 계획 작업이 여럿이면(연속 담기·이동 중 담기 등) 중간 refetch가
// 다른 낙관적 변경을 덮어써 무시되는 레이스가 생김 → 마지막 하나가 끝날 때만 무효화.
// 모든 계획 변경(add/remove/move/eat/autofill)이 이 키를 공유해 조율된다.
const planMutationKey = ["plan", "mutation"] as const;
function settlePlanIfLast(qc: QueryClient) {
  if (qc.isMutating({ mutationKey: planMutationKey }) > 1) return;
  qc.invalidateQueries({ queryKey: ["plan"] });
}
// 서버 id 오기 전 임시 계획을 지운 경우 추적(재생성 방지).
const planTemp = makeTempCanceller();

export function useAddPlan() {
  const qc = useQueryClient();
  return useMutation({
    mutationKey: planMutationKey,
    mutationFn: (input: AddPlanRequest) => planApi.addPlan(input),
    onMutate: async (input) => {
      const prev = await snapshotPlan(qc);
      // 서버 id가 오기 전 임시 항목으로 즉시 표시(재조회 시 실제 항목으로 교체됨).
      const tempId = `temp-${Date.now()}`;
      const optimistic: PlannedMealResponse = {
        id: tempId,
        date: input.date,
        slot: input.slot ?? null,
        mode: input.mode,
        refId: input.refId ?? null,
        title: input.title,
        emoji: input.emoji ?? null,
        eaten: false,
      };
      patchPlan(qc, (list) => [...list, optimistic]);
      return { prev, tempId };
    },
    // 임시 id를 서버 실제 항목으로 교체. 임시 상태에서 이미 지운 계획은 실제 항목도 서버에서 삭제.
    onSuccess: (created, _input, ctx) => {
      if (ctx?.tempId && planTemp.consume(ctx.tempId)) {
        planApi.removePlan(created.id).catch(() => {}); // 취소된 것 → 실제도 삭제
        patchPlan(qc, (list) => list.filter((m) => m.id !== ctx.tempId && m.id !== created.id));
        return;
      }
      patchPlan(qc, (list) => list.map((m) => (m.id === ctx?.tempId ? created : m)));
    },
    onError: (_e, _vars, ctx) => rollbackPlan(qc, ctx?.prev),
    onSettled: () => settlePlanIfLast(qc),
  });
}

/** 이번 주 자동 채우기 (PRD 4.3). 서버가 고른 레시피라 낙관적 예측은 생략(‘채우는 중…’). */
export function useAutoFillWeek() {
  const qc = useQueryClient();
  return useMutation({
    mutationKey: planMutationKey, // 다른 계획 작업과 같은 그룹 — 진행 중이면 그쪽 마지막 settle이 refetch
    mutationFn: (dates: string[]) => planApi.autoFillWeek(dates),
    onSettled: () => settlePlanIfLast(qc),
  });
}

export function useRemovePlan() {
  const qc = useQueryClient();
  return useMutation({
    mutationKey: planMutationKey,
    // 임시 계획은 서버에 없으니 삭제 호출 대신 '취소' 기록 → 담기 완료 시 실제 항목을 정리(재생성 방지).
    mutationFn: (id: string) => {
      if (planTemp.isTemp(id)) {
        planTemp.cancel(id);
        return Promise.resolve({ done: true } as const);
      }
      return planApi.removePlan(id);
    },
    onMutate: async (id) => {
      const prev = await snapshotPlan(qc);
      patchPlan(qc, (list) => list.filter((m) => m.id !== id));
      return { prev };
    },
    onError: (_e, _id, ctx) => rollbackPlan(qc, ctx?.prev),
    onSettled: () => settlePlanIfLast(qc),
  });
}

/** 계획 이동(드래그 재배치) — 다른 날짜/끼니로. 낙관적 업데이트로 즉시 반영. */
export function useMovePlan() {
  const qc = useQueryClient();
  return useMutation({
    mutationKey: planMutationKey,
    mutationFn: ({ id, ...input }: { id: string } & MovePlanRequest) => planApi.movePlan(id, input),
    onMutate: async ({ id, date, slot }) => {
      const prev = await snapshotPlan(qc);
      patchPlan(qc, (list) =>
        list.map((m) => (m.id === id ? { ...m, date, ...(slot ? { slot } : {}) } : m)),
      );
      return { prev };
    },
    onError: (_e, _vars, ctx) => rollbackPlan(qc, ctx?.prev),
    onSettled: () => settlePlanIfLast(qc),
  });
}

/** 계획한 끼니 '먹었어요' — 기록 루프(스트릭·도감·모찌)로 이어진다. */
export function useEatPlan() {
  const qc = useQueryClient();
  const onSuccess = useMealRecorded();
  return useMutation({
    mutationKey: planMutationKey,
    mutationFn: (id: string) => planApi.eatPlan(id),
    // 캘린더에서 바로 '먹음 ✓'으로 보이게(취소선). 도감·모찌 등 다른 도메인은 성공 후 동기화.
    onMutate: async (id) => {
      const prev = await snapshotPlan(qc);
      patchPlan(qc, (list) => list.map((m) => (m.id === id ? { ...m, eaten: true } : m)));
      return { prev };
    },
    onError: (_e, _id, ctx) => rollbackPlan(qc, ctx?.prev),
    onSuccess,
    onSettled: () => settlePlanIfLast(qc), // 계획(plan)은 가드로 — 다른 도메인은 위 onSuccess에서
  });
}

/** 같은 끼니로 묶인 오늘 계획들을 '먹었어요' 한 번에(홈 오늘 계획 한 줄, PRD 13.5-2). */
export function useEatPlans() {
  const qc = useQueryClient();
  const onSuccess = useMealRecorded();
  return useMutation({
    mutationKey: planMutationKey,
    mutationFn: (ids: string[]) => planApi.eatPlans(ids),
    onMutate: async (ids) => {
      const prev = await snapshotPlan(qc);
      const set = new Set(ids);
      patchPlan(qc, (list) => list.map((m) => (set.has(m.id) ? { ...m, eaten: true } : m)));
      return { prev };
    },
    onError: (_e, _ids, ctx) => rollbackPlan(qc, ctx?.prev),
    onSuccess,
    onSettled: () => settlePlanIfLast(qc),
  });
}

/** 다시 먹을 한 끼를 오늘 계획에 담기 — 서버가 한 번에 만들고 끝나면 다시 읽는다. */
export function useAddPlans() {
  const qc = useQueryClient();
  return useMutation({
    mutationKey: planMutationKey,
    mutationFn: (input: AddPlansRequest) => planApi.addPlans(input),
    onSettled: () => settlePlanIfLast(qc),
  });
}

// ── 주간 프리셋 ──
const presetKey = ["plan", "presets"] as const;

export function usePresets() {
  return useQuery({ queryKey: presetKey, queryFn: planApi.fetchPresets, retry: false });
}

/** 이번 주 계획을 프리셋으로 저장. */
export function useSavePreset() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { name: string; dates: string[] }) => planApi.savePreset(input),
    onSuccess: () => qc.invalidateQueries({ queryKey: presetKey }),
  });
}

/**
 * 프리셋을 이번 주에 적용 — 서버가 빈 자리만 채운다.
 * 낙관적 업데이트는 하지 않는다: 어떤 칸이 채워질지는 서버가 판단하므로 예측이 틀릴 수 있다.
 */
export function useApplyPreset() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { id: string; dates: string[] }) => planApi.applyPreset(v.id, v.dates),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["plan"] }),
  });
}

export function useRemovePreset() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => planApi.removePreset(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: presetKey }),
  });
}
