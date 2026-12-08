import { describe, expect, it } from "vitest";
import { drawableWishCards, featuredWishCards } from "./cardWish";
import type { MochiCardResponse } from "./types";

function card(id: string, rarity = "common", acquired = false): MochiCardResponse {
  return { id, rarity, acquired, name: id, imageUrl: "", flavor: "", count: 0, acquiredAt: null };
}

describe("만나보고 싶은 모찌", () => {
  const apple = card("apple");
  const ramen = card("ramen", "legendary");
  const tofu = card("tofu");
  const cocoa = card("hot-cocoa", "seasonal");
  const cookie = card("gingerbread", "seasonal", true);

  it("지금 뽑을 수 있는 시즌 미획득 카드를 우선 미리보기로 보여준다", () => {
    const candidates = drawableWishCards({
      cards: [tofu, ramen, apple],
      seasonalCards: [cookie, cocoa],
      activeSeason: { id: "christmas", label: "크리스마스" },
    });
    expect(featuredWishCards(candidates, null)).toEqual([cocoa, apple, ramen]);
  });

  it("시즌이 지나거나 이미 얻은 카드는 찜 후보에서 제외한다", () => {
    const candidates = drawableWishCards({
      cards: [card("apple", "common", true), tofu],
      seasonalCards: [cookie, cocoa],
      activeSeason: null,
    });
    expect(featuredWishCards(candidates, cocoa.id)).toEqual([tofu]);
  });

  it("아직 뽑을 수 있는 찜 카드는 기본 추천이 달라져도 표시한다", () => {
    expect(featuredWishCards([cocoa, apple, ramen, tofu], tofu.id)).toEqual([cocoa, apple, tofu]);
  });
});
