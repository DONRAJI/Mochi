import { describe, expect, it } from "vitest";
import { placeTableCard, readTable, toggleTableCard } from "./mochiTable";

describe("나의 식탁", () => {
  it("모은 카드만 복원하고 중복되거나 손상된 데이터는 비운다", () => {
    expect(readTable('["ramen","missing","ramen"]', new Set(["ramen"])))
      .toEqual(["ramen", null, null, null]);
    expect(readTable("{", new Set())).toEqual([null, null, null, null]);
  });
  it("이미 놓인 카드를 옮길 때 상대 모찌와 자리를 바꾼다", () => {
    expect(placeTableCard(["ramen", "apple", null, null], 0, "apple"))
      .toEqual(["apple", "ramen", null, null]);
    expect(placeTableCard(["ramen", "apple", null, null], 3, "ramen"))
      .toEqual([null, "apple", null, "ramen"]);
  });
  it("한 장씩 빈 자리에 넣고 최대 네 장까지 선택한다", () => {
    const seats = ["apple", "ramen", "milk", null];
    const full = toggleTableCard(seats, "hot-cocoa");
    expect(full).toEqual(["apple", "ramen", "milk", "hot-cocoa"]);
    expect(toggleTableCard(full, "egg")).toEqual(full);
    expect(toggleTableCard(full, "ramen")).toEqual(["apple", null, "milk", "hot-cocoa"]);
  });
});
