import { afterEach, describe, expect, it, vi } from "vitest";
import { drawMochiCard } from "./collection.service";

const tx = vi.hoisted(() => ({
  user: { updateMany: vi.fn(), findUniqueOrThrow: vi.fn(), update: vi.fn() },
  collectionEntry: { findMany: vi.fn(), findUnique: vi.fn(), create: vi.fn() },
  mochiCard: { findMany: vi.fn(), findUnique: vi.fn() },
}));

vi.mock("@/server/db", () => ({
  db: { $transaction: (draw: (client: typeof tx) => unknown) => draw(tx) },
}));

describe("seasonal and standard draw guarantees", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.resetAllMocks();
  });

  it("uses the seasonal guarantee first and preserves the next epic-or-higher draw", async () => {
    vi.spyOn(Date, "now").mockReturnValue(Date.parse("2026-12-10T12:00:00+09:00"));
    vi.spyOn(Math, "random")
      .mockReturnValueOnce(0.95)
      .mockReturnValueOnce(0)
      .mockReturnValueOnce(0.95)
      .mockReturnValueOnce(0)
      .mockReturnValueOnce(0.5)
      .mockReturnValue(0);
    const christmas = { id: "gingerbread", rarity: "seasonal", name: "쿠키", imageUrl: "", flavor: "" };
    const epic = { ...christmas, id: "salmon", rarity: "epic", name: "연어" };
    tx.user.updateMany.mockResolvedValue({ count: 1 });
    tx.user.findUniqueOrThrow
      .mockResolvedValueOnce({
        mochiSeeds: 10, drawPity: 9, seasonDrawKey: "2026-12-01", seasonDrawMisses: 4,
      })
      .mockResolvedValueOnce({
        mochiSeeds: 5, drawPity: 9, seasonDrawKey: "2026-12-01", seasonDrawMisses: 0,
      });
    tx.collectionEntry.findMany.mockResolvedValueOnce([]).mockResolvedValueOnce([{ refId: christmas.id }]);
    tx.collectionEntry.findUnique.mockResolvedValue(null);
    tx.mochiCard.findMany
      .mockResolvedValueOnce([{ id: christmas.id }])
      .mockResolvedValueOnce([{ id: christmas.id }, { id: "hot-cocoa" }])
      .mockResolvedValueOnce([epic]);
    tx.mochiCard.findUnique.mockResolvedValue(christmas);

    expect((await drawMochiCard("user-1")).card.id).toBe(christmas.id);
    expect(tx.user.update).toHaveBeenNthCalledWith(1, {
      where: { id: "user-1" },
      data: { mochiSeeds: 10, drawPity: 9, seasonDrawKey: "2026-12-01", seasonDrawMisses: 0 },
    });

    expect((await drawMochiCard("user-1")).card.id).toBe(epic.id);
    expect(tx.mochiCard.findMany).toHaveBeenNthCalledWith(3, { where: { rarity: "epic" } });
    expect(tx.user.update).toHaveBeenNthCalledWith(2, {
      where: { id: "user-1" },
      data: { mochiSeeds: 5, drawPity: 0, seasonDrawKey: "2026-12-01", seasonDrawMisses: 1 },
    });
  });
});
