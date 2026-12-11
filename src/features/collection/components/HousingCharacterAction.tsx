"use client";

import Image from "next/image";
import { motion } from "framer-motion";
import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";
import { ROOM_CHARACTERS } from "../mochiHousingCharacters";
import { hasRoomPropAction, roomPropAnimation, roomPropImage, type RoomPropActionId } from "../mochiHousingPropActions";

const APPLE_CATCH = "/mochi/table/room-apple-catch.webp";
const APPLE_FRUIT = "/mochi/table/room-apple-fruit.webp";
const COCOA_FRONT = ROOM_CHARACTERS["hot-cocoa"].images.front;
const COCOA_SPLASH = "/mochi/table/room-hot-cocoa-splash.webp";
const imageClass = "select-none object-contain";

type BodyActionId = "apple" | "hot-cocoa";
type ActionId = BodyActionId | RoomPropActionId;

export function replacesHousingBody(id: string | null): id is BodyActionId {
  return id === "apple" || id === "hot-cocoa";
}

export function hasHousingAction(id: string): id is ActionId {
  return replacesHousingBody(id) || hasRoomPropAction(id);
}

export function useHousingActionReady(id: ActionId | null) {
  const [ready, setReady] = useState<ActionId | null>(null);
  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    const sources = hasRoomPropAction(id) ? [roomPropImage(id)]
      : id === "apple" ? [APPLE_CATCH, APPLE_FRUIT] : [COCOA_FRONT, COCOA_SPLASH];
    const loading = sources.map((src) => {
      const image = new window.Image();
      image.src = src;
      return image.decode();
    });
    void Promise.all(loading).then(() => { if (!cancelled) setReady(id); }).catch(() => {});
    return () => { cancelled = true; };
  }, [id]);
  return id !== null && ready === id;
}

type ActionTiming = { delay: number; duration: number };

function AppleToss({ delay, duration }: ActionTiming) {
  return (
    <>
      <motion.span className="absolute inset-0 origin-bottom" initial={{ y: 0, rotate: 0 }}
        animate={{ y: [0, 2, -3, -1, 0, 2, 0], rotate: [0, 3, -5, -2, 3, -2, 0] }}
        transition={{ delay, duration, times: [0, .17, .29, .46, .65, .73, 1], ease: "easeInOut" }}>
        <Image src={APPLE_CATCH} alt="" fill unoptimized draggable={false} className={imageClass} />
      </motion.span>
      <motion.span className="absolute left-[34%] top-[5%] aspect-square w-[36%]"
        animate={{ x: [0, 0, -5, -11, -18, -19, -8, 0], y: [0, 2, -12, -22, -10, 12, 4, 0],
          rotate: [0, 4, -22, -57, -97, -100, -45, 0], scale: [1, 1, .96, .93, .96, 1, 1, 1] }}
        transition={{ delay, duration, times: [0, .16, .29, .42, .57, .68, .84, 1],
          ease: ["easeInOut", "easeOut", "easeOut", "easeIn", "easeIn", "easeInOut", "easeInOut"] }}>
        <Image src={APPLE_FRUIT} alt="" fill unoptimized draggable={false} className={imageClass} />
      </motion.span>
    </>
  );
}

function CocoaDip({ delay, duration }: ActionTiming) {
  return (
    <>
      <span className="absolute inset-0 [clip-path:inset(52%_0_0_0)]">
        <Image src={COCOA_FRONT} alt="" fill unoptimized draggable={false} className={imageClass} />
      </span>
      <span className="absolute inset-0 [clip-path:inset(0_0_48%_0)]">
        <motion.span className="absolute inset-0" initial={{ y: "0%" }}
          animate={{ y: ["0%", "0%", "47%", "47%", "0%", "0%", "0%"] }}
          transition={{ delay, duration, times: [0, .14, .33, .44, .61, .86, 1], ease: "easeInOut" }}>
          <motion.span className="absolute inset-0" initial={{ opacity: 1 }}
            animate={{ opacity: [1, 1, 0, 0, 1, 1] }}
            transition={{ delay, duration, times: [0, .34, .41, .8, .92, 1], ease: "linear" }}>
            <Image src={COCOA_FRONT} alt="" fill unoptimized draggable={false} className={imageClass} />
          </motion.span>
          <motion.span className="absolute inset-0" initial={{ opacity: 0 }}
            animate={{ opacity: [0, 0, 1, 1, 0, 0] }}
            transition={{ delay, duration, times: [0, .34, .41, .8, .92, 1], ease: "linear" }}>
            <Image src={COCOA_SPLASH} alt="" fill unoptimized draggable={false} className={imageClass} />
          </motion.span>
        </motion.span>
      </span>
    </>
  );
}

export function HousingCharacterAction({ id, mirrored, delay, duration }: ActionTiming & {
  id: ActionId;
  mirrored: boolean;
}) {
  const directionClass = cn("pointer-events-none absolute inset-0", mirrored && "-scale-x-100");
  if (hasRoomPropAction(id)) {
    const { position, times, keyframes } = roomPropAnimation(id);
    return (
      <span aria-hidden="true" className={directionClass}>
        <motion.span className="absolute aspect-square" style={position}
          initial={{ opacity: 0 }} animate={keyframes} transition={{ delay, duration, times, ease: "easeInOut" }}>
          <Image src={roomPropImage(id)} alt="" fill unoptimized draggable={false} className={imageClass} />
        </motion.span>
      </span>
    );
  }
  return (
    <motion.span aria-hidden="true" className={directionClass}
      initial={{ opacity: 0 }} animate={{ opacity: [0, 1, 1, 0] }}
      transition={{ delay, duration, times: [0, .13, .86, 1], ease: "linear" }}>
      {id === "apple" ? <AppleToss delay={delay} duration={duration} /> : <CocoaDip delay={delay} duration={duration} />}
    </motion.span>
  );
}
