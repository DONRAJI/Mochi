"use client";

import Image from "next/image";
import Link from "next/link";
import { drawableWishCards } from "@/features/collection/cardWish";
import { useMochiCollection } from "@/features/collection/hooks/useCollection";
import { useCardWish } from "@/features/collection/hooks/useCardWish";
import type { MealSeedProgress } from "../types";

export function RecordSeedProgress({
  progress,
  onNavigate,
}: {
  progress: MealSeedProgress;
  onNavigate?: () => void;
}) {
  const { wishId } = useCardWish();
  const { data } = useMochiCollection(wishId !== null);
  const wish = wishId && data ? drawableWishCards(data).find((card) => card.id === wishId) : null;
  const isSeasonal = wish?.rarity === "seasonal";
  const willDraw = isSeasonal ? "시즌 뽑기" : "뽑기";
  const drawLink = isSeasonal ? "/collection#seasonal-cards" : "/collection";
  const progressText = progress.canDraw
    ? `지금 ${willDraw}를 할 수 있어요!`
    : progress.seedsToDraw > 0
      ? `다음 ${willDraw}까지 씨앗 ${progress.seedsToDraw}개`
      : null;

  return (
    <div className="flex w-full items-center gap-2 text-left">
      {wish && (
        <Image
          src={wish.imageUrl}
          alt=""
          width={64}
          height={64}
          className="h-16 w-16 shrink-0 rounded-mochi-sm bg-peach-soft object-contain"
        />
      )}
      <div className="min-w-0 flex-1">
        <div role="status">
          {wish && <p className="text-xs text-cocoa-soft">찜한 카드 · {wish.name}</p>}
          {progress.seedsEarned > 0 && (
            <p className="font-display text-cocoa">🌱 씨앗 +{progress.seedsEarned}</p>
          )}
          {progressText && <p className="text-sm text-cocoa-soft">{progressText}</p>}
        </div>
        <Link
          href={progress.canDraw ? drawLink : "/collection#card-wishes"}
          onClick={onNavigate}
          className="inline-flex min-h-8 items-center text-sm font-display text-cocoa underline underline-offset-2"
        >
          {progress.canDraw ? "뽑으러 가기" : wish ? "찜한 카드 보기" : "카드 미리보기"}
        </Link>
      </div>
    </div>
  );
}
