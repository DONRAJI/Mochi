import { kstDayKey } from "@/lib/kst";
import { pickIndex } from "./gacha";

/**
 * 시즌 카드 (순수) — 시즌 기간엔 **일반 뽑기에 '시즌' 등급이 섞인다.** 버튼을 따로 두지 않는다.
 *
 * 왜 섞나(2026-12-08): 시즌마다 카드가 두세 장뿐이라 '시즌 전용 뽑기'는 두세 번이면 끝나고, 그 뒤엔
 * 중복만 나오는 버튼이 남는다. 매번 어느 쪽을 뽑을지 고르게 하는 것도 부담이다.
 *
 * 왜 보장까지 두나: 확률만 섞으면 시즌 동안 10번쯤 뽑는 라이트 사용자 절반 이상이 다 못 모은 채
 * 시즌이 끝난다(20%만으로 2장 다 모을 확률 41%). 놓쳤다는 아쉬움은 압박이라 불변 #1과 부딪힌다.
 * 그래서 ① 아직 없는 카드부터 ② 다섯 번에 한 번은 반드시 ③ 다 모으면 더는 섞지 않는다(중복 낭비 없음).
 * 시즌은 매년 돌아오고, 모은 카드는 시즌이 지나도 도감에 남는다.
 */

export interface CardSeason {
  id: string;
  label: string;
  cardIds: readonly string[];
  /** "MM-DD" — to가 from보다 앞이면 해를 넘긴다(12월~2월). */
  from: string;
  to: string;
}

/** 기간이 겹쳐도 된다 — 12월엔 크리스마스와 겨울 간식이 함께 나온다. */
export const CARD_SEASONS: readonly CardSeason[] = [
  {
    id: "christmas",
    label: "크리스마스",
    cardIds: ["gingerbread", "hot-cocoa"],
    from: "12-01",
    to: "12-26",
  },
  {
    id: "winter",
    label: "겨울 간식",
    cardIds: ["bungeoppang", "hotteok"],
    from: "12-01",
    to: "02-29",
  },
];

/** 시즌 기간엔 뽑기의 이만큼이 시즌 등급(나머지 등급은 비율대로 줄어든다). */
export const SEASON_RATE = 0.2;
/** 아직 못 만난 시즌 카드가 있으면 이 횟수마다 한 번은 반드시 시즌 카드. */
export const SEASON_GUARANTEE_EVERY = 5;

function inWindow(md: string, from: string, to: string): boolean {
  return from <= to ? md >= from && md <= to : md >= from || md <= to;
}

/** 그 시각(KST)에 열려 있는 시즌들. */
export function activeCardSeasons(now = Date.now()): CardSeason[] {
  const md = kstDayKey(now).slice(5);
  return CARD_SEASONS.filter((s) => inWindow(md, s.from, s.to));
}

/** 시즌이 끝나기까지 남은 날 — 먼저 끝나는 시즌 카드를 먼저 준다. */
export function daysUntilSeasonEnds(season: CardSeason, now = Date.now()): number {
  const key = kstDayKey(now);
  const year = Number(key.slice(0, 4));
  const today = Date.UTC(year, Number(key.slice(5, 7)) - 1, Number(key.slice(8, 10)));
  const [m, d] = season.to.split("-").map(Number);
  let end = Date.UTC(year, m - 1, d);
  if (end < today) end = Date.UTC(year + 1, m - 1, d);
  return Math.round((end - today) / 86_400_000);
}

/** 지금 뽑기에서 나올 수 있는 시즌 카드 id (시즌 기간 안). */
export function inSeasonCardIds(now = Date.now()): Set<string> {
  return new Set(activeCardSeasons(now).flatMap((s) => s.cardIds));
}

/**
 * 이번 뽑기를 시즌 카드로 할지 — 하면 카드 id, 아니면 null(평소 등급 뽑기).
 * @param available DB에 있는 시즌 카드 id(마이그레이션 전이면 비어 있어 평소대로 뽑는다)
 * @param totalDraws 이번 뽑기 전까지 뽑은 총횟수 — 다섯 번째마다 보장
 */
export function pickSeasonalCard(o: {
  now?: number;
  owned: ReadonlySet<string>;
  available: ReadonlySet<string>;
  totalDraws: number;
  rand: number;
  randPick: number;
}): string | null {
  const groups = activeCardSeasons(o.now)
    .sort((a, b) => daysUntilSeasonEnds(a, o.now) - daysUntilSeasonEnds(b, o.now))
    .map((s) => s.cardIds.filter((id) => o.available.has(id) && !o.owned.has(id)))
    .filter((ids) => ids.length > 0);
  if (groups.length === 0) return null; // 시즌이 아니거나 다 모았다 — 평소 뽑기

  const guaranteed = (o.totalDraws + 1) % SEASON_GUARANTEE_EVERY === 0;
  if (!guaranteed && o.rand >= SEASON_RATE) return null;
  const first = groups[0];
  return first[pickIndex(first.length, o.randPick)];
}
