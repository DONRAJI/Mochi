import type { MochiCardResponse, MochiCollectionResponse } from "./types";

const FEATURED_STANDARD = ["apple", "ramen", "bento"];

type Catalog = Pick<MochiCollectionResponse, "cards" | "seasonalCards" | "activeSeason">;

/** 소장한 카드와 시즌이 지난 카드는 다음 뽑기 후보에서 뺀다. */
export function drawableWishCards(catalog: Catalog): MochiCardResponse[] {
  return [
    ...(catalog.activeSeason ? catalog.seasonalCards : []),
    ...catalog.cards,
  ].filter((card) => !card.acquired);
}

export function featuredWishCards(candidates: MochiCardResponse[], wishId: string | null) {
  const ordered = new Set([
    ...candidates.filter((card) => card.rarity === "seasonal").map((card) => card.id),
    ...FEATURED_STANDARD,
    ...candidates.map((card) => card.id),
  ]);
  const byId = new Map(candidates.map((card) => [card.id, card]));
  const featured = [...ordered].flatMap((id) => byId.get(id) ?? []).slice(0, 3);
  const wish = wishId ? byId.get(wishId) : undefined;
  if (wish && !featured.includes(wish)) featured[featured.length - 1] = wish;
  return featured;
}
