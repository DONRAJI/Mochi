"use client";

import Image from "next/image";
import { motion } from "framer-motion";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { useCollectionPreference } from "../hooks/useCollectionPreference";
import {
  canPlaceFurniture, FURNITURE_IDS, HOUSING_FURNITURE, housingDepth, housingNavigationBlocked,
  projectHousingCell, readHousingLayout, saveHousingLayout, type HousingFurniture,
} from "../mochiHousingGrid";
import { hasRoomCharacter, ROOM_CHARACTERS, type RoomCard } from "../mochiHousingCharacters";
import { advanceHousingResidents, HOUSING_MOVE_MS, residentOccupied, spawnHousingResidents, type HousingResident } from "../mochiHousingMovement";
import { housingGreetingFacing, housingTurnSeconds } from "../mochiHousingFacing";
import type { MochiCardResponse } from "../types";
import { HousingFacingSprite } from "./HousingFacingSprite";
import { HousingFurnitureLayer } from "./HousingFurnitureLayer";
import { hasHousingAction, HousingCharacterAction, replacesHousingBody, useHousingActionReady } from "./HousingCharacterAction";

const TRAVEL_EASE = [0.37, 0, 0.28, 1] as const;

const REST_POSE = { y: 0, rotate: 0, scaleX: 1, scaleY: 1 };
const BOWL_GLIDE = { y: [0, -1, 0], rotate: [0, -2, 0], scaleX: 1, scaleY: 1 };
const SOFT_HOP = { y: [0, 0, -8, -3, 0, 0], rotate: [0, 0, -3, 2, 0, 0],
  scaleX: [1, 1.1, .94, .98, 1.09, 1], scaleY: [1, .87, 1.08, 1.03, .89, 1] };

function RamenNoodles({ mirrored, delay }: { mirrored: boolean; delay: number }) {
  return (
    <span className={cn("pointer-events-none absolute inset-0", mirrored && "-scale-x-100")} aria-hidden="true">
      <motion.span className="absolute left-[48%] top-[28%] aspect-square w-[45%]"
        initial={{ x: 9, y: 13, rotate: 18, opacity: 0, clipPath: "inset(0 0 42% 0)" }}
        animate={{
          x: [9, 12, 9, 2, -5, -5, 8], y: [13, 7, -8, -10, -2, -1, 13],
          rotate: [18, 6, -8, -8, 3, 14, 18], opacity: [0, 1, 1, 1, 1, 1, 0],
          clipPath: ["inset(0 0 42% 0)", "inset(0 0 22% 0)", "inset(0 0 0% 0)", "inset(0 0 0% 0)",
            "inset(0 0 15% 0)", "inset(0 0 51% 0)", "inset(0 0 51% 0)"],
        }}
        transition={{ delay, duration: 3.35, times: [0, .13, .36, .53, .68, .84, 1], ease: "easeInOut" }}>
        <Image src="/mochi/table/room-ramen-noodles.webp" alt="" fill sizes="48px" draggable={false} className="object-contain" />
      </motion.span>
    </span>
  );
}

