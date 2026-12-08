import { kstDayKey } from "@/lib/kst";

const CHRISTMAS = {
  id: "christmas" as const,
  label: "크리스마스",
  cardIds: ["gingerbread", "hot-cocoa"],
};

const WINTER = {
  id: "winter" as const,
  label: "겨울 간식",
  cardIds: ["bungeoppang", "hotteok"],
};

export type CardSeasonId = typeof CHRISTMAS.id | typeof WINTER.id;

export function isCardSeasonId(value: string): value is CardSeasonId {
  return value === CHRISTMAS.id || value === WINTER.id;
}

/** 시즌 뽑기는 한국 날짜 기준으로 매년 돌아온다. */
export function cardSeasonAt(now = Date.now()) {
  const day = kstDayKey(now).slice(5);
  if (day >= "12-01" && day <= "12-26") return CHRISTMAS;
  if (day >= "12-27" || day < "03-01") return WINTER;
  return null;
}
