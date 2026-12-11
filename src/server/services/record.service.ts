import "server-only";
import { db } from "@/server/db";
import { signMealPhoto } from "@/server/storage/photo-storage";
import { AppError } from "@/lib/api-response";
import { messages } from "@/lib/messages";
import { advanceStreak } from "@/features/record/streak";
import { estimateSlot } from "@/features/record/slot";
import { balanceNudge, mealKcals, mealsPerDay, type Nudge } from "@/features/record/balance";
import { buildMealHistory, monthsOf, type HistoryMeal } from "@/features/record/history";
import { mealSeeds, cappedSeedGrant, DRAW_COST } from "@/features/collection/gacha";
import { discoveryCheckFor } from "@/features/collection/discovery";
import { rankRecentCombos, type MealCombo } from "@/features/record/frequent";
import { kstDayKey, kstDayStart, kstMonthRange } from "@/lib/kst";
import { isWeightStale } from "@/features/record/weightFreshness";
import {
  computeBMR,
  computeTDEE,
  computeCalorieBudget,
  ageFromBirthYear,
} from "@/features/record/energy";
import type {
  MarkMealRequest,
  MarkMealsRequest,
  MealBatchResponse,
  MealFeelingRequest,
  MealRecordResponse,
  MealSlot,
  ProfileRequest,
  ProfileResponse,
  Gender,
  ActivityLevel,
  StreakResponse,
  TodayMealResponse,
  WeightLogResponse,
  DailyBudgetResponse,
  MealHistoryResponse,
} from "@/features/record/types";
import type { MochiState } from "@/types/mochi";
import type { Prisma } from "@prisma/client";

/** cook→recipe, convenience→convenience 도감. eatout은 도감 대상 아님(요리/재료/간편식만). */
function collectionTypeFor(mode: MarkMealRequest["mode"]): "recipe" | "convenience" | null {
  if (mode === "cook") return "recipe";
  if (mode === "convenience") return "convenience";
  return null;
}

/** 먹은 항목의 kcal 스냅샷 (서버 전용, 밸런싱 넛지 추세용 — 화면 노출 X 불변 #2). */
async function lookupKcal(
  tx: Prisma.TransactionClient,
  mode: MarkMealRequest["mode"],
  refId: string,
): Promise<number | null> {
  if (mode === "cook") return (await tx.recipe.findUnique({ where: { id: refId } }))?.kcal ?? null;
  if (mode === "eatout") return (await tx.menu.findUnique({ where: { id: refId } }))?.kcal ?? null;
  return (await tx.convenienceItem.findUnique({ where: { id: refId } }))?.kcal ?? null;
}

/**
 * '먹었어요' — 제안→기록→수집 루프의 기록 단계.
 * 한 트랜잭션으로: MealRecord 기록 + 스트릭 +1 + 도감 적립 + 모찌 cheer (structure.md 멀티스텝 쓰기).
 */
export async function markMealEaten(
  userId: string,
  input: MarkMealRequest,
  photoUrl?: string, // 사진 한 장 기록(PRD 8-3) — 스토리지 경로. 일반 '먹었어요'는 undefined.
): Promise<MealRecordResponse> {
  const now = new Date();
  return db.$transaction((tx) => recordMealTx(tx, userId, input, now, { photoUrl }));
}

/**
 * 한 끼 기록의 본체 — 호출하는 쪽의 트랜잭션 안에서 돈다. 묶음 기록·계획 먹기가 여러 항목과
 * '먹음' 표시를 한 트랜잭션에 넣으려고 분리했다(PRD 13.5-2): 중간에 실패하면 전부 함께 되돌아간다.
 */
