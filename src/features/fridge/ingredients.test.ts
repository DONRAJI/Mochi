import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, it, expect } from "vitest";
import { emojiForIngredient, imageForIngredient } from "./ingredients";
import { createIngredientSchema } from "./types";

describe("fridge", () => {
  it("알려진 재료는 매핑된 이모지를 준다", () => {
    expect(emojiForIngredient("계란")).toBe("🥚");
    expect(emojiForIngredient("두부")).toBe("🧈");
  });

  it("모르는 재료는 기본 이모지", () => {
    expect(emojiForIngredient("불닭볶음면")).toBe("🥗");
  });

  it("그림으로 표시하는 재료 다섯 가지는 실제 에셋을 가리킨다", () => {
    const files = ["두부", "김치", "대파", "요거트", "연어"].map(imageForIngredient);
    expect(new Set(files).size).toBe(5);
    for (const file of files) {
      expect(file).toMatch(/^\/stickers\/ingredients\/.+\.webp$/);
      expect(existsSync(join(process.cwd(), "public", file!))).toBe(true);
    }
  });

  it("그림의 별칭과 손질된 이름을 찾고, 다른 재료는 이모지에 맡긴다", () => {
    expect(imageForIngredient("그릭 요거트")).toBe(imageForIngredient("요거트"));
    expect(imageForIngredient("냉동 연어")).toBe(imageForIngredient("연어"));
    expect(imageForIngredient("파")).toBe(imageForIngredient("대파"));
    expect(imageForIngredient("버터")).toBeUndefined();
    expect(imageForIngredient("김치찌개")).toBeUndefined();
  });

  it("createIngredientSchema는 빈 이름을 거부하고 정상 입력을 통과시킨다", () => {
    expect(createIngredientSchema.safeParse({ name: "", category: "채소" }).success).toBe(false);
    expect(createIngredientSchema.safeParse({ name: "감자", category: "채소" }).success).toBe(true);
  });
});
