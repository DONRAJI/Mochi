"use client";

import { useRef, useState } from "react";
import { Skeleton } from "@/components/ui/Skeleton";
import { cn } from "@/lib/utils";
import { kstDayKey, kstHour } from "@/lib/kst";
import { useMealCombos, useMarkMealsEaten } from "../hooks/useRecord";
import { usePlanWeek, useAddPlans } from "@/features/recommend/hooks/usePlan";
import { estimateSlot, SLOT_LABEL } from "../slot";
import type { MealCombo } from "../frequent";
import type { MealSlot } from "../types";

const PLAN_SLOTS: MealSlot[] = ["breakfast", "lunch", "dinner"];

/** 계획에 담을 끼니 기본값 — 지금 시간대의 끼니. 밤늦게(간식 시간)는 새벽이면 아침, 아니면 저녁. */
function defaultPlanSlot(now: Date): MealSlot {
  const slot = estimateSlot(now);
  if (slot !== "snack") return slot;
  return kstHour(now.getTime()) < 4 ? "breakfast" : "dinner";
}

/** 한 번의 저장 동작마다 새 키 — 실패 후 다시 누를 땐 같은 키를 다시 보낸다(서버가 한 번만 처리). */
function newRequestKey(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

/**
 * 조합 옆 한마디 — 아는 사실만. 지난번에 든든했으면 그걸 먼저 알려준다(돌려주기, PRD 13.5-3).
 * 허전·적당은 따로 적지 않는다 — 덜 먹은 걸 평가하는 말처럼 읽히지 않게(PRD 13.4).
 */
function comboNote(combo: MealCombo): string {
  const times = combo.count >= 2 ? `${combo.count}번 먹었어요` : null;
  if (combo.feeling === "full") return times ? `든든했어요 · ${combo.count}번` : "지난번에 든든했어요";
  return times ?? "최근에 먹었어요";
}

function comboLabel(combo: MealCombo): string {
  return combo.items.map((i) => i.title).join(" + ");
}

/**
 * 🍽️ 다시 먹을 한 끼 (홈 '다음 한 끼', PRD 13.5-2).
 *
 * 지난 기록을 끼니 단위 조합으로 묶어 최근 것부터 보여준다 — 즉석밥·달걀·김을 따로 남겼어도 한 줄.
 * 누르면 [지금 먹었어요](한 끼로 한 번에 기록) / [오늘 계획에 담기] 중 하나. 새로 입력할 것은 없다.
 * 아는 사실만 쓴다: 같은 조합을 여러 번 먹었으면 "N번 먹었어요", 아니면 "최근에 먹었어요".
 * 지난번에 든든했다고 남긴 조합은 맨 앞으로 오고 "든든했어요"가 붙는다(PRD 13.5-3).
 * 기록이 없는 사람에겐 그리지 않는다(빈 자리를 만들지 않는다 — 오늘의 제안이 그 자리를 맡는다).
 */
export function AgainChips() {
  const { data, isPending } = useMealCombos();
  const { data: plans } = usePlanWeek();
  const markMeals = useMarkMealsEaten();
  const addPlans = useAddPlans();
  const [openKey, setOpenKey] = useState<string | null>(null);
  const [planSlot, setPlanSlot] = useState<MealSlot>("lunch");
  const [today, setToday] = useState("");
  const [done, setDone] = useState<{ key: string; text: string } | null>(null);
  const [failed, setFailed] = useState(false);
  // 지금 먹었어요의 요청 키 — 조합마다 하나, 성공할 때까지 유지한다(응답을 못 받고 접었다 다시 펼쳐도
  // 같은 키라 서버가 한 번만 처리). 성공하면 버린다 — 다음 저장은 새 키.
  const requestKey = useRef<{ combo: string; key: string } | null>(null);

  if (isPending) return <Skeleton className="h-16 w-full" />;
  if (!data || data.length === 0) return null;

  function toggle(combo: MealCombo) {
    setFailed(false);
    if (openKey === combo.key) {
      setOpenKey(null);
      return;
    }
    const now = new Date(); // 날짜·끼니는 누른 순간에 정한다(렌더 중 날짜 계산 금지 — 정적 프리렌더)
    setOpenKey(combo.key);
    setPlanSlot(defaultPlanSlot(now));
    setToday(kstDayKey(now.getTime()));
  }

  function finish(key: string, text: string) {
    setOpenKey(null);
    if (requestKey.current?.combo === key) requestKey.current = null;
    setDone({ key, text });
    setTimeout(() => setDone((d) => (d?.key === key ? null : d)), 2500);
  }

  function eatNow(combo: MealCombo) {
    if (markMeals.isPending) return;
    if (requestKey.current?.combo !== combo.key) {
      requestKey.current = { combo: combo.key, key: newRequestKey() };
    }
    setFailed(false);
    markMeals.mutate(
      {
        requestKey: requestKey.current.key,
        slot: estimateSlot(new Date()),
        items: combo.items.map((i) => (i.refId ? { mode: i.mode, refId: i.refId } : { mode: i.mode, title: i.title })),
      },
      {
        onSuccess: () => finish(combo.key, "기록했어요 ✓"),
        onError: () => setFailed(true), // 같은 키로 다시 누르면 서버가 한 번만 처리한다
      },
    );
  }

  function planIt(combo: MealCombo) {
    if (addPlans.isPending || !today) return;
    setFailed(false);
    addPlans.mutate(
      {
        date: today,
        slot: planSlot,
        items: combo.items.map((i) => ({ mode: i.mode, refId: i.refId ?? undefined, title: i.title })),
      },
      {
        onSuccess: () => finish(combo.key, `오늘 ${SLOT_LABEL[planSlot]}에 담았어요 ✓`),
        onError: () => setFailed(true),
      },
    );
  }

  // 같은 끼니에 이미 담아둔 계획 — 담기 전에 한 끼로 합쳐진다는 걸 보여준다.
  const existing = (plans ?? []).filter((p) => p.date === today && p.slot === planSlot && !p.eaten);

  return (
    <section className="w-full">
      <p className="mb-2 text-sm text-cocoa-faint">다시 먹을 한 끼</p>
      <div className="flex flex-col gap-2">
        {data.map((combo) => {
          const open = openKey === combo.key;
          const n = combo.items.length;
          return (
            <div key={combo.key} className="rounded-mochi-sm bg-cream-50 shadow-mochi-press">
              <button
                type="button"
                onClick={() => toggle(combo)}
                aria-expanded={open}
                className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm transition-transform ease-jelly active:scale-[0.98]"
              >
                <span>🍽️</span>
                <span className="flex-1 text-cocoa">{comboLabel(combo)}</span>
                <span className="shrink-0 text-xs text-cocoa-faint">
                  {done?.key === combo.key ? done.text : comboNote(combo)}
                </span>
              </button>
              {open && (
                <div className="flex flex-col gap-2 border-t border-cream-200 px-3 py-2">
                  <button
                    type="button"
                    onClick={() => eatNow(combo)}
                    disabled={markMeals.isPending}
                    className="rounded-mochi-sm bg-mint px-3 py-2 text-sm text-cocoa transition-transform ease-jelly active:scale-95 disabled:opacity-60"
                  >
                    {markMeals.isPending ? "기록하는 중…" : n > 1 ? `지금 먹었어요 · ${n}개 한 번에` : "지금 먹었어요"}
                  </button>
                  <div className="flex items-center gap-1.5">
                    {PLAN_SLOTS.map((slot) => (
                      <button
                        key={slot}
                        type="button"
                        onClick={() => setPlanSlot(slot)}
                        className={cn(
                          "rounded-mochi-sm px-2 py-0.5 text-xs transition-transform ease-jelly active:scale-90",
                          planSlot === slot ? "bg-lavender text-cocoa" : "bg-cream-100 text-cocoa-soft",
                        )}
                      >
                        {SLOT_LABEL[slot]}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => planIt(combo)}
                    disabled={addPlans.isPending}
                    className="rounded-mochi-sm bg-lavender-soft px-3 py-2 text-sm text-cocoa transition-transform ease-jelly active:scale-95 disabled:opacity-60"
                  >
                    {addPlans.isPending
                      ? "담는 중…"
                      : existing.length > 0
                        ? `오늘 ${SLOT_LABEL[planSlot]} 계획에 ${n}개 추가`
                        : `오늘 ${SLOT_LABEL[planSlot]} 계획에 담기`}
                  </button>
                  {existing.length > 0 && (
                    <p className="text-xs text-cocoa-faint">
                      {existing.map((p) => p.title).join(" + ")}와 한 끼로 묶여요
                    </p>
                  )}
                  {failed && <p className="text-xs text-cocoa-soft">잠깐 안 됐어요. 다시 눌러 볼까요?</p>}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
