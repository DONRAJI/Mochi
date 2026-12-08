import "server-only";
import { db } from "@/server/db";
import { AppError } from "@/lib/api-response";
import {
  DRAW_COST,
  DUPE_REFUND,
  rollRarity,
  isPityReady,
  nextPity,
  pickIndex,
} from "@/features/collection/gacha";
import {
  activeCardSeasons,
  inSeasonCardIds,
  resolveSeasonalDraw,
} from "@/features/collection/cardSeason";
import type {
  MochiCardResponse,
  MochiCollectionResponse,
  DrawResultResponse,
} from "@/features/collection/types";

// ── 모찌 뽑기 도감 (PRD 12) — 수집 = 리텐션 엔진 ──

function toMochiCard(
  c: { id: string; name: string; rarity: string; imageUrl: string; flavor: string },
  entry: { count: number; acquiredAt: Date } | null,
): MochiCardResponse {
  return {
    id: c.id,
    name: c.name,
    rarity: c.rarity,
    imageUrl: c.imageUrl,
    flavor: c.flavor,
    acquired: entry != null,
    count: entry?.count ?? 0,
    acquiredAt: entry?.acquiredAt.toISOString() ?? null,
  };
}

/** 모찌 도감 read — 카탈로그 ⋈ 내 획득(중복 count 포함) + 씨앗·뽑기비용. */
export async function getMochiCollection(userId: string): Promise<MochiCollectionResponse> {
  const [user, cards, entries] = await Promise.all([
    db.user.findUnique({ where: { id: userId }, select: { mochiSeeds: true } }),
    db.mochiCard.findMany({ orderBy: { sortOrder: "asc" } }),
    db.collectionEntry.findMany({ where: { userId, type: "mochi" } }),
  ]);
  const owned = new Map(entries.map((e) => [e.refId, e]));
  const now = Date.now();
  const inSeason = inSeasonCardIds(now);
  const regularCards = cards.filter((card) => card.rarity !== "seasonal");
  const seasonalCards = cards.filter((card) => card.rarity === "seasonal");
  const list = regularCards.map((card) => toMochiCard(card, owned.get(card.id) ?? null));
  // 라벨은 DB에 카드가 실제로 있는 시즌만 — 마이그레이션 전이면 시즌 영역이 아예 안 보인다.
  const labels = activeCardSeasons(now)
    .filter((s) => s.cardIds.some((id) => seasonalCards.some((card) => card.id === id)))
    .map((s) => s.label);
  return {
    seeds: user?.mochiSeeds ?? 0,
    drawCost: DRAW_COST,
    total: regularCards.length,
    acquired: list.filter((c) => c.acquired).length,
    cards: list,
    // 지금 시즌 카드 + 지난 시즌에 모은 카드(시즌이 지나도 도감에 남는다).
    seasonalCards: seasonalCards
      .filter((card) => owned.has(card.id) || inSeason.has(card.id))
      .map((card) => ({
        ...toMochiCard(card, owned.get(card.id) ?? null),
        inSeason: inSeason.has(card.id),
      })),
    seasonLabel: labels.length > 0 ? labels.join(" · ") : null,
  };
}

/**
 * 뽑기 1회 (PRD 12.3~12.4) — 씨앗 차감 → (시즌 기간이면 시즌 등급 먼저) 등급 가중랜덤(+10회 보장) → 카드
 * → 중복이면 환급+친밀도↑.
 * 한 트랜잭션으로 재화·pity·획득을 원자적으로.
 */
export async function drawMochiCard(userId: string): Promise<DrawResultResponse> {
  return db.$transaction(async (tx) => {
    // 차감을 먼저, 조건부로 — 읽고 비교한 뒤 쓰면 연속 탭 두 요청이 같은 잔액을 보고 둘 다 통과해
    // 씨앗이 음수가 될 수 있다. 조건부 UPDATE는 행을 잠가 두 번째 요청이 줄어든 잔액으로 다시 판단한다.
    const charged = await tx.user.updateMany({
      where: { id: userId, mochiSeeds: { gte: DRAW_COST } },
      data: { mochiSeeds: { decrement: DRAW_COST } },
    });
    if (charged.count === 0) {
      throw new AppError("VALIDATION", "씨앗이 조금 더 모이면 뽑을 수 있어요 🌱", 400);
    }
    const user = await tx.user.findUniqueOrThrow({
      where: { id: userId },
      select: { mochiSeeds: true, drawPity: true, seasonDrawKey: true, seasonDrawMisses: true },
    });

    const now = Date.now();
    const activeIds = [...inSeasonCardIds(now)];
    const [entries, seasonal] = activeIds.length > 0
      ? await Promise.all([
          tx.collectionEntry.findMany({
            where: { userId, type: "mochi", refId: { in: activeIds } },
            select: { refId: true },
          }),
          tx.mochiCard.findMany({
            where: { rarity: "seasonal", id: { in: activeIds } },
            select: { id: true },
          }),
        ])
      : [[], []];
    const seasonDraw = resolveSeasonalDraw({
      now,
      owned: new Set(entries.map((e) => e.refId)),
      available: new Set(seasonal.map((c) => c.id)),
      previous: { key: user.seasonDrawKey, misses: user.seasonDrawMisses },
      rand: Math.random(),
      randPick: Math.random(),
    });

    let card;
    let pity = user.drawPity; // 시즌 카드는 에픽 보장 카운트를 건드리지 않는다
    if (seasonDraw.id) {
      card = await tx.mochiCard.findUnique({ where: { id: seasonDraw.id } });
    } else {
      const rarity = rollRarity(Math.random(), isPityReady(user.drawPity));
      const pool = await tx.mochiCard.findMany({ where: { rarity } });
      card = pool[pickIndex(pool.length, Math.random())];
      pity = nextPity(user.drawPity, rarity);
    }
    if (!card) {
      // 해당 등급 카드가 없을 때 크래시 대신 부드러운 안내(트랜잭션 롤백이라 씨앗은 그대로).
      throw new AppError("INTERNAL", "지금은 뽑을 카드가 없어요. 잠시 후 다시 해볼까요?", 500);
    }

    const existing = await tx.collectionEntry.findUnique({
      where: { userId_type_refId: { userId, type: "mochi", refId: card.id } },
    });
    const isNew = !existing;
    let refund = 0;
    let count = 1;
    if (existing) {
      const updated = await tx.collectionEntry.update({
        where: { id: existing.id },
        data: { count: { increment: 1 } },
      });
      count = updated.count;
      refund = DUPE_REFUND; // 중복은 낭비가 아니라 진행(씨앗 환급)
    } else {
      await tx.collectionEntry.create({
        data: { userId, type: "mochi", refId: card.id, rarity: card.rarity },
      });
    }

    const seedsLeft = user.mochiSeeds + refund; // 이미 차감된 잔액
    await tx.user.update({
      where: { id: userId },
      data: {
        mochiSeeds: seedsLeft,
        drawPity: pity,
        seasonDrawKey: seasonDraw.key,
        seasonDrawMisses: seasonDraw.misses,
      },
    });

    return {
      card: toMochiCard(card, { count, acquiredAt: existing?.acquiredAt ?? new Date() }),
      isNew,
      refund,
      seedsLeft,
    };
  });
}
