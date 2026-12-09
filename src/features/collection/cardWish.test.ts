import { describe, expect, it } from "vitest";
import { drawableWishCards, filterWishCards } from "./cardWish";
import type { MochiCardResponse } from "./types";

function card(id: string, rarity = "common", acquired = false): MochiCardResponse {
  return { id, rarity, acquired, name: id, imageUrl: "", flavor: "", count: 0, acquiredAt: null };
}

function seasonal(c: MochiCardResponse, inSeason: boolean) {
  return { ...c, inSeason };
}

describe("만나보고 싶은 모찌", () => {
  const apple = card("apple");
  const ramen = card("ramen", "legendary");
  const tofu = card("tofu");
  const cocoa = card("hot-cocoa", "seasonal");
  const cookie = card("gingerbread", "seasonal", true);

  it("지금 뽑을 수 있는 시즌과 상시 미획득 카드를 전부 보여준다", () => {
    const candidates = drawableWishCards({
      cards: [tofu, ramen, apple],
      seasonalCards: [seasonal(cookie, true), seasonal(cocoa, true)],
    });
    expect(filterWishCards(candidates, "all", "")).toEqual([seasonal(cocoa, true), tofu, ramen, apple]);
  });

  it("시즌이 지나거나 이미 얻은 카드는 찜 후보에서 제외한다", () => {
    const candidates = drawableWishCards({
      cards: [card("apple", "common", true), tofu],
      seasonalCards: [seasonal(cookie, false), seasonal(cocoa, false)],
    });
    expect(candidates).toEqual([tofu]);
  });

  it("등급과 공백을 무시한 이름 검색을 함께 적용한다", () => {
    const bento = { ...card("bento", "legendary"), name: "도시락 모찌" };
    expect(filterWishCards([cocoa, apple, ramen, tofu, bento], "legendary", "")).toEqual([ramen, bento]);
    expect(filterWishCards([cocoa, apple, ramen, tofu, bento], "legendary", "도시락모찌")).toEqual([bento]);
    expect(filterWishCards([cocoa, apple, ramen, tofu, bento], "seasonal", "도시락모찌")).toEqual([]);
  });
});
