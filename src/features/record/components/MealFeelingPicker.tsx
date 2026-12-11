"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";
import { useSetMealFeeling } from "../hooks/useRecord";
import { MEAL_FEELINGS, MEAL_FEELING_LABEL, type MealFeeling } from "../types";

/**
 * 먹고 나서 한 탭(선택, PRD 13.5-3) — "어땠어요?" 든든·적당·허전.
 * 다음에 '다시 먹을 한 끼'를 고를 때 쓴다. 씨앗·칭찬과 무관(PRD 13.4).
 *
 * 기록이 끝나는 화면마다(하단 기록 알림, 레시피 상세의 완료 화면) 같은 걸 쓴다.
 * 저장 중에는 버튼을 잠근다 — 두 요청이 거꾸로 도착하면 화면에 보이는 반응과 저장된 반응이
 * 어긋날 수 있어서(서버는 마지막에 도착한 값을 쓴다). 실패하면 고른 표시를 되돌린다.
 */
export function MealFeelingPicker({ recordIds, className }: { recordIds: string[]; className?: string }) {
  const setFeeling = useSetMealFeeling();
  const [picked, setPicked] = useState<MealFeeling | null>(null);
  const saving = setFeeling.isPending;

  function choose(feeling: MealFeeling) {
    if (saving || feeling === picked) return;
    const before = picked;
    setPicked(feeling);
    setFeeling.mutate({ recordIds, feeling }, { onError: () => setPicked(before) });
  }

  return (
    <div className={cn("flex items-center gap-1.5", className)}>
      <span className="mr-0.5 text-xs text-cocoa-soft">{picked ? "기억해 둘게요" : "어땠어요?"}</span>
      {MEAL_FEELINGS.map((feeling) => (
        <button
          key={feeling}
          type="button"
          aria-pressed={picked === feeling}
          disabled={saving}
          onClick={() => choose(feeling)}
          className={cn(
            "rounded-mochi-sm px-2.5 py-1 text-xs transition-transform ease-jelly active:scale-90 disabled:opacity-60",
            picked === feeling ? "bg-mint text-cocoa" : "bg-cream-100 text-cocoa-soft",
          )}
        >
          {MEAL_FEELING_LABEL[feeling]}
        </button>
      ))}
    </div>
  );
}
