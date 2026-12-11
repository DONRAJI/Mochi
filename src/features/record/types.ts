import { z } from "zod";
import type { Portion } from "@/lib/portion";

/** 끼니 슬롯 (PRD 11.2). 시간대로 자동추정하되 사용자가 바꿀 수 있음. */
export type MealSlot = "breakfast" | "lunch" | "dinner" | "snack";

/** '먹었어요' 입력 (Route Handler 경계 검증). refId = 먹은 항목(cook=recipe, convenience=item). */
export const markMealSchema = z
  .object({
    mode: z.enum(["cook", "eatout", "convenience"]),
    slot: z.enum(["breakfast", "lunch", "dinner", "snack"]).optional(), // 없으면 서버가 시간대로 추정
    refId: z.string().min(1).max(60).optional(),
    /**
     * 음식 영양 사전(FoodNutrition)에서 고른 항목. 있으면 서버가 사전의 이름·대표 1인분 kcal로 기록한다
     * — 클라가 보낸 kcal은 쓰지 않는다. 사전이 재적재돼 못 찾으면 title로 기록된다(title도 함께 보냄).
     */
    foodId: z.string().min(1).max(80).optional(),
    /**
     * 카탈로그에 없는 걸 직접 적어 기록할 때의 이름(예: "추러스", "외식 감자탕").
     * refId가 있으면 카탈로그 이름을 쓰므로 보내지 않는다.
     */
    title: z.string().trim().min(1).max(40).optional(),
    /** 직접 입력에 한해 사용자가 아는 값을 받는다(선택). 카탈로그·사전 항목은 서버가 조회한다. */
    kcal: z.number().int().min(0).max(5000).optional(),
    rarity: z.enum(["common", "rare", "epic", "seasonal"]).default("common"),
    memo: z.string().max(200).optional(),
  })
  // 무엇을 먹었는지 알 수 없는 기록은 만들지 않는다 — 나중에 '오늘의 기록'에 이름이 안 뜬다.
  .refine((v) => !!v.refId || !!v.title || !!v.foodId, {
    message: "무엇을 드셨는지 알려줄래요?",
    path: ["title"],
  });

export type MarkMealRequest = z.infer<typeof markMealSchema>;

/** 묶음 기록 한 번에 담을 수 있는 최대 항목 수 — 한 끼 조합(밥·달걀·김 등)이면 충분하다. */
export const MAX_MEAL_ITEMS = 6;

/** 묶음 기록의 한 항목 — 지난 기록·계획에서 꺼낸 것이라 카탈로그 id나 이름만 있다. */
export const mealItemSchema = z
  .object({
    mode: z.enum(["cook", "eatout", "convenience"]),
    refId: z.string().min(1).max(60).optional(),
    title: z.string().trim().min(1).max(40).optional(),
  })
  .refine((v) => !!v.refId || !!v.title, { message: "무엇을 드셨는지 알려줄래요?", path: ["title"] });

/**
 * '다시 먹을 한 끼'를 지금 먹었어요 — 여러 항목을 한 끼로 한 번에 기록(PRD 13.5-2).
 * requestKey는 한 번의 저장 동작마다 클라가 만들고 재시도 때 그대로 다시 보낸다 — 서버는 같은 키를
 * 한 번만 처리한다. 음식·끼니가 같다는 이유로는 막지 않는다(같은 걸 실제로 또 먹을 수 있다).
 */
export const markMealsSchema = z.object({
  requestKey: z.string().min(8).max(80),
  slot: z.enum(["breakfast", "lunch", "dinner", "snack"]).optional(),
  items: z.array(mealItemSchema).min(1).max(MAX_MEAL_ITEMS),
});

export type MarkMealsRequest = z.infer<typeof markMealsSchema>;

/** 음식 영양 사전 검색 — 직접 입력 기록 때 이름으로 칼로리 후보를 찾는다. 목록은 작게(최대 10). */
export const foodSearchQuerySchema = z.object({
  q: z.string().trim().min(2, "두 글자 이상 적어줄래요?").max(40),
  size: z.coerce.number().int().min(1).max(10).default(5),
});