export async function recordMealTx(
  tx: Prisma.TransactionClient,
  userId: string,
  input: MarkMealRequest,
  now: Date,
  opts: { photoUrl?: string; requestKey?: string } = {},
): Promise<MealRecordResponse> {
  const { photoUrl, requestKey } = opts;
  const slot: MealSlot = input.slot ?? estimateSlot(now);
  // 카탈로그 항목은 서버가 kcal을 조회하고, 직접 입력은 사용자가 아는 값만 받는다(선택).
  // 음식 사전(foodId)에서 고른 건 사전의 이름·대표 1인분 kcal을 서버가 붙인다 — 클라가 보낸 kcal은
  // 믿지 않고, 숫자를 숨기는(cozy) 사용자의 기록도 정확해진다. 사전이 재적재돼 못 찾으면 title로 남는다.
  const food =
    !input.refId && input.foodId
      ? await tx.foodNutrition.findUnique({
          where: { id: input.foodId },
          select: { name: true, kcal: true },
        })
      : null;
  const kcal = input.refId
    ? await lookupKcal(tx, input.mode, input.refId)
    : (food?.kcal ?? input.kcal ?? null);
  const record = await tx.mealRecord.create({
    data: {
      userId,
      mode: input.mode,
      slot,
      refId: input.refId,
      // 카탈로그 항목이면 이름은 카탈로그에서 읽으므로 저장하지 않는다(스냅샷 중복 방지).
      title: input.refId ? null : (food?.name ?? input.title ?? null),
      kcal,
      memo: input.memo,
      photoUrl,
      requestKey,
      eatenAt: now,
    },
  });

  // 스트릭 + 보호권 (#9): 연속이면 +1, 빠지면 보호권이 막아주고, 없으면 오늘의 1부터 새 시작.
  const streak = await tx.streak.findUnique({ where: { userId } });
  const s = advanceStreak(
    { count: streak?.count ?? 0, shieldCount: streak?.shieldCount ?? 1 },
    streak?.lastCheckedAt ?? now,
    now,
  );
  if (streak) {
    await tx.streak.update({
      where: { userId },
      data: { count: s.count, shieldCount: s.shieldCount, lastCheckedAt: now },
    });
  } else {
    await tx.streak.create({
      data: { userId, count: s.count, shieldCount: s.shieldCount, lastCheckedAt: now },
    });
  }

  // 첫 발견(씨앗 +1) — 카탈로그는 아래 도감 적립으로, 외식 메뉴·음식 이름은 예전 기록 유무로(discovery.ts).
  // 방금 만든 이 기록은 빼고 찾는다.
  const discovery = discoveryCheckFor({
    mode: input.mode,
    refId: input.refId,
    name: food?.name ?? input.title,
  });
  let firstFood = false;
  if (discovery?.kind === "menu" || discovery?.kind === "name") {
    const before = await tx.mealRecord.findFirst({
      where: {
        userId,
        id: { not: record.id },
        ...(discovery.kind === "menu"
          ? { mode: "eatout", refId: discovery.refId }
          : { refId: null, title: { equals: discovery.name, mode: "insensitive" } }),
      },
      select: { id: true },
    });
    firstFood = before == null;
  }

  // 도감 적립 — 중복(이미 가진 카드)이면 추가 없음
  let cardAcquired = false;
  const type = collectionTypeFor(input.mode);
  if (type && input.refId) {
    const existing = await tx.collectionEntry.findUnique({
      where: { userId_type_refId: { userId, type, refId: input.refId } },
    });
    if (!existing) {
      await tx.collectionEntry.create({
        data: { userId, type, refId: input.refId, rarity: input.rarity },
      });
      cardAcquired = true;
    }
  }

  // 뽑기 재화(씨앗) 적립 (PRD 12.2) — 건강 행동으로만. 첫 발견·스트릭 이어감 보너스.
  const streakAdvanced = s.count > (streak?.count ?? 0);
  const today = kstDayKey(now.getTime());
  const acct = await tx.user.findUnique({
    where: { id: userId },
    select: { seedDay: true, seedsToday: true, seedSlots: true },
  });
  const sameDay = acct?.seedDay === today;
  // 오늘 base 씨앗을 이미 준 슬롯들 — 삭제해도 안 지워지니 재등록엔 base가 안 나온다(farming 차단).
  const grantedSlots = new Set(
    sameDay && acct?.seedSlots ? acct.seedSlots.split(",").filter(Boolean) : [],
  );
  const firstMealForSlot = !grantedSlots.has(slot);
  const want = mealSeeds({
    firstMealForSlot,
    firstDiscovery: cardAcquired || firstFood,
    streakAdvanced,
    streakCount: s.count,
  });
  // 일일 상한도 backstop으로 유지. seedsToday는 삭제해도 안 줄어드는 그날 누적치.
  const usedToday = sameDay ? (acct?.seedsToday ?? 0) : 0;
  const seedsEarned = cappedSeedGrant(want, usedToday);
  grantedSlots.add(slot); // 이 슬롯은 오늘 사용됨 → 이후 같은 슬롯 재등록은 base 0
  const updated = await tx.user.update({
    where: { id: userId },
    data: {
      mochiSeeds: { increment: seedsEarned },
      seedDay: today,
      seedsToday: usedToday + seedsEarned,
      seedSlots: [...grantedSlots].join(","),
    },
    select: { mochiSeeds: true },
  });

  // 모찌 cheer 반응 — 응답으로만 전한다.
  // MochiProfile 테이블에 쓰던 upsert는 제거했다: 읽는 곳이 한 군데도 없었고(getMochiState는
  // 시간대·오늘 기록·카드 수로 매번 파생 계산), 트랜잭션에 쓰기만 하나 더 붙던 죽은 코드였다.
  const mochiState: MochiState = "cheer";

  return {
    recordId: record.id,
    mochiState,
    slot,
    streakCount: s.count,
    cardAcquired,
    shieldUsed: s.shieldUsed,
    seedsEarned,
    seedsToDraw: Math.max(0, DRAW_COST - updated.mochiSeeds),
    canDraw: updated.mochiSeeds >= DRAW_COST, // 기록→뽑기 브릿지 — 뽑기 가능 여부는 서버가 결정
  };
}

