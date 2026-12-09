"use client";

import Image from "next/image";
import { motion } from "framer-motion";
import type { MochiCardResponse } from "../types";

export const TABLE_PERFORMANCES = {
  apple: 3.5,
  "hot-cocoa": 3.8,
} as const;

export type TablePerformer = keyof typeof TABLE_PERFORMANCES;

export function hasTablePerformance(id: string): id is TablePerformer {
  return Object.hasOwn(TABLE_PERFORMANCES, id);
}

const ASSETS = "/mochi/table/";
const appleTiming = {
  duration: TABLE_PERFORMANCES.apple,
  times: [0, 0.12, 0.23, 0.34, 0.45, 0.55, 0.65, 0.76, 0.86, 1],
  ease: "easeInOut" as const,
};
const cocoaTiming = {
  duration: TABLE_PERFORMANCES["hot-cocoa"],
  times: [0, 0.14, 0.38, 0.49, 0.62, 0.72, 1],
  ease: "easeInOut" as const,
};
const CLEAN_FACE = "polygon(20% 16%, 68% 16%, 68% 54%, 65% 60%, 55% 61%, 52% 56%, 36% 56%, 32% 61%, 23% 61%, 20% 56%, 19% 50%)";

function AppleToss({ still }: { still: boolean }) {
  return (
    <div className="relative h-full w-full max-w-xs">
      <motion.div
        className="absolute bottom-[7%] w-[38%]"
        initial={{ left: still ? "36%" : "8%" }}
        animate={still ? undefined : {
          left: ["8%", "16%", "22%", "30%", "36%", "36%", "36%", "36%", "36%", "36%"],
          rotate: [-6, 6, -6, 6, 0, 10, 2, -8, 0, 0],
          y: [0, -3, 0, -3, 0, 2, 0, 5, 0, 0],
        }}
        transition={appleTiming}
      >
        <Image src={`${ASSETS}apple-body.webp`} alt="" width={168} height={168} loading="eager" unoptimized />
      </motion.div>
      <motion.div
        className="absolute w-[15%]"
        initial={{ left: still ? "65%" : "37%", top: still ? "56%" : "55%" }}
        animate={still ? undefined : {
          left: ["37%", "45%", "51%", "59%", "65%", "68%", "72%", "69%", "65%", "65%"],
          top: ["55%", "53%", "56%", "53%", "55%", "18%", "1%", "29%", "56%", "56%"],
          rotate: [0, 8, -5, 4, 0, 55, 165, 280, 360, 360],
          scale: [1, 1, 1, 1, 1, 1, 1, 1, 0.92, 1],
        }}
        transition={appleTiming}
      >
        <Image src={`${ASSETS}apple-fruit.webp`} alt="" width={80} height={80} loading="eager" unoptimized />
      </motion.div>
    </div>
  );
}

function CocoaDive({ still, imageUrl }: { still: boolean; imageUrl: string }) {
  return (
    <div className="relative aspect-square h-full">
      <Image src={`${ASSETS}cocoa-cup.webp`} alt="" fill sizes="168px" loading="eager" unoptimized />
      <div className="absolute inset-0" style={{ clipPath: "inset(0 0 38% 0)" }}>
        {!still && (
          <motion.div
            className="absolute inset-0"
            initial={{ y: "0%", opacity: 1 }}
            animate={{ y: ["0%", "0%", "39%", "40%", "40%", "40%", "40%"], opacity: [1, 1, 1, 0, 0, 0, 0] }}
            transition={cocoaTiming}
          >
            <Image src={imageUrl} alt="" fill sizes="168px" loading="eager" unoptimized style={{ clipPath: CLEAN_FACE }} />
          </motion.div>
        )}
        <motion.div
          className="absolute inset-0"
          initial={{ y: still ? "0%" : "41%", opacity: still ? 1 : 0 }}
          animate={still ? undefined : {
            y: ["41%", "41%", "41%", "41%", "-8%", "0%", "0%"],
            opacity: [0, 0, 0, 1, 1, 1, 1],
          }}
          transition={cocoaTiming}
        >
          <Image src={`${ASSETS}cocoa-surprise.webp`} alt="" fill sizes="168px" loading="eager" unoptimized />
        </motion.div>
      </div>
    </div>
  );
}

export function TablePerformance({
  card,
  still,
  stop,
}: {
  card: MochiCardResponse;
  still: boolean;
  stop: () => void;
}) {
  const apple = card.id === "apple";
  return (
    <div className="absolute inset-0 z-10 flex flex-col items-center overflow-hidden rounded-mochi bg-peach-soft px-2 pb-2 pt-1">
      <div role="img" aria-label={apple ? "걸어가며 사과를 던져 받는 모찌" : "핫초코에 담갔다가 놀라서 빼꼼 올라온 모찌"}
        className="flex min-h-0 w-full flex-1 justify-center">
        {apple ? <AppleToss still={still} /> : <CocoaDive still={still} imageUrl={card.imageUrl} />}
      </div>
      <button type="button" onClick={stop} aria-label="식탁으로 돌아가기"
        className="absolute right-2 top-2 grid size-8 place-items-center rounded-full bg-cream-50 text-lg text-cocoa">
        ×
      </button>
    </div>
  );
}
