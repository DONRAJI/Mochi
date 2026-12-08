"use client";

import { useRef, type ChangeEvent } from "react";
import { resizeImage } from "../photo";
import { useRecordPhoto } from "../hooks/useRecord";

/**
 * 사진 한 장으로 기록 (PRD 8-3, 비요리 사용자용) — 요리 없이 먹기→찍기→기록→모찌 칭찬.
 * 카메라/갤러리에서 한 장 → 클라 리사이즈 → 업로드 → 모찌 cheer. 숫자·죄책감 없음(불변 #1·#2).
 */
interface PhotoRecordButtonProps {
  /** 홈 빠른 액션 줄에 들어가는 아이콘 형태 — 성공 피드백은 토스트처럼 짧게 띄운다. */
  compact?: boolean;
}

export function PhotoRecordButton({ compact = false }: PhotoRecordButtonProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const record = useRecordPhoto();

  async function onPick(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = ""; // 같은 파일 다시 고를 수 있게 초기화
    if (!file) return;
    const blob = await resizeImage(file);
    record.mutate(blob);
  }

  const input = (
    <input
      ref={inputRef}
      type="file"
      accept="image/*"
      capture="environment"
      onChange={onPick}
      className="hidden"
    />
  );

  if (compact) {
    return (
      <>
        {input}
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={record.isPending}
          aria-label="사진 한 장으로 기록"
          className="flex shrink-0 flex-col items-center justify-center rounded-mochi bg-butter-soft px-4 text-lg leading-none shadow-mochi-press transition-transform ease-jelly active:scale-90"
        >
          {/* 아이콘만으론 뭔지 몰라 안 눌렸다 — 짧은 이름을 붙인다. */}
          <span>{record.isPending ? "⏳" : "📷"}</span>
          <span className="mt-1 text-[10px] text-cocoa-soft">사진</span>
        </button>
        {record.isError && (
          <div className="pointer-events-none fixed inset-x-0 bottom-24 z-50 flex justify-center px-5">
            <p className="rounded-mochi bg-cream-50 px-4 py-2 text-sm text-cocoa shadow-mochi">
              잠깐 안 됐어요. 다시 해볼까요?
            </p>
          </div>
        )}
      </>
    );
  }

  return (
    <div className="w-full">
      {input}
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        disabled={record.isPending}
        className="w-full rounded-mochi bg-butter-soft px-4 py-3 text-center text-sm text-cocoa shadow-mochi-press transition-transform ease-jelly active:scale-[0.98]"
      >
        {record.isPending ? "올리는 중이에요… 📷" : "📷 사진 한 장으로 기록"}
      </button>
      {record.isError && (
        <p className="mt-1 text-center text-sm text-cocoa-soft">잠깐 안 됐어요. 다시 해볼까요?</p>
      )}
    </div>
  );
}
