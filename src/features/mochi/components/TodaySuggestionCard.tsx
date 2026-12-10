"use client";

import Link from "next/link";
import Image from "next/image";
import { Card } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { useRecommendations } from "@/features/recommend/hooks/useRecommend";
import type { RecommendationResponse } from "@/features/recommend/types";
import { PORTION_LABEL } from "@/lib/portion";
import { useMealCombos } from "@/features/record/hooks/useRecord";

const TONES = ["bg-peach-soft", "bg-mint-soft", "bg-lavender-soft"] as const;

function hintFor(r: RecommendationResponse): string {
  if (r.matchRate != null && r.matchRate > 0) return `냉장고 ${r.matchRate}% 매칭`;
  if (r.usesExpiring) return "임박 재료로 딱";
  if (r.portion) return PORTION_LABEL[r.portion];
  return r.badge ?? "오늘 이거 어때요?";
}

/** 오늘의 제안 — 실제 요리 추천 상위 3(냉장고·취향 반영). 탭하면 그 메뉴 상세가 바로 열린다 (PRD 4.2 30초 완결). */
export function TodaySuggestionCard() {
  const { data, isPending } = useRecommendations("cook");
  const top = (data ?? []).slice(0, 3);
  // 다시 먹을 한 끼가 위에 있으면 이건 '새 메뉴' 자리 — 기록이 없는 사람에겐 첫 제안(PRD 13.5-2).
  const { data: combos } = useMealCombos();
  const title = combos && combos.length > 0 ? "새로운 걸 먹고 싶다면" : "오늘의 제안";

  // 불러오는 동안에도 자리를 잡아둔다 — 제안이 나중에 끼어들며 아래 내용을 밀어내지 않게.
  if (isPending) {
    return (
      <section className="w-full">
        <p className="mb-2 text-sm text-cocoa-faint">{title}</p>
        <div className="flex gap-3 overflow-hidden pb-1">
          <Skeleton className="h-[88px] min-w-[78%] rounded-mochi" />
        </div>
      </section>
    );
  }

  if (top.length === 0) return null;

  return (
    <section className="w-full">
      <p className="mb-2 text-sm text-cocoa-faint">{title}</p>
      <div className="flex gap-3 overflow-x-auto pb-1">
        {top.map((r, i) => (
          <Link key={r.id} href={`/meals?open=${encodeURIComponent(r.id)}`} className="min-w-[78%]">
            <Card className={TONES[i % TONES.length]}>
              <div className="flex items-center gap-3">
                {r.imageUrl ? (
                  <Image
                    src={r.imageUrl}
                    alt={r.name}
                    width={48}
                    height={48}
                    className="h-12 w-12 shrink-0 rounded-mochi-sm object-cover"
                  />
                ) : (
                  <span className="text-3xl">{r.emoji ?? "🍽️"}</span>
                )}
                <div>
                  <p className="font-display text-lg text-cocoa">{r.name}</p>
                  <p className="text-sm text-cocoa-soft">{hintFor(r)}</p>
                </div>
              </div>
            </Card>
          </Link>
        ))}
      </div>
    </section>
  );
}
