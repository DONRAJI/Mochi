"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { motion, useReducedMotion } from "framer-motion";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Sheet } from "@/components/ui/Sheet";
import { cn } from "@/lib/utils";
import { useCollectionPreference } from "../hooks/useCollectionPreference";
import { placeTableCard, readTable } from "../mochiTable";
import { syncTableWidget } from "../tableWidget";
import type { MochiCardResponse } from "../types";

// 기존 그림의 포즈를 살리는 짧은 반응. 도감 원본은 재사용한다.
const CARD_REACTIONS: Record<string, { y: number[]; rotate: number[] }> = {
  "hot-cocoa": { y: [0, -2, 0], rotate: [0, -4, 3, 0] },
  bungeoppang: { y: [0, -5, 0], rotate: [0, 4, -3, 0] },
  gingerbread: { y: [0, -7, 0, -3, 0], rotate: [0, 0] },
  ramen: { y: [0, -2, 0], rotate: [0, -3, 3, 0] },
};

export function MochiTable({ cards }: { cards: MochiCardResponse[] }) {
  const { value, save, ready } = useCollectionPreference("table");
  const reduceMotion = useReducedMotion();
  const owned = cards.filter((card) => card.acquired);
  const byId = new Map(owned.map((card) => [card.id, card]));
  const seats = readTable(value, new Set(byId.keys()));
  const [editing, setEditing] = useState(false);
  const [seat, setSeat] = useState<number | null>(null);
  const [reaction, setReaction] = useState<{ id: string; count: number } | null>(null);
  const widgetSnapshot = JSON.stringify(seats.map((id) => id ? byId.get(id)?.imageUrl ?? null : null));

  useEffect(() => {
    if (window.location.hash === "#mochi-table") {
      document.getElementById("mochi-table")?.scrollIntoView({ block: "start" });
    }
  }, []);

  useEffect(() => {
    if (!ready) return;
    const controller = new AbortController();
    void syncTableWidget(JSON.parse(widgetSnapshot), controller.signal).catch(() => {});
    return () => controller.abort();
  }, [ready, widgetSnapshot]);

  function place(cardId: string | null) {
    if (seat === null || !ready) return;
    save(JSON.stringify(placeTableCard(seats, seat, cardId)));
    setSeat(null);
  }

  function tap(index: number, card?: MochiCardResponse) {
    if (editing || !card) {
      setSeat(index);
    } else {
      setReaction((current) => ({ id: card.id, count: (current?.count ?? 0) + 1 }));
    }
  }

  return (
    <Card id="mochi-table" className="flex scroll-mt-4 flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-display text-cocoa">나의 식탁</h2>
        {owned.length > 0 && (
          <Button variant="soft" className="px-3 py-1.5 text-sm" onClick={() => setEditing(!editing)}>
            {editing ? "배치 완료" : "배치 바꾸기"}
          </Button>
        )}
      </div>
      {owned.length === 0 ? (
        <p className="text-sm text-cocoa-soft">첫 모찌를 만나면 식탁에 자리를 내줄 수 있어요.</p>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-1.5 rounded-mochi bg-peach-soft p-3">
            {seats.map((id, index) => {
              const card = id ? byId.get(id) : undefined;
              const movement = !reduceMotion && card && reaction?.id === card.id
                ? CARD_REACTIONS[card.id] ?? { y: [0, -4, 0] }
                : undefined;
              return (
                <button
                  key={index}
                  type="button"
                  aria-label={card ? `${index + 1}번 자리의 ${card.name}` : `${index + 1}번 빈자리에 모찌 놓기`}
                  disabled={!ready}
                  onClick={() => tap(index, card)}
                  className={cn(
                    "relative flex h-20 items-center justify-center rounded-mochi-sm text-sm text-cocoa-soft",
                    !card && "border border-dashed border-peach-deep",
                    editing && "bg-cream-100",
                  )}
                >
                  {card ? (
                    <motion.span
                      key={movement ? reaction?.count : card.id}
                      animate={movement}
                      transition={{ duration: 0.5 }}
                      className="block h-full"
                    >
                      <Image src={card.imageUrl} alt="" width={90} height={90} className="h-full w-auto object-contain" />
                    </motion.span>
                  ) : "+ 모찌 놓기"}
                </button>
              );
            })}
          </div>
          {editing && <p className="text-sm text-cocoa-soft">바꾸고 싶은 자리를 눌러요.</p>}
        </>
      )}

      <Sheet open={seat !== null} onClose={() => setSeat(null)} title="식탁에 앉을 모찌 고르기">
        <div className="grid grid-cols-3 gap-2">
          {owned.map((card) => (
            <button
              type="button"
              key={card.id}
              onClick={() => place(card.id)}
              className="rounded-mochi-sm bg-cream-100 p-1 text-xs text-cocoa"
            >
              <Image src={card.imageUrl} alt="" width={96} height={96} className="mx-auto aspect-square object-contain" />
              {card.name}
            </button>
          ))}
        </div>
        {seat !== null && seats[seat] && (
          <Button variant="soft" className="mt-3 w-full" onClick={() => place(null)}>자리 비우기</Button>
        )}
      </Sheet>
    </Card>
  );
}