/** 묶음 기록 트랜잭션 — 항목이 여러 개라 원격 DB 왕복이 늘어 기본 5초보다 넉넉히. */
export const BATCH_TX_OPTIONS = { maxWait: 10_000, timeout: 20_000 } as const;

/**
 * 여러 항목을 **같은 트랜잭션에서** 차례로 기록하고 응답을 합친다(PRD 13.5-2).
 * 씨앗은 recordMealTx의 규칙 그대로 — 같은 끼니의 첫 기록에만 기본 1개라, 조합을 한 번에 담아도
 * 따로 남긴 것과 같다. requestKey는 첫 항목에만 붙인다(유니크 — 재시도 중복 방지).
 */
export async function recordMealsTx(
  tx: Prisma.TransactionClient,
  userId: string,
  items: MarkMealRequest[],
  now: Date,
  requestKey?: string,
): Promise<MealBatchResponse> {
  const results: MealRecordResponse[] = [];
  for (const [i, item] of items.entries()) {
    results.push(await recordMealTx(tx, userId, item, now, { requestKey: i === 0 ? requestKey : undefined }));
  }
  const first = results[0];
  const last = results[results.length - 1];
  return {
    ...last,
    recordId: first.recordId,
    slot: first.slot,
    recordIds: results.map((r) => r.recordId),
    seedsEarned: results.reduce((sum, r) => sum + r.seedsEarned, 0),
    cardAcquired: results.some((r) => r.cardAcquired),
    shieldUsed: results.some((r) => r.shieldUsed),
    replayed: false,
  };
}

/** 같은 요청 키로 이미 저장된 묶음 — 새로 기록하지 않고 그때 남긴 기록과 지금 씨앗 상태를 돌려준다. */
async function findMealReplay(userId: string, requestKey: string): Promise<MealBatchResponse | null> {
  const first = await db.mealRecord.findUnique({
    where: { userId_requestKey: { userId, requestKey } },
    select: { id: true, slot: true, eatenAt: true },
  });
  if (!first) return null;
  // 한 묶음은 같은 시각으로 기록된다(recordMealsTx가 now 하나를 쓴다).
  const [siblings, user, streak] = await Promise.all([
    db.mealRecord.findMany({
      where: { userId, eatenAt: first.eatenAt },
      orderBy: { id: "asc" },
      select: { id: true },
    }),
    db.user.findUnique({ where: { id: userId }, select: { mochiSeeds: true } }),
    db.streak.findUnique({ where: { userId } }),
  ]);
  const seeds = user?.mochiSeeds ?? 0;
  const others = siblings.map((r) => r.id).filter((id) => id !== first.id);
  return {
    recordId: first.id,
    recordIds: [first.id, ...others],
    mochiState: "cheer",
    slot: (first.slot as MealSlot | null) ?? estimateSlot(first.eatenAt),
    streakCount: streak?.count ?? 0,
    cardAcquired: false,
    shieldUsed: false,
    seedsEarned: 0,
    seedsToDraw: Math.max(0, DRAW_COST - seeds),
    canDraw: seeds >= DRAW_COST,
    replayed: true,
  };
}

