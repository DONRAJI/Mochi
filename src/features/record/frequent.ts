/**
 * '다시 먹을 한 끼' (순수) — 지난 기록을 **끼니 단위 조합**으로 묶는다(PRD 13.5-2).
 *
 * 왜: 예전엔 음식 하나씩 세서(자주 먹은 것 3개), 즉석밥·달걀·김을 따로 남긴 사람에겐 칩이 셋으로 갈라져
 * 다시 담으려면 세 번 눌러야 했다. 같은 날·같은 끼니에 남긴 것을 한 끼로 묶어 한 번에 다시 담게 한다.
 * 새로 입력할 것은 없다 — 이미 남긴 기록에서 꺼낸다.
 *
 * - 한 끼 = 같은 날(한국 날짜) + 같은 끼니(아침·점심·저녁). 간식은 '한 끼'가 아니라 뺀다.
 * - 항목은 카탈로그면 (모드, refId), 직접 입력·음식 사전이면 이름(공백·대소문자 무시)으로 같은 것을 가린다.
 * - 같은 조합 = 항목 집합이 같은 끼니. 횟수는 음식 기록 수가 아니라 **그 조합을 먹은 끼니 수**.
 * - 정렬은 최근에 먹은 조합부터(지난번 먹은 한 끼를 찾는 게 목적이라). 사진만 있는 기록(이름 없음)은 뺀다.
 * - 돌려주기(PRD 13.5-3): 한 끼의 반응(든든·적당·허전)은 그 끼니에서 가장 최근에 남긴 반응. 조합의 반응은
 *   반응을 남긴 가장 최근 끼니의 것. **지난번에 든든했던 조합을 먼저**, 나머지는 최근 순.
 *   허전·적당은 뒤로 밀지 않는다 — 적게 먹은 걸 벌하거나 칭찬하는 순서가 되지 않게(PRD 13.4).
 */
import { searchKeyOf } from "./foodDict";
import { kstDayKey } from "@/lib/kst";
import { estimateSlot } from "./slot";
import { MAX_MEAL_ITEMS, type MealFeeling, type MealSlot } from "./types";
import type { MealMode } from "@/features/recommend/types";

export interface ComboSource {
  mode: string;
  refId: string | null;
  /** 카탈로그 항목이면 서버가 해석해 넣은 이름, 직접 입력이면 저장된 이름 */
  title: string | null;
  slot: string | null;
  eatenAt: string; // ISO
  feeling?: string | null;
}

export interface MealComboItem {
  mode: MealMode;
  refId: string | null;
  title: string;
}

export interface MealCombo {
  /** 화면 key — 항목 집합 */
  key: string;
  /** 가장 최근에 먹은 끼니의 항목들(먹은 순서) */
  items: MealComboItem[];
  /** 이 조합을 먹은 끼니 수 */
  count: number;
  lastEatenAt: string; // ISO
  /** 반응을 남긴 가장 최근 끼니의 반응 — 없으면 null */
  feeling: MealFeeling | null;
}

const FEELINGS = new Set(["full", "okay", "light"]);

const MODES = new Set(["cook", "eatout", "convenience"]);

function itemKey(mode: MealMode, refId: string | null, title: string): string {
  return refId ? `${mode}:${refId}` : `name:${searchKeyOf(title)}`;
}

export function rankRecentCombos(rows: ComboSource[], limit = 3): MealCombo[] {
  // 1) 기록 → 끼니
  const meals = new Map<
    string,
    { at: number; items: Map<string, MealComboItem & { at: number }>; feeling: MealFeeling | null; feelingAt: number }
  >();
  for (const row of rows) {
    const title = row.title?.trim();
    if (!title || !MODES.has(row.mode)) continue;
    const at = new Date(row.eatenAt).getTime();
    const slot = (row.slot as MealSlot | null) ?? estimateSlot(new Date(at));
    if (slot === "snack") continue;
    const mealKey = `${kstDayKey(at)}:${slot}`;
    const meal = meals.get(mealKey) ?? { at, items: new Map(), feeling: null, feelingAt: -1 };
    meal.at = Math.max(meal.at, at);
    if (row.feeling && FEELINGS.has(row.feeling) && at > meal.feelingAt) {
      meal.feeling = row.feeling as MealFeeling;
      meal.feelingAt = at;
    }
    const mode = row.mode as MealMode;
    const key = itemKey(mode, row.refId, title);
    const found = meal.items.get(key);
    if (!found) meal.items.set(key, { mode, refId: row.refId, title, at });
    else if (at > found.at) Object.assign(found, { title, at }); // 같은 끼니에 두 번 — 최근 표기
    meals.set(mealKey, meal);
  }

  // 2) 끼니 → 조합
  const combos = new Map<
    string,
    { at: number; items: MealComboItem[]; count: number; feeling: MealFeeling | null; feelingAt: number }
  >();
  for (const meal of meals.values()) {
    const keys = [...meal.items.keys()].sort();
    const comboKey = keys.join("|");
    const items = [...meal.items.values()]
      .sort((a, b) => a.at - b.at)
      .slice(0, MAX_MEAL_ITEMS)
      .map(({ mode, refId, title }) => ({ mode, refId, title }));
    const combo = combos.get(comboKey);
    const feelingAt = meal.feeling ? meal.at : -1;
    if (!combo) combos.set(comboKey, { at: meal.at, items, count: 1, feeling: meal.feeling, feelingAt });
    else {
      combo.count += 1;
      if (meal.at > combo.at) Object.assign(combo, { at: meal.at, items });
      if (feelingAt > combo.feelingAt) Object.assign(combo, { feeling: meal.feeling, feelingAt });
    }
  }

  const full = (c: { feeling: MealFeeling | null }) => (c.feeling === "full" ? 0 : 1);
  return [...combos.entries()]
    .sort(([, a], [, b]) => full(a) - full(b) || b.at - a.at)
    .slice(0, limit)
    .map(([key, c]) => ({
      key,
      items: c.items,
      count: c.count,
      lastEatenAt: new Date(c.at).toISOString(),
      feeling: c.feeling,
    }));
}
