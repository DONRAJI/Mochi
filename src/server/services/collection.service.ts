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
import { cardSeasonAt } from "@/features/collection/cardSeason";
import type {
  MochiCardResponse,
  MochiCollectionResponse,
  DrawResultResponse,
  DrawPool,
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
  const season = cardSeasonAt();
  const regularCards = cards.filter((card) => card.rarity !== "seasonal");
  const seasonalCards = cards.filter((card) => card.rarity === "seasonal");
  const hasActiveCards = seasonalCards.some((card) => season?.cardIds.includes(card.id));
  const list = regularCards.map((card) => toMochiCard(card, owned.get(card.id) ?? null));
  return {
    seeds: user?.mochiSeeds ?? 0,
    drawCost: DRAW_COST,
    total: regularCards.length,
    acquired: list.filter((c) => c.acquired).length,
    cards: list,
    seasonalCards: seasonalCards
      .filter((card) => owned.has(card.id) || season?.cardIds.includes(card.id))
      .map((card) => toMochiCard(card, owned.get(card.id) ?? null)),
    activeSeason: season && hasActiveCards ? { id: season.id, label: season.label } : null,
  };
}

/**
 * 뽑기 1회 (PRD 12.3~12.4) — 씨앗 차감 → 등급 가중랜덤(+10회 보장) → 카드 → 중복이면 환급+친밀도↑.
 * 한 트랜잭션으로 재화·pity·획득을 원자적으로.
 */
export async function drawMochiCard(
  userId: string,
  drawPool: DrawPool = "standard",
): Promise<DrawResultResponse> {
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
      select: { mochiSeeds: true, drawPity: true },
    });

    const season = drawPool === "standard" ? null : cardSeasonAt();
    const rarity =
      drawPool === "standard" ? rollRarity(Math.random(), isPityReady(user.drawPity)) : "seasonal";
    const pool = await tx.mochiCard.findMany({
      where:
        rarity === "seasonal"
          ? { rarity, id: { in: season?.id === drawPool ? season.cardIds : [] } }
          : { rarity },
    });
    const card = pool[pickIndex(pool.length, Math.random())];
    if (!card) {
      // 트랜잭션이 롤백되어 기간이 끝났거나 카드가 없으면 씨앗이 차감되지 않는다.
      if (rarity === "seasonal") {
        throw new AppError("SEASON_UNAVAILABLE", "지금 만날 수 있는 시즌 카드가 없어요.", 409);
      }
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
        drawPity: rarity === "seasonal" ? user.drawPity : nextPity(user.drawPity, rarity),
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