function isUniqueViolation(error: unknown): boolean {
  return typeof error === "object" && error !== null && (error as { code?: unknown }).code === "P2002";
}

/**
 * '다시 먹을 한 끼'를 지금 먹었어요 — 항목 전부가 한 끼로 한 번에 남거나, 하나도 안 남는다.
 * 같은 requestKey는 한 번만 처리한다: 응답을 못 받은 폰이 다시 보내도 기록·씨앗이 늘지 않는다.
 */
export async function markMealsEaten(userId: string, input: MarkMealsRequest): Promise<MealBatchResponse> {
  const done = await findMealReplay(userId, input.requestKey);
  if (done) return done;
  const now = new Date();
  const items: MarkMealRequest[] = input.items.map((item) => ({
    ...item,
    slot: input.slot,
    rarity: "common",
  }));
  try {
    return await db.$transaction(
      (tx) => recordMealsTx(tx, userId, items, now, input.requestKey),
      BATCH_TX_OPTIONS,
    );
  } catch (error) {
    // 같은 키의 요청 둘이 동시에 들어와 다른 쪽이 먼저 저장했다 — 그 결과를 돌려준다.
    if (isUniqueViolation(error)) {
      const replay = await findMealReplay(userId, input.requestKey);
      if (replay) return replay;
    }
    throw error;
  }
}

/**
 * 먹고 나서 한 탭 — 방금 남긴 한 끼(묶음이면 항목 전부)에 든든·적당·허전을 붙인다(PRD 13.5-3).
 * 다시 누르면 바뀌고, null이면 지운다. 씨앗·스트릭은 건드리지 않는다 — 반응은 보상이 아니라
 * 다음 한 끼를 고를 때 쓰는 정보다(PRD 13.4). 내 기록만 바뀌고, 바꿀 게 하나도 없으면 404.
 */
export async function setMealFeeling(
  userId: string,
  input: MealFeelingRequest,
): Promise<{ updated: number }> {
  const ids = [...new Set(input.recordIds)];
  const res = await db.mealRecord.updateMany({
    where: { id: { in: ids }, userId },
    data: { feeling: input.feeling },
  });
  if (res.count === 0) throw new AppError("NOT_FOUND", messages.error.NOT_FOUND, 404);
  return { updated: res.count };
}

/** 오늘(KST 자정 이후) 먹은 끼니 — 마이 '오늘의 기록' 스트립. 이른 순. detail이면 kcal 포함(#4). */
export async function listTodayMeals(userId: string): Promise<TodayMealResponse[]> {
  const since = kstDayStart();
  const [rows, user] = await Promise.all([
    db.mealRecord.findMany({
      where: { userId, eatenAt: { gte: since } },
      orderBy: { eatenAt: "asc" },
      select: {
        id: true,
        slot: true,
        mode: true,
        eatenAt: true,
        kcal: true,
        photoUrl: true,
        refId: true,
        title: true,
      },
    }),
    db.user.findUnique({ where: { id: userId }, select: { displayMode: true } }),
  ]);
  const detail = user?.displayMode === "detail";
  // 이름: 카탈로그 항목은 조회해서, 직접 입력은 저장된 title로. 예전엔 이름이 아예 없었다.
  const titles = await resolveMealTitles(rows);
  // 사진 있는 기록만 서명 URL 발급(비공개 버킷). 대부분 사진이 없어 서명 호출은 최소.
  return Promise.all(
    rows.map(async (r) => ({
      id: r.id,
      slot: (r.slot ?? "snack") as MealSlot,
      mode: r.mode,
      title: (r.refId ? titles.get(r.refId) : r.title) ?? null,
      eatenAt: r.eatenAt.toISOString(),
      kcal: detail ? r.kcal : null,
      photoUrl: r.photoUrl ? await signMealPhoto(r.photoUrl) : null,
    })),
  );
}

/** refId(mode별 카탈로그 id) → 먹은 요리/메뉴 이름 맵. 회고 타임라인에서 "저녁 · 제육볶음"으로 보이게. */
/**
 * refId → 카탈로그 이름. 직접 입력 기록(refId 없음)은 record.title을 그대로 쓰므로
 * 여기서 다루지 않는다 — 호출부가 `titles.get(refId) ?? row.title`로 폴백한다.
 */
