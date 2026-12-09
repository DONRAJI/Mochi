import type { MochiCardResponse, MochiCollectionResponse } from "./types";

type Catalog = Pick<MochiCollectionResponse, "cards" | "seasonalCards">;

/** 소장한 카드와 시즌이 지난 카드는 다음 뽑기 후보에서 뺀다. */
export function drawableWishCards(catalog: Catalog): MochiCardResponse[] {
  return [
    ...catalog.seasonalCards.filter((card) => card.inSeason),
    ...catalog.cards,
  ].filter((card) => !card.acquired);
}

export function filterWishCards(candidates: MochiCardResponse[], rarity: string, query: string) {
  const search = query.toLowerCase().replace(/\s/g, "");
  return candidates.filter((card) =>
    (rarity === "all" || rarity === card.rarity) &&
    card.name.toLowerCase().replace(/\s/g, "").includes(search),
  );
}