function RoomMochi({ card, resident, index, still, editing, greeted, onGreeting }: {
  card: RoomCard;
  resident: HousingResident;
  index: number;
  still: boolean;
  editing: boolean;
  greeted: boolean;
  onGreeting: (index: number, greeted: boolean) => void;
}) {
  const { id } = card;
  const character = ROOM_CHARACTERS[id];
  const walking = resident.from !== null && !still;
  const greeting = greeted && !walking && !editing;
  const gliding = character.travel === "glide";
  const facing = greeting ? housingGreetingFacing(resident.facing) : resident.facing;
  const turnSeconds = still ? 0 : housingTurnSeconds(walking ? resident.previousFacing : resident.facing, facing);
  const movementDelay = walking ? turnSeconds : 0;
  const moveSeconds = HOUSING_MOVE_MS / 1000 - movementDelay;
  const facesRight = facing < 180;
  const actionId = !still && hasHousingAction(id) ? id : null;
  const actionReady = useHousingActionReady(actionId);
  const replaceBody = greeting && actionReady && replacesHousingBody(actionId);
  const actionDuration = character.duration / 1000 - turnSeconds - .08;

  useEffect(() => {
    if (!greeting) return;
    const timer = window.setTimeout(() => onGreeting(index, false), still ? 2700 : character.duration);
    return () => window.clearTimeout(timer);
  }, [character, greeting, index, onGreeting, still]);

  const pose = walking
    ? (gliding ? BOWL_GLIDE : SOFT_HOP)
    : greeting && !replaceBody ? { ...REST_POSE, rotate: gliding ? [0, -2, 3, 0] : [0, -6, 3, 0] }
      : REST_POSE;

  return (
    <motion.div
      initial={false}
      animate={projectHousingCell(resident.cell)}
      transition={{ delay: movementDelay, duration: still ? 0 : moveSeconds, ease: TRAVEL_EASE }}
      className="absolute aspect-square w-[15.5%] max-w-[5rem] -translate-x-1/2 -translate-y-[87%]"
      style={{ zIndex: housingDepth(resident.cell) + 1 }}
    >
      <motion.div aria-hidden="true" className="absolute bottom-[9%] left-[21%] h-2 w-[58%] rounded-full bg-cocoa/15 blur-sm"
        animate={walking && !gliding ? { scaleX: [1, .73, 1], opacity: [1, .6, 1] } : { scaleX: 1, opacity: 1 }}
        transition={{ delay: movementDelay, duration: moveSeconds }} />
      <button
        type="button"
        aria-label={`${card.name}에게 말 걸기`}
        disabled={editing}
        onClick={() => { if (!greeted) onGreeting(index, true); }}
        className="absolute inset-0 rounded-mochi-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cocoa"
      >
        <motion.span className="absolute inset-0 origin-bottom"
          style={{ transformOrigin: "50% 87%" }}
          animate={still ? REST_POSE : pose}
          transition={walking ? { delay: movementDelay, duration: moveSeconds, ease: "easeInOut" }
            : { delay: greeting ? turnSeconds : 0, duration: greeting && !still ? character.duration / 1000 - turnSeconds : .2, ease: "easeInOut" }}>
          <motion.span className="absolute inset-0"
            animate={replaceBody ? { opacity: [1, 0, 0, 1] } : { opacity: 1 }}
            transition={replaceBody
              ? { delay: turnSeconds, duration: actionDuration, times: [0, .13, .86, 1], ease: "linear" }
              : { duration: 0 }}>
            <HousingFacingSprite images={character.images} facing={facing} seconds={turnSeconds} still={still} />
          </motion.span>
          {greeting && actionReady && actionId && (
            <HousingCharacterAction id={actionId} mirrored={facesRight} delay={turnSeconds} duration={actionDuration} />
          )}
        </motion.span>
        {greeting && !still && card.id === "ramen" && <RamenNoodles mirrored={facesRight} delay={turnSeconds} />}
      </button>
      {greeting && !still && card.id === "hotteok" && (
        <motion.span aria-hidden="true" className={cn("pointer-events-none absolute top-1/4 h-3 w-2 rounded-full border-r-2 border-butter-deep",
          facesRight ? "right-1/4" : "left-1/4")}
          initial={{ opacity: 0, y: 0, x: 0 }}
          animate={{ opacity: [0, .9, 0], y: [0, -8, -18], x: [0, 2, 0], rotate: [-14, 8, -12] }}
          transition={{ duration: 1.05, delay: .24 + turnSeconds, repeat: 1, repeatDelay: .2, ease: "easeInOut" }} />
      )}
      <div aria-live="polite" className="pointer-events-none absolute bottom-full left-1/2 z-10 w-max max-w-[7rem] -translate-x-1/2">
        {greeting && (
          <p className="rounded-mochi-sm bg-cream-50 px-2.5 py-1.5 text-center text-xs leading-snug text-cocoa shadow-mochi-press">
            {character.line}
          </p>
        )}
      </div>
    </motion.div>
  );
}