async function resolveMealTitles(
  rows: { mode: string; refId: string | null }[],
): Promise<Map<string, string>> {
  const ids = {
    cook: new Set<string>(),
    eatout: new Set<string>(),
    convenience: new Set<string>(),
  };
  for (const r of rows) {
    if (r.refId && (r.mode === "cook" || r.mode === "eatout" || r.mode === "convenience")) {
      ids[r.mode].add(r.refId);
    }
  }
  const [recipes, menus, convs] = await Promise.all([
    ids.cook.size
      ? db.recipe.findMany({
          where: { id: { in: [...ids.cook] } },
          select: { id: true, name: true },
        })
      : Promise.resolve([]),
    ids.eatout.size
      ? db.menu.findMany({
          where: { id: { in: [...ids.eatout] } },
          select: { id: true, name: true },
        })
      : Promise.resolve([]),
    ids.convenience.size
      ? db.convenienceItem.findMany({
          where: { id: { in: [...ids.convenience] } },
          select: { id: true, name: true },
        })
      : Promise.resolve([]),
  ]);
  const map = new Map<string, string>();
  for (const c of [...recipes, ...menus, ...convs]) map.set(c.id, c.name);
  return map;
}

/**
 * 식사·체중 회고 타임라인 (마이 '기록 되돌아보기', PRD 6장 회고 흐름).
 * 월(month)을 골라 그 달을 page 단위로 돌려준다. detail이면 kcal 포함(#4).
 *
 * 식사는 **고른 달만** 불러온다 — 예전엔 페이지를 넘길 때마다 가입 이후 전체 식사와 그 이름(카탈로그
 * 조회)을 다 읽고 잘라내서, 오래 쓸수록 느려졌다. 달 칩은 시각만 읽어 만든다.
 * 체중은 하루 한두 건이라 전부 읽는다 — delta(직전 기록일 대비)가 달 경계를 넘어도 정확하도록.
 * 사진은 반환하는 페이지분만 서명(비공개 버킷).
 */
export async function listMealHistory(
  userId: string,
  opts: { month?: string; page: number; size: number },
): Promise<MealHistoryResponse> {
  const [mealTimes, weightRows, user] = await Promise.all([
    db.mealRecord.findMany({ where: { userId }, select: { eatenAt: true } }),
    db.weightLog.findMany({
      where: { userId },
      orderBy: { loggedAt: "desc" },
      select: { weight: true, loggedAt: true },
    }),
    db.user.findUnique({ where: { id: userId }, select: { displayMode: true } }),
  ]);
  const weights = weightRows.map((w) => ({
    weight: Number(w.weight),
    loggedAt: w.loggedAt.toISOString(),
  }));

  const months = monthsOf([
    ...mealTimes.map((m) => m.eatenAt.toISOString()),
    ...weights.map((w) => w.loggedAt),
  ]);
  // 요청 달이 유효하면 그 달, 아니면 가장 최근 기록 달, 기록이 없으면 이번 달(KST).
  const month =
    opts.month && months.includes(opts.month) ? opts.month : (months[0] ?? kstDayKey().slice(0, 7));

  const mealRows = await db.mealRecord.findMany({
    where: { userId, eatenAt: kstMonthRange(month) },
    orderBy: { eatenAt: "desc" },
    select: {
      id: true,
      slot: true,
      mode: true,
      refId: true,
      kcal: true,
      photoUrl: true,
      eatenAt: true,
      title: true, // 직접 입력 기록의 이름(카탈로그 항목은 refId로 조회)
    },
  });
  const detail = user?.displayMode === "detail";
  const titles = await resolveMealTitles(mealRows);

  // 사진 경로는 아직 서명 전(raw) — 페이지로 자른 뒤 반환분만 서명한다.
  const meals: HistoryMeal[] = mealRows.map((r) => ({
    id: r.id,
    slot: r.slot,
    mode: r.mode,
    title: (r.refId ? titles.get(r.refId) : r.title) ?? null,
    kcal: detail ? r.kcal : null,
    photoUrl: r.photoUrl, // raw 경로
    eatenAt: r.eatenAt.toISOString(),
  }));

  const monthDays = buildMealHistory(meals, weights).filter((d) => d.date.startsWith(month));
  const totalPages = Math.max(1, Math.ceil(monthDays.length / opts.size));
  const page = Math.min(Math.max(0, opts.page), totalPages - 1);
  const days = monthDays.slice(page * opts.size, page * opts.size + opts.size);

  // 반환 페이지분의 사진만 서명 URL로 (대부분 사진 없어 서명 호출 최소)
  await Promise.all(
    days.flatMap((day) =>
      day.meals.map(async (m) => {
        if (m.photoUrl) m.photoUrl = await signMealPhoto(m.photoUrl);
      }),
    ),
  );

  return { months, month, page, totalPages, days };
}

