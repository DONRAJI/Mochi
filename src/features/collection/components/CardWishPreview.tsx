"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { Sheet } from "@/components/ui/Sheet";
import { cn } from "@/lib/utils";
import { drawableWishCards, filterWishCards } from "../cardWish";
import { useCardWish } from "../hooks/useCardWish";
import { RARITY_TINT } from "../rarityTint";
import type { MochiCollectionResponse } from "../types";
import { CardSilhouette } from "./CardSilhouette";
import { RarityBadge } from "./RarityBadge";

const FILTERS = [
  ["all", "전체"], ["common", "일반"], ["rare", "레어"],
  ["epic", "에픽"], ["legendary", "전설"], ["seasonal", "시즌"],
] as const;

export function CardWishPreview({ collection }: { collection: MochiCollectionResponse }) {
  const { wishId, setWish, canWish } = useCardWish();
  const [open, setOpen] = useState(false);
  const [rarity, setRarity] = useState("all");
  const [query, setQuery] = useState("");
  const candidates = drawableWishCards(collection);
  const wish = candidates.find((card) => card.id === wishId);
  const visible = filterWishCards(candidates, rarity, query);

  if (candidates.length === 0) return null;

  return (
    <Card className="scroll-mt-4" id="card-wishes">
      <h2 className="font-display text-cocoa">만나보고 싶은 모찌</h2>
      {wish && (
        <div className="mt-2 flex items-center gap-3">
          <div className={cn("rounded-mochi-sm", RARITY_TINT[wish.rarity])}>
            <CardSilhouette imageUrl={wish.imageUrl} className="size-16" />
          </div>
          <div>
            <RarityBadge rarity={wish.rarity} />
            <p className="mt-1 text-sm text-cocoa">♥ {wish.name}</p>
          </div>
        </div>
      )}
      <div className="mt-3 flex gap-2">
        <Button className="flex-1" variant="soft" onClick={() => {
          setQuery("");
          setRarity("all");
          setOpen(true);
        }}>
          {wish ? "다른 모찌 고르기" : "모찌 고르기"}
        </Button>
        {wish && (
          <Button variant="soft" onClick={() => setWish(null)}>찜 해제</Button>
        )}
      </div>

      <Sheet open={open} onClose={() => setOpen(false)} title="모찌 고르기">
        <Input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="모찌 이름 검색"
          aria-label="모찌 이름 검색"
        />
        <div className="my-3 flex flex-wrap gap-1.5" role="group" aria-label="카드 등급">
          {FILTERS.map(([id, label]) => (
            <button
              key={id}
              type="button"
              aria-pressed={rarity === id}
              onClick={() => setRarity(id)}
              className={cn("rounded-full px-2.5 py-1.5 text-sm",
                rarity === id ? "bg-mint text-cocoa" : "bg-cream-100 text-cocoa-soft")}
            >
              {label}
            </button>
          ))}
        </div>
        {visible.length === 0 && <p className="text-sm text-cocoa-soft">해당하는 모찌가 없어요.</p>}
        <div className="grid grid-cols-3 gap-2">
          {visible.map((card) => {
            const isWished = wishId === card.id;
            return (
              <button
                key={card.id}
                type="button"
                disabled={!canWish}
                aria-pressed={isWished}
                onClick={() => {
                  setWish(isWished ? null : card.id);
                  setOpen(false);
                }}
                className={cn(
                  "flex min-w-0 flex-col items-center gap-1 rounded-mochi-sm p-1.5 text-xs text-cocoa",
                  RARITY_TINT[card.rarity] ?? "bg-cream-100",
                  isWished && "ring-2 ring-peach-deep",
                )}
              >
                <CardSilhouette imageUrl={card.imageUrl} className="aspect-square w-full" />
                <span className="leading-snug">{card.name}</span>
                <RarityBadge rarity={card.rarity} />
              </button>
            );
          })}
        </div>
      </Sheet>
    </Card>
  );
}
