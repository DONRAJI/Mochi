"use client";

import { useEffect, useState } from "react";
import { useMe } from "@/features/auth/hooks/useAuth";
import { useMochiStore } from "@/store/mochi";
import { cn } from "@/lib/utils";
import { RecordSeedProgress } from "./RecordSeedProgress";
import { useSetMealFeeling } from "../hooks/useRecord";
import { MEAL_FEELINGS, MEAL_FEELING_LABEL, type MealFeeling } from "../types";

const FEELING_EMOJI: Record<MealFeeling, string> = { full: "😋", okay: "🙂", light: "🫧" };

export function MealRecordNotice() {
  const notice = useMochiStore((state) => state.recordNotice);
  const dismiss = useMochiStore((state) => state.dismissRecordNotice);
  const { data: me } = useMe();
  const recordId = notice?.progress.recordId;
  const expiresAt = notice?.expiresAt;
  const setFeeling = useSetMealFeeling();
  // 이 알림(한 끼)에 고른 반응 — 새 기록 알림이 뜨면 비운다.
  const [picked, setPicked] = useState<{ recordId: string; feeling: MealFeeling } | null>(null);

  useEffect(() => {
    if (!recordId || expiresAt === undefined) return;
    const timer = window.setTimeout(() => dismiss(recordId), Math.max(0, expiresAt - Date.now()));
    return () => window.clearTimeout(timer);
  }, [recordId, expiresAt, dismiss]);

  if (!notice || notice.expiresAt <= Date.now() || (notice.accountId && notice.accountId !== me?.id)) {
    return null;
  }

  return (
    <aside
      aria-label="식사 기록 완료"
      className="fixed inset-x-5 bottom-24 z-40 mx-auto max-w-sm rounded-mochi bg-cream-50 px-4 py-3 shadow-mochi-lift"
    >
      <div className="flex items-center justify-between gap-2">
        <p className="font-display text-cocoa">잘 먹었어요!</p>
        <button
          type="button"
          aria-label="기록 알림 닫기"
          onClick={() => dismiss(notice.progress.recordId)}
          className="flex h-8 w-8 items-center justify-center rounded-full text-lg text-cocoa-soft"
        >
          ×
        </button>
      </div>
      {/* 먹고 나서 한 탭(선택, PRD 13.5-3) — 다음에 '다시 먹을 한 끼'를 고를 때 쓴다. 씨앗과 무관. */}
      <div className="mt-2 flex items-center gap-1.5">
        <span className="mr-0.5 text-xs text-cocoa-soft">
          {picked?.recordId === notice.progress.recordId ? "기억해 둘게요" : "어땠어요?"}
        </span>
        {MEAL_FEELINGS.map((feeling) => {
          const on = picked?.recordId === notice.progress.recordId && picked.feeling === feeling;
          return (
            <button
              key={feeling}
              type="button"
              aria-pressed={on}
              onClick={() => {
                const target = notice.progress.recordId;
                setPicked({ recordId: target, feeling });
                setFeeling.mutate(
                  { recordIds: notice.progress.recordIds ?? [target], feeling },
                  { onError: () => setPicked((p) => (p?.recordId === target ? null : p)) },
                );
              }}
              className={cn(
                "rounded-mochi-sm px-2.5 py-1 text-xs transition-transform ease-jelly active:scale-90",
                on ? "bg-mint text-cocoa" : "bg-cream-100 text-cocoa-soft",
              )}
            >
              {FEELING_EMOJI[feeling]} {MEAL_FEELING_LABEL[feeling]}
            </button>
          );
        })}
      </div>
      <RecordSeedProgress
        progress={notice.progress}
        onNavigate={() => dismiss(notice.progress.recordId)}
      />
    </aside>
  );
}
