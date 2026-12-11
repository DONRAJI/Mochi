"use client";

import { useCallback, useEffect, useState } from "react";
import Image from "next/image";
import { useReducedMotion } from "framer-motion";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Sheet } from "@/components/ui/Sheet";
import { cn } from "@/lib/utils";
import { useCollectionPreference } from "../hooks/useCollectionPreference";
import { placeTableCard, readTable, TABLE_SEATS, toggleTableCard } from "../mochiTable";
import { syncTableWidget } from "../tableWidget";
import type { MochiCardResponse } from "../types";

import { hasTablePerformance, TABLE_PERFORMANCES, type TablePerformer } from "../tablePerformances";
import { TablePerformance } from "./TablePerformance";
import { MochiHousing } from "./MochiHousing";

export function MochiTable({ cards }: { cards: MochiCardResponse[] }) {
  const { value, save, ready } = useCollectionPreference("table");
  const reduceMotion = useReducedMotion();
  const owned = cards.filter((card) => card.acquired);
  const byId = new Map(owned.map((card) => [card.id, card]));
  const seats = readTable(value, new Set(byId.keys()));
  const [editing, setEditing] = useState(false);
  const [roomOpen, setRoomOpen] = useState(false);
  const [seat, setSeat] = useState<number | null>(null);
  const [performance, setPerformance] = useState<TablePerformer | null>(null);
  const stopPerformance = useCallback(() => setPerformance(null), []);
  const [draft, setDraft] = useState<(string | null)[] | null>(null);
  const seatedCount = seats.filter(Boolean).length;
  const selectedCount = draft?.filter(Boolean).length ?? 0;
  const performer = performance ? byId.get(performance) : undefined;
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

  useEffect(() => {
    if (!performance) return;
    const scene = TABLE_PERFORMANCES[performance];
    if (!("durationMs" in scene) && !reduceMotion) return;
    const durationMs = "durationMs" in scene ? scene.durationMs : 2500;
    const timer = window.setTimeout(stopPerformance, durationMs);
    return () => window.clearTimeout(timer);
  }, [performance, reduceMotion, stopPerformance]);

  function place(cardId: string | null) {
    if (seat === null || !ready) return;
    save(JSON.stringify(placeTableCard(seats, seat, cardId)));
    setSeat(null);
  }

  function tap(index: number, card?: MochiCardResponse) {
    if (editing || !card) {
      setSeat(index);
    } else if (hasTablePerformance(card.id)) {
      setPerformance(card.id);
    }
  }

  return (
    <Card id="mochi-table" className="flex scroll-mt-4 flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-display text-cocoa">나의 식탁</h2>
        {owned.length > 0 && (
          <Button variant="soft" className="px-3 py-1.5 text-sm" onClick={() => {
            setPerformance(null);
            setEditing(false);
            setDraft([...seats]);
          }}>
            모찌 고르기
          </Button>
        )}
      </div>
      {owned.length === 0 ? (
        <p className="text-sm text-cocoa-soft">첫 모찌를 만나면 식탁에 자리를 내줄 수 있어요.</p>
      ) : (
        <>
          <div className="relative grid grid-cols-2 gap-1.5 rounded-mochi bg-peach-soft p-3">
            {seats.map((id, index) => {
              const card = id ? byId.get(id) : undefined;
              const playable = card && hasTablePerformance(card.id);
              return (
                <button
                  key={index}
                  type="button"
                  aria-label={card ? `${index + 1}번 자리의 ${card.name}${playable && !editing ? " 동작 보기" : ""}` : `${index + 1}번 빈자리에 모찌 놓기`}
                  disabled={!ready || !!performer || (!!card && !editing && !playable)}
                  onClick={() => tap(index, card)}
                  className={cn(
                    "relative flex h-20 items-center justify-center rounded-mochi-sm text-sm text-cocoa-soft",
                    !card && "border border-dashed border-peach-deep",
                    editing && "bg-cream-100",
                  )}
                >
                  {card ? (
                    <span className="block h-full">
                      <Image src={card.imageUrl} alt="" width={90} height={90} className="h-full w-auto object-contain" />
                      {playable && !editing && <span aria-hidden="true" className="absolute bottom-1 right-1 rounded-full bg-cream-50 px-1.5 text-xs">▶</span>}
                    </span>
                  ) : "+ 모찌 놓기"}
                </button>
              );
            })}
            {performer && performance && (
              <TablePerformance card={performer} id={performance} still={!!reduceMotion} stop={stopPerformance} />
            )}
          </div>
          {seatedCount > 0 && (
            <div className="flex items-center justify-between gap-2">
              {editing ? <p className="text-sm text-cocoa-soft">바꾸고 싶은 자리를 눌러요.</p> : (
                <Button variant="soft" className="px-3 py-1.5 text-sm" onClick={() => {
                  stopPerformance();
                  setRoomOpen(true);
                }}>
                  모찌 방에 들어가기
                </Button>
              )}
              <button type="button" className="rounded-mochi-sm px-2 py-1 text-sm text-cocoa underline"
                onClick={() => {
                  setPerformance(null);
                  setEditing(!editing);
                }}>
                {editing ? "배치 완료" : "자리 바꾸기"}
              </button>
            </div>
          )}
        </>
      )}

      {roomOpen && <MochiHousing cards={roomCards} still={!!reduceMotion} onClose={() => setRoomOpen(false)} />}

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
        {seat !== null && seats[seat] && seatedCount > 1 && (
          <Button variant="soft" className="mt-3 w-full" onClick={() => place(null)}>자리 비우기</Button>
        )}
      </Sheet>
      <Sheet open={draft !== null} onClose={() => setDraft(null)} title="식탁에 놓을 모찌 고르기">
        <p className="mb-3 text-sm text-cocoa-soft">한 장부터 네 장까지 고를 수 있어요 · {selectedCount}/{TABLE_SEATS}</p>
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
              </button>
            );
          })}
        </div>
        <Button className={cn("mt-3 w-full", selectedCount === 0 && "opacity-50")} onClick={() => {
          if (!ready || !draft || selectedCount === 0) return;
          save(JSON.stringify(draft));
          setDraft(null);
        }}>식탁에 놓기</Button>
      </Sheet>
    </Card>
  );
}
