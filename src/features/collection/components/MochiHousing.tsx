"use client";

import Image from "next/image";
import { motion, useAnimationControls } from "framer-motion";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { HOUSING_WALK_ROUTES, projectHousingPoint } from "../mochiHousingGrid";
import type { MochiCardResponse } from "../types";

const TRAVEL_EASE = [0.37, 0, 0.28, 1] as const;

const ROOM_CHARACTERS = {
  ramen: { body: "/mochi/table/room-ramen.webp", line: "면 한 입 먹어볼까요?", duration: 3900 },
  hotteok: { body: "/mochi/table/room-hotteok.webp", line: "달콤한 호떡 냄새가 나요!", duration: 2700 },
} as const;

type RoomCharacterId = keyof typeof ROOM_CHARACTERS;

function hasRoomCharacter(card: MochiCardResponse): card is MochiCardResponse & { id: RoomCharacterId } {
  return Object.hasOwn(ROOM_CHARACTERS, card.id);
}

const FOOT_STEP = {
  left: { x: [0, 2, 0, -1, 0], y: [0, -3, 0, 0, 0], rotate: [0, -11, 0, 4, 0] },
  right: { x: [0, -1, 0, 2, 0], y: [0, 0, 0, -3, 0], rotate: [0, 4, 0, -11, 0] },
};

function RoomFeet({ walking }: { walking: boolean }) {
  return (["left", "right"] as const).map((foot) => (
    <motion.span aria-hidden="true" key={foot}
      className={`absolute bottom-[8%] h-[11%] w-[17%] rounded-full border border-peach-deep bg-peach-soft ${foot === "left" ? "left-[32%]" : "right-[32%]"}`}
      animate={walking ? FOOT_STEP[foot] : { x: 0, y: 0, rotate: 0 }}
      transition={walking ? { duration: .84, ease: "easeInOut", repeat: Infinity } : { duration: .18 }} />
  ));
}

function RamenNoodles() {
  return (
    <motion.span aria-hidden="true" className="pointer-events-none absolute left-[48%] top-[28%] aspect-square w-[45%]"
      initial={{ x: 9, y: 13, rotate: 18, opacity: 0, clipPath: "inset(0 0 42% 0)" }}
      animate={{
        x: [9, 12, 9, 2, -5, -5, 8], y: [13, 7, -8, -10, -2, -1, 13],
        rotate: [18, 6, -8, -8, 3, 14, 18], opacity: [0, 1, 1, 1, 1, 1, 0],
        clipPath: ["inset(0 0 42% 0)", "inset(0 0 22% 0)", "inset(0 0 0% 0)", "inset(0 0 0% 0)",
          "inset(0 0 15% 0)", "inset(0 0 51% 0)", "inset(0 0 51% 0)"],
      }}
      transition={{ duration: 3.35, times: [0, .13, .36, .53, .68, .84, 1], ease: "easeInOut" }}>
      <Image src="/mochi/table/room-ramen-noodles.webp" alt="" fill sizes="48px" draggable={false} className="object-contain" />
    </motion.span>
  );
}

