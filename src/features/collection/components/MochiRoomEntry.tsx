"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { useReducedMotion } from "framer-motion";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Sheet } from "@/components/ui/Sheet";
import { cn } from "@/lib/utils";
import { useCollectionPreference } from "../hooks/useCollectionPreference";
import { hasRoomCharacter } from "../mochiHousingCharacters";
import { readTable, TABLE_SEATS, toggleTableCard } from "../mochiTable";
import { syncTableWidget } from "../tableWidget";
import type { MochiCardResponse } from "../types";
import { MochiHousing } from "./MochiHousing";

export function MochiRoomEntry({ cards }: { cards: MochiCardResponse[] }) {
  const { value, save, ready } = useCollectionPreference("table");
  const reduceMotion = useReducedMotion();
  const owned = cards.filter((card) => card.acquired);
  const byId = new Map(owned.map((card) => [card.id, card]));
  const seats = readTable(value, new Set(byId.keys()));
  const [roomOpen, setRoomOpen] = useState(false);
  const [draft, setDraft] = useState<(string | null)[] | null>(null);
  const selectedCount = draft?.filter(Boolean).length ?? 0;
  const roomCards = seats.flatMap((id) => {
    const card = id ? byId.get(id) : undefined;
    return card ? [card] : [];
  });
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

  return (
    <Card id="mochi-table" className="flex scroll-mt-4 flex-col gap-3">
      <div>
        <h2 className="font-display text-cocoa">모찌 방</h2>
        <p className="text-sm text-cocoa-soft">가구를 배치하고 모찌에게 말을 걸어 보세요.</p>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button variant="soft" className="px-3 py-1.5 text-sm" onClick={() => setRoomOpen(true)}>
          모찌 방에 들어가기
        </Button>
        {ready && owned.length > 0 && (
          <Button variant="soft" className="px-3 py-1.5 text-sm"
            onClick={() => setDraft([...seats])}>
            모찌 고르기
          </Button>
        )}
      </div>

      {roomOpen && <MochiHousing cards={roomCards} still={!!reduceMotion} onClose={() => setRoomOpen(false)} />}

      <Sheet open={draft !== null} onClose={() => setDraft(null)} title="함께할 모찌 고르기">
        <p className="text-sm text-cocoa-soft">한 장부터 네 장까지 고를 수 있어요 · {selectedCount}/{TABLE_SEATS}</p>
        <p className="mb-3 text-xs text-cocoa-soft">‘모찌 방’ 표시가 붙은 모찌는 방과 위젯에, 다른 모찌는 위젯에 나와요.</p>
        <div className="grid grid-cols-3 gap-2">
          {owned.map((card) => {
            const selected = draft?.includes(card.id) ?? false;
            return (
              <button key={card.id} type="button" aria-pressed={selected}
                disabled={!ready || (!selected && selectedCount === TABLE_SEATS)}
                onClick={() => setDraft((current) => current && toggleTableCard(current, card.id))}
                className={cn("rounded-mochi-sm p-1 text-xs text-cocoa disabled:opacity-50",
                  selected ? "bg-mint-soft ring-2 ring-mint-deep" : "bg-cream-100")}>
                <Image src={card.imageUrl} alt="" width={96} height={96} className="mx-auto aspect-square object-contain" />
                {card.name}
                {hasRoomCharacter(card) && <span className="block text-cocoa-soft">모찌 방</span>}
              </button>
            );
          })}
        </div>
        <button type="button" className="mt-3 w-full rounded-mochi-sm bg-mint px-5 py-3 font-medium text-cocoa shadow-mochi-press disabled:opacity-50"
          disabled={!ready || selectedCount === 0} onClick={() => {
          if (!ready || !draft || selectedCount === 0) return;
          save(JSON.stringify(draft));
          setDraft(null);
        }}>선택 완료</button>
      </Sheet>
    </Card>
  );
}