/**
 * 자주 먹은 것 (홈 '또 먹었어요' 한 번 탭 기록). 최근 기록에서 많이 먹은 순으로 몇 개.
 * 카탈로그 항목은 이름을 해석해 붙인다 — 이름이 있어야 다시 기록할 수 있다(frequent.ts).
 */
/** 다시 먹을 한 끼 — 최근 기록을 끼니 단위 조합으로(PRD 13.5-2). 홈 '다음 한 끼'. */
export async function listMealCombos(userId: string, limit = 3): Promise<MealCombo[]> {
  const since = new Date(Date.now() - 60 * 86_400_000);
  const rows = await db.mealRecord.findMany({
    where: { userId, eatenAt: { gte: since } },
    orderBy: { eatenAt: "desc" },
    take: 300,
    select: { mode: true, refId: true, title: true, slot: true, eatenAt: true, feeling: true },
  });
  const titles = await resolveMealTitles(rows);
  return rankRecentCombos(
    rows.map((r) => ({
      mode: r.mode,
      refId: r.refId,
      title: (r.refId ? titles.get(r.refId) : r.title) ?? null,
      slot: r.slot,
      eatenAt: r.eatenAt.toISOString(),
      feeling: r.feeling,
    })),
    limit,
  );
}

/** 오늘 기록 삭제(#2) — 실수 정정용. 소유자 검증. 스트릭·도감은 되돌리지 않음(죄책감 제로·단순). */
export async function deleteMealRecord(userId: string, id: string): Promise<void> {
  const record = await db.mealRecord.findUnique({ where: { id } });
  if (!record || record.userId !== userId) {
    throw new AppError("FORBIDDEN", messages.error.FORBIDDEN, 403);
  }
  await db.mealRecord.delete({ where: { id } });
}

/** 현재 스트릭 (홈 위젯·마이). 없으면 0 / 보호권 1. */
export async function getStreak(userId: string): Promise<StreakResponse> {
  const streak = await db.streak.findUnique({ where: { userId } });
  return { count: streak?.count ?? 0, shieldCount: streak?.shieldCount ?? 1 };
}

function toWeight(row: { id: string; weight: unknown; loggedAt: Date }): WeightLogResponse {
  return { id: row.id, weight: Number(row.weight), loggedAt: row.loggedAt.toISOString() };
}

export async function addWeight(
  userId: string,
  weight: number,
  loggedAt?: Date,
): Promise<WeightLogResponse> {
  const row = await db.weightLog.create({ data: { userId, weight, loggedAt } });
  return toWeight(row);
}

/** 최근 size개를 오름차순(과거→현재)으로 — 그래프용. */
export async function listWeights(userId: string, size: number): Promise<WeightLogResponse[]> {
  const rows = await db.weightLog.findMany({
    where: { userId },
    orderBy: { loggedAt: "desc" },
    take: size,
  });
  return rows.reverse().map(toWeight);
}

function toProfile(
  row: {
    birthYear: number | null;
    gender: string | null;
    heightCm: number | null;
    activityLevel: string | null;
  } | null,
): ProfileResponse {
  const p = {
    birthYear: row?.birthYear ?? null,
    gender: (row?.gender ?? null) as ProfileResponse["gender"],
    heightCm: row?.heightCm ?? null,
    activityLevel: (row?.activityLevel ?? null) as ProfileResponse["activityLevel"],
  };
  return {
    ...p,
    personalized:
      p.birthYear != null && p.gender != null && p.heightCm != null && p.activityLevel != null,
  };
}

/** opt-in 프로필 조회 (PRD 11.4). 없으면 전부 null. */
export async function getProfile(userId: string): Promise<ProfileResponse> {
  return toProfile(await db.userProfile.findUnique({ where: { userId } }));
}