function RoomMochi({ card, index, still, visible }: {
  card: MochiCardResponse & { id: RoomCharacterId };
  index: number;
  still: boolean;
  visible: boolean;
}) {
  const travel = useAnimationControls();
  const nextStop = useRef(1);
  const route = HOUSING_WALK_ROUTES[index];
  const [depth, setDepth] = useState(route[0][0] + route[0][1]);
  const [moving, setMoving] = useState(false);
  const [facingRight, setFacingRight] = useState(false);
  const [greeting, setGreeting] = useState(false);
  const finish = useCallback(() => setGreeting(false), []);
  const character = ROOM_CHARACTERS[card.id];

  useEffect(() => {
    if (still || greeting || !visible) return;
    let active = true;
    let timer: number;
    async function walk() {
      const point = route[nextStop.current];
      const previous = route[(nextStop.current + route.length - 1) % route.length];
      setFacingRight(point[0] - point[1] > previous[0] - previous[1]);
      setMoving(true);
      setDepth(point[0] + point[1]);
      await travel.start({ ...projectHousingPoint(point), transition: { duration: 2.65 + index * .18, ease: TRAVEL_EASE } });
      if (!active) return;
      setMoving(false);
      nextStop.current = (nextStop.current + 1) % route.length;
      timer = window.setTimeout(walk, 1100 + index * 230);
    }
    timer = window.setTimeout(walk, 450 + index * 320);
    return () => {
      active = false;
      window.clearTimeout(timer);
      travel.stop();
    };
  }, [greeting, index, route, still, travel, visible]);

  useEffect(() => {
    if (visible) return;
    setMoving(false);
  }, [visible]);

  useEffect(() => {
    if (!greeting) return;
    const timer = window.setTimeout(finish, still ? 2700 : character.duration);
    return () => window.clearTimeout(timer);
  }, [character, finish, greeting, still]);

  const walking = moving && visible && !greeting && !still;
  const pose = walking
    ? { y: [0, -2, 0, -2, 0], rotate: [-2, 0, 2, 0, -2] }
    : greeting ? { y: [0, -1, 1, 0], rotate: card.id === "ramen" ? [0, -2, 4, 0] : [0, -6, 3, 0] }
      : { y: 0, rotate: 0 };

  return (
    <motion.div
      initial={projectHousingPoint(route[0])}
      animate={travel}
      className="absolute aspect-square w-[24%] max-w-[6.5rem] -translate-x-1/2 -translate-y-[95%]"
      style={{ zIndex: greeting ? 20 : depth }}
    >
      <div aria-hidden="true" className="absolute bottom-1 left-[18%] h-2 w-[64%] rounded-full bg-cocoa/15 blur-sm" />
      <motion.button
        type="button"
        aria-label={`${card.name}에게 말 걸기`}
        onClick={() => {
          if (greeting) return;
          travel.stop();
          setMoving(false);
          setGreeting(true);
        }}
        animate={{ rotateY: !still && facingRight ? 180 : 0 }}
        transition={{ duration: .2, ease: "easeInOut" }}
        className="absolute inset-0 rounded-mochi-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cocoa"
      >
        <RoomFeet walking={walking} />
        <motion.span className="absolute inset-0 origin-bottom"
          animate={still ? { y: 0, rotate: 0 } : pose}
          transition={walking ? { duration: .84, repeat: Infinity, ease: "easeInOut" }
            : { duration: greeting && !still ? character.duration / 1000 : .2, ease: "easeInOut" }}>
          <Image src={character.body} alt="" fill sizes="104px" draggable={false} className="select-none object-contain" />
        </motion.span>
        {greeting && !still && card.id === "ramen" && <RamenNoodles />}
      </motion.button>
      {greeting && !still && card.id === "hotteok" && (
        <motion.span aria-hidden="true" className="pointer-events-none absolute left-1/4 top-1/4 h-3 w-2 rounded-full border-r-2 border-butter-deep"
          initial={{ opacity: 0, y: 0, x: 0 }}
          animate={{ opacity: [0, .9, 0], y: [0, -8, -18], x: [0, 2, 0], rotate: [-14, 8, -12] }}
          transition={{ duration: 1.05, delay: .24, repeat: 1, repeatDelay: .2, ease: "easeInOut" }} />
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

export function MochiHousing({ cards, still, onClose }: {
  cards: MochiCardResponse[];
  still: boolean;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useId();
  const [visible, setVisible] = useState(true);
  const residents = cards.filter(hasRoomCharacter);

  useEffect(() => {
    if (dialog.current && !dialog.current.open) dialog.current.showModal();
    const updateVisibility = () => setVisible(!document.hidden);
    updateVisibility();
    document.addEventListener("visibilitychange", updateVisibility);
    return () => document.removeEventListener("visibilitychange", updateVisibility);
  }, []);

  return (
    <dialog ref={dialog} aria-labelledby={title} onClose={onClose}
      className="fixed inset-0 m-auto w-11/12 max-w-md overflow-y-auto rounded-mochi-lg bg-cream p-3 text-cocoa shadow-mochi-lift backdrop:bg-cocoa/40">
      <div className="mb-2 flex items-center justify-between px-2">
        <h2 id={title} className="text-xl">나의 식탁</h2>
        <button type="button" onClick={() => dialog.current?.close()} aria-label="나의 식탁 방 닫기"
          className="grid size-10 place-items-center rounded-full bg-cream-50 text-2xl shadow-mochi-press">
          ×
        </button>
      </div>
      <div className="relative isolate aspect-square overflow-hidden rounded-mochi bg-butter-soft">
        <Image src="/mochi/table/dining-room.webp" alt="" fill sizes="(max-width: 448px) 92vw, 424px"
          className="pointer-events-none select-none object-fill" loading="eager" draggable={false} />
        {residents.map((card, index) => <RoomMochi key={card.id} card={card} index={index} still={still} visible={visible} />)}
      </div>
      <p className="px-2 pb-1 pt-2 text-center text-xs text-cocoa-soft">
        {residents.length ? "모찌를 누르면 말을 걸 수 있어요." : "라멘이나 호떡 모찌를 식탁에 놓으면 방에서 만날 수 있어요."}
      </p>
    </dialog>
  );
}
