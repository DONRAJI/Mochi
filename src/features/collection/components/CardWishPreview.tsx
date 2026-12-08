"use client";

import Image from "next/image";
import { Card } from "@/components/ui/Card";
import { cn } from "@/lib/utils";
import { drawableWishCards, featuredWishCards } from "../cardWish";
import { useCardWish } from "../hooks/useCardWish";
import { RARITY_TINT } from "../rarityTint";
import type { MochiCollectionResponse } from "../types";

export function CardWishPreview({ collection }: { collection: MochiCollectionResponse }) {
  const { wishId, setWish, canWish } = useCardWish();
  const cards = featuredWishCards(drawableWishCards(collection), wishId);
  if (cards.length === 0) return null;

  return (
    <Card className="flex scroll-mt-4 flex-col gap-3" id="card-wishes">
      <div>
        <h2 className="font-display text-cocoa">만나보고 싶은 모찌</h2>
        <p className="text-sm text-cocoa-soft">마음에 드는 모찌를 하나 찜할 수 있어요.</p>
      </div>
      <div className="grid grid-cols-3 gap-2">
        {cards.map((card) => {
          const isWished = wishId === card.id;
          return (
            <button
              type="button"
              key={card.id}
              aria-pressed={isWished}
              disabled={!canWish}
              onClick={() => setWish(isWished ? null : card.id)}
              className={cn(
                "min-w-0 rounded-mochi-sm px-1 pb-1.5 pt-1 text-xs text-cocoa",
                RARITY_TINT[card.rarity] ?? "bg-cream-100",
                isWished && "ring-2 ring-peach-deep",
              )}
            >
              <Image
                src={card.imageUrl}
                alt=""
                width={128}
                height={128}
                sizes="(max-width: 448px) 30vw, 120px"
                className="mx-auto aspect-square w-full object-contain"
              />
              <span className="block leading-snug">{card.name}</span>
              <span className="block text-cocoa-soft">{isWished ? "♥ 찜한 카드" : "♡ 찜하기"}</span>
            </button>
          );
        })}
      </div>
    </Card>
  );
}