export interface FoodSearchItem {
  id: string;
  name: string;
  /** 원본 이름의 분류(예: "커피"). 없을 수 있다. */
  category: string | null;
  /** 대표 1인분 kcal — detail(관리) 모드일 때만 채워진다. cozy면 null (불변 #2) */
  kcal: number | null;
  /** 한 끼 양감(lib/portion) — 숫자가 아닌 라벨이라 모드와 무관하게 싣는다 */
  portion: Portion | null;
}

/**
 * '밖에서 먹기' 장소별 음식 사전 목록 — 가벼운 순, 페이지. 장소 값은 outsidePlaces.ts의 OUTSIDE_PLACES와
 * 같아야 한다(테스트로 고정).
 */
export const foodBrowseQuerySchema = z.object({
  place: z.enum(["cafe", "bakery", "fastfood", "meal", "convenience"]),
  page: z.coerce.number().int().min(0).default(0),
  size: z.coerce.number().int().min(1).max(20).default(10),
});

export interface FoodBrowseItem extends FoodSearchItem {
  /** 대표 1인분 양 — 브랜드마다 컵·포장 크기가 달라 대략값 */
  servingAmount: number;
  servingUnit: string;
}

export interface FoodBrowseResponse {
  items: FoodBrowseItem[];
  page: number;
  size: number;
  total: number;
}

export interface MealRecordResponse {
  recordId: string;
  mochiState: string; // 'cheer'
  slot: MealSlot; // 기록된 끼니 슬롯
  streakCount: number;
  cardAcquired: boolean; // 새 도감 카드 획득 여부
  shieldUsed: boolean; // 보호권이 이번에 빠진 날을 막았는지 (#9)
  seedsEarned: number; // 이번 기록으로 얻은 뽑기 씨앗 🌱 (PRD 12.2)
  seedsToDraw: number; // 기록 직후 첫 뽑기까지 남은 씨앗(모였으면 0)
  canDraw: boolean; // 씨앗이 뽑기 1회분 이상 모였는지 — 기록→뽑기 브릿지(서버가 결정)
}

/** 묶음 기록 응답 — 씨앗·도감은 합산, 진행(seedsToDraw·canDraw)은 마지막 상태. recordId는 첫 항목. */
export interface MealBatchResponse extends MealRecordResponse {
  recordIds: string[];
  /** 같은 요청 키로 이미 처리된 저장을 다시 받은 경우 — 새로 기록하지 않았다(씨앗 0) */
  replayed: boolean;
}

export type MealSeedProgress = Pick<
  MealRecordResponse,
  "recordId" | "seedsEarned" | "seedsToDraw" | "canDraw"
> & {
  /** 한 끼로 함께 남은 기록들(묶음 기록) — '어땠어요?' 반응을 한 끼 전체에 붙인다. 없으면 recordId 하나. */
  recordIds?: string[];
};

/** 먹고 나서 한 탭(PRD 13.5-3) — 든든·적당·허전. 선택이고, 씨앗·칭찬과 무관하다(PRD 13.4). */
export const MEAL_FEELINGS = ["full", "okay", "light"] as const;
export type MealFeeling = (typeof MEAL_FEELINGS)[number];
export const MEAL_FEELING_LABEL: Record<MealFeeling, string> = {
  full: "든든",
  okay: "적당",
  light: "허전",
};

/** 방금 남긴 한 끼에 반응 붙이기(바꾸기·지우기 포함). 한 끼 = 묶음 기록의 항목들. */
export const mealFeelingSchema = z.object({
  recordIds: z.array(z.string().min(1).max(40)).min(1).max(12),
  feeling: z.enum(MEAL_FEELINGS).nullable(),
});
export type MealFeelingRequest = z.infer<typeof mealFeelingSchema>;

/** 오늘의 끼니 한 줄 (마이 '오늘의 기록' 스트립). */
export interface TodayMealResponse {
  id: string;
  slot: MealSlot;
  mode: "cook" | "eatout" | "convenience";
  /** 먹은 것의 이름 — 카탈로그 항목은 조회해서, 직접 입력은 저장된 값. 모르면 null. */
  title: string | null;
  eatenAt: string; // ISO
  kcal: number | null; // detail(관리) 모드에서만 채워짐 (#4)
  photoUrl: string | null; // 사진 한 장 기록의 서명 URL(비공개 버킷, 짧은 만료). 없으면 null.
}

export interface StreakResponse {
  count: number;
  shieldCount: number;
}

