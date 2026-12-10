"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import { useMochiStore } from "@/store/mochi";
import { MochiAvatar } from "@/components/ui/MochiAvatar";
import { MochiSpeechBubble } from "@/components/ui/MochiSpeechBubble";
import { RetryNotice } from "@/components/ui/RetryNotice";
import { TodaySuggestionCard } from "./TodaySuggestionCard";
import { GrowthCard } from "./GrowthCard";
import { StartHereCard } from "./StartHereCard";
import { FeatureTourCard } from "./FeatureTourCard";
import { QuickActionBar } from "./QuickActionBar";
import { AgainChips } from "@/features/record/components/AgainChips";
import { WeeklyPlanCalendar } from "@/features/recommend/components/WeeklyPlanCalendar";
import { useMochiState } from "../hooks/useMochi";
import { useStreak, useBalanceNudge } from "@/features/record/hooks/useRecord";
import { isOnboardingComplete } from "../onboarding";
import { messages } from "@/lib/messages";
import { kstDayNumber, kstHour, kstWeekday } from "@/lib/kst";
import { mochiSpeech } from "../speech";
import { seasonAt } from "../season";
import { cn } from "@/lib/utils";

/** 기록·뽑기 직후 환호 — 이 순간만은 늘 같은 말로 분명하게. 평소 인사는 speech.ts가 매번 다르게. */
const CHEER_BUBBLE = "잘 먹었네요! 씨앗이 쑥 자랐어요 🌱";

/** 환호 유지 시간 — 기록 직후 홈에 오면 이만큼 cheer 표정으로 반겨준다. */
const CHEER_MS = 4000;