function HousingFloor({ cards, still, visible, initialLayout, saveLayout }: {
  cards: RoomCard[];
  still: boolean;
  visible: boolean;
  initialLayout: string | null;
  saveLayout: (value: string) => void;
}) {
  const [layout, setLayout] = useState(() => readHousingLayout(initialLayout));
  const [selected, setSelected] = useState<HousingFurniture | null>(null);
  const [residents, setResidents] = useState(() => spawnHousingResidents(cards.length, housingNavigationBlocked(layout)));
  const [greeted, setGreeted] = useState<ReadonlySet<number>>(new Set());
  const occupied = residentOccupied(residents);
  const onGreeting = useCallback((index: number, speaking: boolean) => {
    setGreeted((current) => {
      const next = new Set(current);
      if (speaking) next.add(index);
      else next.delete(index);
      return next;
    });
  }, []);

  useEffect(() => {
    if (still || selected || !visible) return;
    const furniture = housingNavigationBlocked(layout);
    const timer = window.setInterval(() => {
      setResidents((current) => advanceHousingResidents(current, furniture, greeted));
    }, 1050);
    return () => window.clearInterval(timer);
  }, [greeted, layout, selected, still, visible]);

  useEffect(() => {
    if (!residents.some(({ from }) => from !== null)) return;
    const timer = window.setTimeout(() => {
      setResidents((current) => current.map((resident) => ({ ...resident, from: null })));
    }, HOUSING_MOVE_MS + 40);
    return () => window.clearTimeout(timer);
  }, [residents]);

  function updateFurniture(cell: number | null) {
    if (!selected || (cell !== null && !canPlaceFurniture(layout, selected, cell, occupied))) return;
    const next = { ...layout, [selected]: cell };
    setLayout(next);
    saveLayout(saveHousingLayout(next));
  }

  return (
    <>
      <div className="relative isolate aspect-square overflow-hidden rounded-mochi bg-butter-soft">
        <Image src="/mochi/table/dining-room-expanded.webp" alt="" fill sizes="(max-width: 576px) 96vw, 560px"
          className="pointer-events-none select-none object-fill" loading="eager" draggable={false} />
        <HousingFurnitureLayer layout={layout} selected={selected} occupied={occupied} place={updateFurniture} />
        {cards.map((card, index) => (
          <RoomMochi key={card.id} card={card} resident={residents[index]} index={index} still={still}
            editing={selected !== null} greeted={greeted.has(index)} onGreeting={onGreeting} />
        ))}
      </div>
      {selected ? (
        <div className="mt-2 space-y-2 px-1">
          <p className="text-center text-xs text-cocoa-soft" aria-live="polite">{HOUSING_FURNITURE[selected].label} · 놓을 칸을 눌러요.</p>
          <div className="flex flex-wrap justify-center gap-1.5">
            {FURNITURE_IDS.map((item) => (
              <button key={item} type="button" aria-pressed={item === selected} onClick={() => setSelected(item)}
                className={cn("rounded-mochi-sm px-3 py-2 text-sm", item === selected ? "bg-mint" : "bg-cream-50")}>
                {HOUSING_FURNITURE[item].label}
              </button>
            ))}
          </div>
          <div className="flex justify-between text-sm">
            <button type="button" disabled={layout[selected] === null} onClick={() => updateFurniture(null)}
              className="rounded-mochi-sm px-3 py-2 text-cocoa-soft disabled:opacity-50">빼기</button>
            <button type="button" onClick={() => setSelected(null)} className="rounded-mochi-sm bg-lavender-soft px-3 py-2">배치 완료</button>
          </div>
        </div>
      ) : (
        <div className="mt-2 flex items-center justify-between gap-2 px-1">
          <p className="text-xs text-cocoa-soft">{cards.length ? "모찌를 누르면 말을 걸 수 있어요." : "도감에서 ‘모찌 방’ 표시가 있는 모찌를 골라 보세요."}</p>
          <button type="button" onClick={() => { setGreeted(new Set()); setSelected("table"); }}
            className="shrink-0 rounded-mochi-sm bg-lavender-soft px-3 py-2 text-sm">가구 배치</button>
        </div>
      )}
    </>
  );
}

export function MochiHousing({ cards, still, onClose }: {
  cards: MochiCardResponse[];
  still: boolean;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useId();
  const [visible, setVisible] = useState(true);
  const residents = cards.filter(hasRoomCharacter);
  const { value, save, ready } = useCollectionPreference("housing-layout");

  useEffect(() => {
    if (dialog.current && !dialog.current.open) dialog.current.showModal();
    const updateVisibility = () => setVisible(!document.hidden);
    updateVisibility();
    document.addEventListener("visibilitychange", updateVisibility);
    return () => document.removeEventListener("visibilitychange", updateVisibility);
  }, []);

  return (
    <dialog ref={dialog} aria-labelledby={title} onClose={onClose}
      className="fixed inset-0 m-auto w-[calc(100%-1rem)] max-w-xl overflow-y-auto rounded-mochi-lg bg-cream p-2 text-cocoa shadow-mochi-lift backdrop:bg-cocoa/40 sm:p-3">
      <div className="mb-2 flex items-center justify-between px-2">
        <h2 id={title} className="text-xl">모찌 방</h2>
        <button type="button" onClick={() => dialog.current?.close()} aria-label="모찌 방 닫기"
          className="grid size-10 place-items-center rounded-full bg-cream-50 text-2xl shadow-mochi-press">
          ×
        </button>
      </div>
      {ready && <HousingFloor key={residents.map((card) => card.id).join(",")} cards={residents}
        still={still} visible={visible} initialLayout={value} saveLayout={save} />}
    </dialog>
  );
}