/** 회고 타임라인 한 끼 (마이 전용 '기록 되돌아보기'). title=refId 해석 이름. */
export interface MealHistoryItemResponse {
  id: string;
  slot: MealSlot;
  mode: "cook" | "eatout" | "convenience";
  title: string | null; // 먹은 요리/메뉴 이름 (사진만 있는 기록 등은 null)
  kcal: number | null; // detail 모드에서만 (#4)
  photoUrl: string | null; // 서명 URL(비공개 버킷)
}

/** 회고 타임라인 하루 — 먹은 것들 + 그날 체중 + 직전 기록일 대비 변화. */
export interface MealHistoryDayResponse {
  date: string; // "YYYY-MM-DD" (KST)
  label: string; // "7월 9일 (수)"
  weight: number | null; // 그날 마지막 체중 (마이 트리라 노출, 불변 #2)
  weightDelta: number | null; // 직전 기록일 대비 (부호만 — 색으로 벌하지 않음, 불변 #1)
  totalKcal: number | null; // detail일 때 그날 합계
  meals: MealHistoryItemResponse[];
}

/** 회고 응답 — 월 선택(months) + 그 달 안에서 페이지(days). (페이지네이션, security.md §5) */
export interface MealHistoryResponse {
  months: string[]; // 기록 있는 달 "YYYY-MM" (최근 먼저) — 월 선택 칩
  month: string; // 지금 보고 있는 달 "YYYY-MM"
  page: number; // 0-based
  totalPages: number; // 이 달의 총 페이지 수
  days: MealHistoryDayResponse[];
}

/** 회고 조회 쿼리 — month(YYYY-MM, 없으면 최근 달) + page + size(한 페이지 날짜 수). */
export const historyQuerySchema = z.object({
  month: z
    .string()
    .regex(/^\d{4}-\d{2}$/, "달을 한 번만 더 봐줄래요?")
    .optional(),
  page: z.coerce.number().int().min(0).default(0),
  size: z.coerce.number().int().min(1).max(31).default(10),
});

/** 오늘의 kcal 예산 (#4 detail 모드). null이면 미표시(cozy거나 프로필 미완비). */
export interface DailyBudgetResponse {
  budget: number | null;
  /** 예산 계산에 쓴 체중이 오래됐는지(weightFreshness) — budget이 null이면 늘 false */
  weightStale: boolean;
}

/** 체중 기록 — 숫자는 마이>더보기에서만 (불변 #2). */
export const createWeightSchema = z.object({
  weight: z.coerce.number().min(20, "체중을 한 번만 더 봐줄래요?").max(300),
  loggedAt: z.coerce.date().optional(),
});

export const weightQuerySchema = z.object({
  // 월별/연도별 정리 뷰(마이>더보기)를 위해 1년치 이상을 한 번에. 여전히 본인 기록만.
  size: z.coerce.number().int().min(1).max(400).default(30),
});

export interface WeightLogResponse {
  id: string;
  weight: number;
  loggedAt: string; // ISO
}

/** opt-in 개인 프로필 (PRD 11.4) — 원하는 사람만. 맞춤 가이드용, 저마찰 유지. */
export type Gender = "female" | "male" | "other";
export type ActivityLevel = "low" | "medium" | "high";

export const profileSchema = z.object({
  birthYear: z.coerce
    .number()
    .int()
    .min(1900, "태어난 해를 한 번만 더 봐줄래요?")
    .max(2026, "태어난 해를 한 번만 더 봐줄래요?")
    .nullable()
    .optional(),
  gender: z.enum(["female", "male", "other"]).nullable().optional(),
  heightCm: z.coerce
    .number()
    .int()
    .min(100, "키를 한 번만 더 봐줄래요?")
    .max(250, "키를 한 번만 더 봐줄래요?")
    .nullable()
    .optional(),
  activityLevel: z.enum(["low", "medium", "high"]).nullable().optional(),
});

export type ProfileRequest = z.infer<typeof profileSchema>;

export interface ProfileResponse {
  birthYear: number | null;
  gender: Gender | null;
  heightCm: number | null;
  activityLevel: ActivityLevel | null;
  personalized: boolean; // 네 항목이 모두 채워졌는지 (맞춤 가이드 활성)
}
