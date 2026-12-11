"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  markMealEaten,
  fetchStreak,
  fetchWeights,
  fetchTodayMeals,
  fetchProfile,
  saveProfile,
  fetchNudge,
  fetchDailyBudget,
  deleteMeal,
  addWeight,
  recordPhoto,
  fetchMealHistory,
  fetchMealCombos,
  markMealsEaten,
  setMealFeeling,
} from "../api/record.api";
import { useMochiStore } from "@/store/mochi";
import { useMe } from "@/features/auth/hooks/useAuth";
import { estimateSlot } from "../slot";
import type {
  MarkMealRequest,
  MarkMealsRequest,
  MealFeelingRequest,
  MealSeedProgress,
  MealSlot,
  ProfileRequest,
} from "../types";

/** queryKey ["record","streak"] — 먹었어요 시 함께 갱신. */
export function useStreak() {
  return useQuery({ queryKey: ["record", "streak"], queryFn: fetchStreak, retry: false });
}

/** 다시 먹을 한 끼(홈 '다음 한 끼') — 기록할 때마다 ["record"] 무효화로 따라온다. */
export function useMealCombos() {
  return useQuery({ queryKey: ["record", "frequent"], queryFn: fetchMealCombos, retry: false });
}

/**
 * 다시 먹을 한 끼를 지금 먹었어요 — 여러 항목을 한 끼로 한 번에(전부 남거나 하나도 안 남음).
 * requestKey는 부르는 쪽이 한 번의 저장 동작마다 만들고, 실패 후 다시 누를 땐 같은 키를 재사용한다.
 */
export function useMarkMealsEaten() {
  const onSuccess = useMealRecorded();
  return useMutation({
    mutationFn: (input: MarkMealsRequest) => markMealsEaten(input),
    onSuccess,
  });
}

/** 먹고 나서 한 탭 — 반응은 '다시 먹을 한 끼' 순서에만 쓰여 그 목록만 다시 읽는다(씨앗과 무관). */
export function useSetMealFeeling() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: MealFeelingRequest) => setMealFeeling(input),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["record", "frequent"] }),
  });
}

/** 오늘 먹은 끼니 — 먹었어요 시 ["record"] 무효화로 함께 갱신. */
export function useTodayMeals() {
  return useQuery({ queryKey: ["record", "today"], queryFn: fetchTodayMeals, retry: false });
}

/**
 * 식사·체중 회고 — 월(month) 안에서 page 단위. month null이면 서버가 최근 달을 고른다.
 * 먹었어요·체중 기록 시 ["record"] 무효화로 갱신. 월/페이지 전환 시 이전 데이터 유지(깜빡임↓).
 */
export function useMealHistory(month: string | null, page: number, size = 10) {
  return useQuery({
    queryKey: ["record", "history", month, page, size],
    queryFn: () => fetchMealHistory({ month: month ?? undefined, page, size }),
    placeholderData: (prev) => prev,
    retry: false,
  });
}

/** 오늘의 kcal 예산(TDEE, detail 모드) — 프로필·모드·먹었어요 변경 시 ["record"] 무효화로 갱신. */
export function useDailyBudget() {
  return useQuery({ queryKey: ["record", "budget"], queryFn: fetchDailyBudget, retry: false });
}

/** 오늘 기록 삭제(#2) — 삭제 후 오늘 기록·예산 갱신. */
export function useDeleteMeal() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deleteMeal(id),
    // 모찌 표정(오늘 먹음)·성장(누적 기록 수)도 기록 수에서 나온다.
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["record"] });
      qc.invalidateQueries({ queryKey: ["mochi"] });
    },
  });
}

/** opt-in 개인 프로필 (PRD 11.4). */
export function useProfile() {
  return useQuery({ queryKey: ["record", "profile"], queryFn: fetchProfile, retry: false });
}

export function useSaveProfile() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: ProfileRequest) => saveProfile(input),
    // 프로필(TDEE)이 바뀌면 넛지도 달라지므로 record 전체 무효화.
    onSuccess: () => qc.invalidateQueries({ queryKey: ["record"] }),
  });
}

/** 밸런싱 넛지 (PRD 11.5) — 먹었어요 시 ["record"] 무효화로 함께 갱신. */
export function useBalanceNudge() {
  return useQuery({ queryKey: ["record", "nudge"], queryFn: fetchNudge, retry: false });
}

export function useWeightLogs() {
  return useQuery({ queryKey: ["record", "weight"], queryFn: () => fetchWeights(), retry: false });
}

export function useAddWeight() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (weight: number) => addWeight(weight),
    // 체중 그래프 + 회고 타임라인(그날 체중) 함께 갱신되게 record 전체 무효화.
    onSuccess: () => qc.invalidateQueries({ queryKey: ["record"] }),
  });
}

/** 모든 식사 기록 경로에서 성공 응답의 씨앗 진행도를 사용한다. */
export function useMealRecorded(inline = false) {
  const qc = useQueryClient();
  const { data: me } = useMe();
  const celebrate = useMochiStore((s) => s.celebrateRecord);
  return (progress: MealSeedProgress) => {
    celebrate(progress, me?.id, inline);
    qc.invalidateQueries({ queryKey: ["record"] });
    qc.invalidateQueries({ queryKey: ["mochi"] });
    qc.invalidateQueries({ queryKey: ["collection"] });
  };
}

/** 사진 한 장 기록(PRD 8-3) — 성공 시 모찌 cheer + 오늘 기록·모찌·도감 갱신. */
export function useRecordPhoto() {
  const onSuccess = useMealRecorded();
  return useMutation({
    // 끼니를 보내지 않으면 서버가 추정한다 — 예전엔 서버(UTC) 시각으로 추정돼 점심이 '간식', 저녁이
    // '아침'으로 남았고, 저녁 리마인더도 '오늘 저녁 기록 있음'을 못 알아봤다.
    mutationFn: (file: Blob) => recordPhoto(file, { slot: estimateSlot(new Date()) }),
    onSuccess,
  });
}

/** '먹었어요' — 성공 시 모찌가 즉시 cheer, 도감·모찌·스트릭 갱신. */
export function useMarkMealEaten({ inline = false } = {}) {
  const onSuccess = useMealRecorded(inline);
  return useMutation({
    mutationFn: (input: MarkMealRequest) => markMealEaten(input),
    onSuccess,
  });
}

/**
 * '먹었어요' + 사진 첨부(B안) — 특정 레시피에 내 사진을 붙여 기록.
 * 성공 시 cheer + 도감·모찌·기록 갱신 + 추천 갱신(내 사진이 그 레시피 카드에 반영되게).
 */
export function useMarkMealWithPhoto() {
  const qc = useQueryClient();
  const mealRecorded = useMealRecorded(true);
  return useMutation({
    mutationFn: (v: {
      blob: Blob;
      mode: "cook" | "eatout" | "convenience";
      slot?: MealSlot;
      refId?: string;
      rarity?: string;
    }) => recordPhoto(v.blob, { mode: v.mode, slot: v.slot, refId: v.refId, rarity: v.rarity }),
    onSuccess: (result) => {
      mealRecorded(result);
      qc.invalidateQueries({ queryKey: ["recommend"] }); // 내 사진 반영
    },
  });
}
