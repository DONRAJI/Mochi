import type { MochiState } from "@/types/mochi";
import { kstDayKey } from "@/lib/kst";

/**
 * 시즌 모찌 (순수) — 날짜만 보고 모찌 그림을 시즌 옷으로 바꾼다(크리스마스 산타모자, 새해·설 한복).
 *
 * 왜 자동인가: 설정을 늘리지 않는다(사용자 부담). 기간이 지나면 저절로 기본 모찌로 돌아온다.
 * 왜 포즈별 전체 그림인가: 포즈마다 머리 위치·기울기가 달라 모자만 덧씌우면 어긋나고(sleepy는 엎드림),
 * 한복은 몸 전체를 감싸서 덧씌우기가 불가능하다. 그래서 시즌별로 포즈 그림을 통째로 바꾼다.
 *
 * 그림이 없는 포즈는 기본 그림을 쓴다 — 4장이 다 준비되지 않아도 있는 것부터 켤 수 있다.
 * 기간은 KST 달력 기준(lib/kst) — 서버·기기 시간대와 무관하게 한국 날짜로 바뀐다.
 */

export type MochiSeason = "christmas" | "newyear";

/**
 * 시즌별 상태와 그림 파일명. 파일: public/mochi/seasons/<season>/<sprite>.png
 * 새해·설에는 졸림 상태에서 세배하는 모찌를 보여준다.
 */
export const SEASON_SPRITES: Readonly<Record<MochiSeason, Partial<Record<MochiState, string>>>> = {
  christmas: { idle: "idle", happy: "happy", sleepy: "sleepy", cheer: "cheer" },
  newyear: { idle: "idle", happy: "happy", sleepy: "bow", cheer: "cheer" },
};

/**
 * 설날(음력 1월 1일)의 양력 날짜 — 해마다 달라서 표로 둔다. 출처: 우주항공청 월력요항.
 * ⚠️ 해가 바뀌기 전에 다음 해 설날을 추가할 것(없으면 그해 설 한복은 안 켜지고 1/1~1/3만 켜진다).
 */
export const SEOLLAL_DATES: Readonly<Record<number, string>> = {
  2027: "02-07",
};

/** 크리스마스: 12/1 ~ 12/26 */
const CHRISTMAS = { from: "12-01", to: "12-26" } as const;
/** 새해: 1/1 ~ 1/3 */
const NEW_YEAR = { from: "01-01", to: "01-03" } as const;
/** 설: 설 전날 ~ 설 다음다음 날(연휴 + 대체공휴일 무렵) */
const SEOLLAL_BEFORE_DAYS = 1;
const SEOLLAL_AFTER_DAYS = 2;

const DAY_MS = 86_400_000;

/** "MM-DD"를 더하거나 빼기 — 같은 해 안에서만 쓴다(설은 1~2월이라 해를 넘지 않는다). */
function shiftMonthDay(year: number, monthDay: string, days: number): string {
  const [m, d] = monthDay.split("-").map(Number);
  return new Date(Date.UTC(year, m - 1, d) + days * DAY_MS).toISOString().slice(5, 10);
}

/** 그 시각(KST)의 시즌. 시즌이 아니면 null. */
export function seasonAt(ms = Date.now()): MochiSeason | null {
  const key = kstDayKey(ms); // "YYYY-MM-DD"
  const year = Number(key.slice(0, 4));
  const md = key.slice(5);

  if (md >= CHRISTMAS.from && md <= CHRISTMAS.to) return "christmas";
  if (md >= NEW_YEAR.from && md <= NEW_YEAR.to) return "newyear";

  const seollal = SEOLLAL_DATES[year];
  if (seollal) {
    const from = shiftMonthDay(year, seollal, -SEOLLAL_BEFORE_DAYS);
    const to = shiftMonthDay(year, seollal, SEOLLAL_AFTER_DAYS);
    if (md >= from && md <= to) return "newyear";
  }
  return null;
}

/** 모찌 그림 경로 — 시즌이고 그 포즈 그림이 있으면 시즌 그림, 아니면 기본 그림. */
export function mochiSpriteSrc(state: MochiState, ms = Date.now()): string {
  const season = seasonAt(ms);
  const sprite = season && SEASON_SPRITES[season][state];
  if (sprite) {
    return `/mochi/seasons/${season}/${sprite}.png`;
  }
  return `/mochi/${state}.png`;
}