/** opt-in 프로필 저장(upsert). 마이 탭에서 원하는 사람만. */
export async function saveProfile(userId: string, input: ProfileRequest): Promise<ProfileResponse> {
  const data = {
    birthYear: input.birthYear ?? null,
    gender: input.gender ?? null,
    heightCm: input.heightCm ?? null,
    activityLevel: input.activityLevel ?? null,
  };
  const row = await db.userProfile.upsert({
    where: { userId },
    create: { userId, ...data },
    update: data,
  });
  return toProfile(row);
}

/**
 * 프로필 4항목 + 최신 체중이 모두 있으면 {bmr, tdee, gender, weightLoggedAt}(kcal/day), 아니면 null.
 * (넛지·예산 공용) weightLoggedAt은 계산에 쓴 체중의 기록 시각 — 오래됐는지 알리는 데 쓴다.
 */
async function computeUserEnergy(
  userId: string,
): Promise<{ bmr: number; tdee: number; gender: Gender; weightLoggedAt: Date } | null> {
  const [profile, latestWeight] = await Promise.all([
    db.userProfile.findUnique({ where: { userId } }),
    db.weightLog.findFirst({ where: { userId }, orderBy: { loggedAt: "desc" } }),
  ]);
  if (
    profile?.birthYear == null ||
    profile.gender == null ||
    profile.heightCm == null ||
    profile.activityLevel == null ||
    latestWeight == null
  ) {
    return null;
  }
  const bmr = computeBMR(
    Number(latestWeight.weight),
    profile.heightCm,
    ageFromBirthYear(profile.birthYear),
    profile.gender as Gender,
  );
  return {
    bmr,
    tdee: computeTDEE(bmr, profile.activityLevel as ActivityLevel),
    // 예산 하한이 성별 최소 섭취량이라 함께 넘긴다(energy.ts computeCalorieBudget)
    gender: profile.gender as Gender,
    weightLoggedAt: latestWeight.loggedAt,
  };
}

/** 밸런싱 넛지가 보는 기간과 끼니 수. */
const NUDGE_WINDOW_MS = 14 * 24 * 60 * 60 * 1000;
const NUDGE_RECENT_MEALS = 9;

/**
 * 밸런싱 넛지 (PRD 11.5) — 최근 끼니 kcal 추세(+opt-in 프로필 TDEE)로 오늘의 부드러운 제안.
 * 과거엔 벌 없음, 미래만 유도. kcal 숫자는 근거로만 쓰고 노출 안 함(불변 #2).
 */
export async function getBalanceNudge(userId: string): Promise<Nudge> {
  const [records, energy] = await Promise.all([
    // 최근 2주 — 끼니 수 추정(PRD 13.5-1)과 '요 며칠' 추세에 함께 쓴다
    db.mealRecord.findMany({
      where: { userId, eatenAt: { gte: new Date(Date.now() - NUDGE_WINDOW_MS) } },
      orderBy: { eatenAt: "desc" },
      take: 120,
      select: { eatenAt: true, slot: true, kcal: true },
    }),
    computeUserEnergy(userId),
  ]);
  const entries = records.map((r) => ({ eatenAtMs: r.eatenAt.getTime(), slot: r.slot, kcal: r.kcal }));
  const kcals = mealKcals(entries).slice(0, NUDGE_RECENT_MEALS);
  return balanceNudge(kcals, energy?.tdee ?? null, mealsPerDay(entries));
}

/**
 * 오늘의 kcal 예산 (#4 detail 모드) — 감량 목표(유지 TDEE − 500, 성별 최소 섭취량 하한 · energy.ts).
 * detail이 아니거나 프로필 미완비면 null(미표시).
 * 죄책감 제로: 초과해도 경고가 아니라 그냥 숫자. (섭취량은 클라가 오늘 끼니에서 합산)
 */
export async function getDailyBudget(userId: string): Promise<DailyBudgetResponse> {
  const user = await db.user.findUnique({ where: { id: userId }, select: { displayMode: true } });
  if (user?.displayMode !== "detail") return { budget: null, weightStale: false };
  const energy = await computeUserEnergy(userId);
  if (!energy) return { budget: null, weightStale: false };
  return {
    budget: computeCalorieBudget(energy.tdee, energy.gender),
    // 예산은 최신 체중으로 계산한다 — 오래된 체중이면 예산이 실제보다 높게 나온다.
    weightStale: isWeightStale(energy.weightLoggedAt.getTime()),
  };
}
