export const TABLE_PERFORMANCES = {
  apple: { durationMs: 3800, label: "걸어가며 사과를 던져 받는 모찌" },
  "hot-cocoa": { durationMs: 4100, label: "핫초코에 담갔다가 놀라서 빼꼼 올라온 모찌" },
  ramen: {
    label: "라멘을 후루룩 먹고 볼에 면 한 가닥이 붙은 모찌",
    atlas: "/mochi/table/ramen-slurp.webp",
    poster: "/mochi/table/ramen-cheek.webp",
    frameMs: [600, 560, 750, 550, 1000, 940],
  },
  hotteok: {
    label: "호떡을 두 손으로 갈라 꿀을 맛보는 모찌",
    atlas: "/mochi/table/hotteok-taste.webp",
    poster: "/mochi/table/hotteok-honey.webp",
    frameMs: [640, 540, 620, 1060, 600, 940],
  },
} as const;

export type TablePerformer = keyof typeof TABLE_PERFORMANCES;
export type TableScene = Extract<typeof TABLE_PERFORMANCES[TablePerformer], { atlas: string }>;

export function hasTablePerformance(id: string): id is TablePerformer {
  return Object.hasOwn(TABLE_PERFORMANCES, id);
}
