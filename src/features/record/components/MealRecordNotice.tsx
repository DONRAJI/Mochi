"use client";

import { useEffect } from "react";
import { useMe } from "@/features/auth/hooks/useAuth";
import { useMochiStore } from "@/store/mochi";
import { RecordSeedProgress } from "./RecordSeedProgress";
import { MealFeelingPicker } from "./MealFeelingPicker";

export function MealRecordNotice() {
  const notice = useMochiStore((state) => state.recordNotice);
  const dismiss = useMochiStore((state) => state.dismissRecordNotice);
  const { data: me } = useMe();
  const recordId = notice?.progress.recordId;
  const expiresAt = notice?.expiresAt;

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
      {/* 먹고 나서 한 탭(선택, PRD 13.5-3). key — 새 기록 알림이 뜨면 고른 표시를 비운다. */}
      <MealFeelingPicker
        key={notice.progress.recordId}
        recordIds={notice.progress.recordIds ?? [notice.progress.recordId]}
        className="mt-2"
      />
      <RecordSeedProgress
        progress={notice.progress}
        onNavigate={() => dismiss(notice.progress.recordId)}
      />
    </aside>
  );
}