/** 🏠 홈 (모찌의 방) — 모찌 상태·스트릭이 실데이터로 반응. 숫자(체중/칼로리)는 없음(불변 #2). */
export function MochiRoom() {
  const mochiQuery = useMochiState();
  const streakQuery = useStreak();
  const { data: nudge } = useBalanceNudge();
  const [christmas, setChristmas] = useState(false);

  useEffect(() => {
    setChristmas(seasonAt() === "christmas");
  }, []);

  const mochi = mochiQuery.data;

  // 환호 오버레이 — '먹었어요'/뽑기 직후 몇 초간 cheer 표정을 덧그린 뒤 서버 상태로 복귀.
  // 서버는 cheer를 반환하지 않는다(순간 반응은 저장할 상태가 아님 — store/mochi.ts).
  const cheerAt = useMochiStore((s) => s.cheerAt);
  const settle = useMochiStore((s) => s.settle);
  useEffect(() => {
    if (cheerAt === null) return;
    // 다른 탭에서 환호하고 한참 뒤에 홈에 온 경우 — 남은 시간만 유지(0 이하면 즉시 복귀).
    const remaining = CHEER_MS - (Date.now() - cheerAt);
    if (remaining <= 0) {
      settle();
      return;
    }
    const t = setTimeout(settle, remaining);
    return () => clearTimeout(t);
  }, [cheerAt, settle]);

  const cheering = cheerAt !== null;
  const state = cheering ? "cheer" : (mochi?.state ?? "idle");

  // 모찌 자신은 기다리지 않고 바로 띄운다 — 앱이 즉시 살아 있게. 표정이 idle→happy로 바뀌는 건
  // 부드러운 전환이라 괜찮다. 숫자(성장·연속 기록)의 로딩 자리지킴은 GrowthCard가 담당한다.
  // 스트릭 쿼리는 여기선 '못 불러왔는지'만 본다 — 표시는 GrowthCard 몫(캐시 공유).
  // 세션 만료(401)는 전역에서 로그인으로 돌려보내므로, 여기 남는 건 네트워크·서버가 잠깐 쉬는 경우.
  const stalled = mochiQuery.isError || streakQuery.isError;

  // 아직 첫 모찌를 못 뽑은 사용자에겐 아래 안내 카드를 가리키는 인사로 — 첫 화면에서
  // 뭘 해야 할지 모르던 문제(핵심 루프가 안 보임)를 말풍선부터 이어준다.
  const isNewcomer =
    !mochiQuery.isPending && !!mochi && !isOnboardingComplete(mochi.collectedCount);

  // 말풍선 우선순위: 방금 잘 먹은 환호가 최우선(신규 안내보다 축하가 먼저), 다음 밸런싱
  // 넛지(가벼운 제안, 경고 아님 — PRD 11.5), 신규 인사, 그 외엔 오늘의 한마디(speech.ts).
  // 오늘의 한마디는 모찌 상태가 온 뒤에만 고른다 — 상태는 마운트 뒤 조회로 오므로 현재 시각을 써도
  // 빌드 때 구워진 HTML(기본 인사)과 어긋나지 않는다(렌더 중 new Date 함정, workflow 4장).
  const now = Date.now();
  const bubble = cheering
    ? CHEER_BUBBLE
    : nudge?.kind === "light"
      ? nudge.message
      : isNewcomer
        ? messages.mochi.welcome
        : mochi
          ? mochiSpeech({
              state,
              hour: kstHour(now),
              weekday: kstWeekday(now),
              dayNumber: kstDayNumber(now),
              goodDays: mochi.goodDays,
              canDraw: mochi.seeds >= mochi.drawCost,
            })
          : messages.mochi.greet;

  return (
    <main className="flex flex-col items-center gap-5">
      <div className={cn("relative isolate flex w-full flex-col items-center gap-5", christmas && "px-3 py-3")}>
        {christmas && (
          <div className="pointer-events-none absolute inset-0 -z-10 overflow-hidden rounded-t-mochi-lg bg-winter-sky">
            <Image
              src="/mochi/seasons/christmas/lobby-daylight.webp"
              alt=""
              fill
              sizes="(max-width: 448px) 100vw, 448px"
              className="object-fill"
              priority
            />
            <div className="absolute inset-0 bg-gradient-to-b from-transparent from-45% via-cream/20 via-70% to-cream" />
          </div>
        )}
        <MochiAvatar state={state} priority />
        <MochiSpeechBubble className={christmas ? "bg-winter-frost text-winter-spruce" : undefined}>
          {bubble}
        </MochiSpeechBubble>
      </div>

      {stalled && (
        <RetryNotice
          onRetry={() => {
            mochiQuery.refetch();
            streakQuery.refetch();
          }}
        />
      )}

      {/* 진행도 한 칸 — 성장(누적)과 연속 기록을 합쳤다. 둘 다 "얼마나 해왔나"라서. */}
      <GrowthCard />
      {/* 첫 안내 — 핵심 루프(재료→기록→뽑기). 첫 모찌를 뽑으면 스스로 사라진다. */}
      <StartHereCard />
      {/* 첫 모찌 뒤 한 번 — 설명 없던 기능(사진·체중·숫자 모드) 소개. 첫 안내와 겹치지 않는다. */}
      <FeatureTourCard />

      {/* 다음 한 끼(PRD 13.5-2) — 오늘 계획이 맨 위: 같은 끼니는 한 줄, '먹었어요' 한 번.
          7일 전체는 식단 탭에 있어 홈에선 오늘·내일만. */}
      <div className="w-full">
        <WeeklyPlanCalendar compact />
      </div>
      {/* 다시 먹을 한 끼 — 지난 끼니 조합을 한 번에 기록하거나 오늘 계획에 담기(record/frequent.ts) */}
      <AgainChips />
      {/* 새 메뉴 제안은 그 아래 — 기록이 없는 사람에겐 이게 첫 제안이 된다 */}
      <TodaySuggestionCard />
      {/* 빠른 액션 — 먹었어요·재료 추가·사진 기록을 한 줄로 */}
      <QuickActionBar />
    </main>
  );
}
