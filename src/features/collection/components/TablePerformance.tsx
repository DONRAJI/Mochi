"use client";

import Image from "next/image";
import { motion } from "framer-motion";
import { useEffect, useState } from "react";
import type { MochiCardResponse } from "../types";
import { TABLE_PERFORMANCES, type TablePerformer, type TableScene } from "../tablePerformances";
import { TableClipPlayer } from "./TableClipPlayer";

const ASSETS = "/mochi/table/";
const appleTiming = {
  duration: TABLE_PERFORMANCES.apple.durationMs / 1000,
  times: [0, 0.11, 0.22, 0.33, 0.43, 0.51, 0.64, 0.73, 0.81, 0.87, 0.94, 1],
  ease: "easeInOut" as const,
};
const cocoaTiming = {
  duration: TABLE_PERFORMANCES["hot-cocoa"].durationMs / 1000,
  times: [0, 0.12, 0.25, 0.35, 0.46, 0.54, 0.61, 0.69, 0.75, 0.82, 1],
  ease: "easeInOut" as const,
};
const CLEAN_FACE = "polygon(20% 16%, 68% 16%, 68% 54%, 65% 60%, 55% 61%, 52% 56%, 36% 56%, 32% 61%, 23% 61%, 20% 56%, 19% 50%)";

const APPLE_POSES = [
  { image: "apple-body", opacity: [1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 1, 1] },
  { image: "apple-reach", opacity: [0, 0, 0, 0, 0, 1, 1, 1, 0.3, 0, 0, 0] },
  { image: "apple-catch", opacity: [0, 0, 0, 0, 0, 0, 0, 0, 0.7, 1, 0, 0] },
];

function AppleToss({ still }: { still: boolean }) {
  return (
    <div className="relative h-full w-full max-w-xs">
      <motion.div
        className="absolute bottom-[7%] aspect-square w-[38%]"
        initial={{ left: still ? "36%" : "8%" }}
        animate={still ? undefined : {
          left: ["8%", "16%", "22%", "30%", "36%", "36%", "36%", "37%", "37%", "36%", "36%", "36%"],
          rotate: [-6, 6, -6, 5, 0, -6, -2, 4, 5, -4, 0, 0],
          y: [0, -3, 0, -3, 0, 3, -3, -2, 1, 6, 0, 0],
        }}
        transition={appleTiming}
      >
        {APPLE_POSES.filter((pose) => !still || pose.image === "apple-catch").map((pose) => (
          <motion.div key={pose.image} className="absolute inset-0"
            initial={{ opacity: still ? 1 : pose.opacity[0] }}
            animate={still ? undefined : { opacity: pose.opacity }}
            transition={appleTiming}>
            <Image src={`${ASSETS}${pose.image}.webp`} alt="" fill sizes="124px" loading="eager" unoptimized />
          </motion.div>
        ))}
      </motion.div>
      <motion.div
        className="absolute w-[15%]"
        initial={{ left: still ? "65%" : "37%", top: still ? "56%" : "55%" }}
        animate={still ? undefined : {
          left: ["37%", "45%", "51%", "59%", "65%", "65%", "69%", "70%", "67%", "65%", "65%", "65%"],
          top: ["55%", "53%", "56%", "53%", "55%", "58%", "2%", "13%", "39%", "62%", "56%", "56%"],
          rotate: [0, 8, -5, 4, 0, -8, 175, 250, 330, 360, 360, 360],
          scale: [1, 1, 1, 1, 1, 1, 1, 1, 1, 0.9, 1, 1],
        }}
        transition={{
          ...appleTiming,
          top: { ...appleTiming, ease: [
            "easeInOut", "easeInOut", "easeInOut", "easeInOut", "easeInOut",
            "easeOut", "easeIn", "linear", "easeIn", "easeOut", "linear",
          ] },
        }}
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
            animate={{
              y: ["0%", "0%", "12%", "28%", "41%", "41%", "41%", "41%", "41%", "41%", "41%"],
              opacity: [1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0],
            }}
            transition={cocoaTiming}
          >
            <Image src={imageUrl} alt="" fill sizes="168px" loading="eager" unoptimized style={{ clipPath: CLEAN_FACE }} />
          </motion.div>
        )}
        <motion.div
          className="absolute inset-0"
          initial={{ y: still ? "0%" : "41%", opacity: still ? 1 : 0 }}
          animate={still ? undefined : {
            y: ["41%", "41%", "41%", "41%", "41%", "31%", "16%", "-7%", "2%", "0%", "0%"],
            opacity: [0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1],
          }}
          transition={cocoaTiming}
        >
          {!still && (
            <motion.div className="absolute inset-0" initial={{ opacity: 1 }}
              animate={{ opacity: [1, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0] }} transition={cocoaTiming}>
              <Image src={`${ASSETS}cocoa-peek.webp`} alt="" fill sizes="168px" loading="eager" unoptimized />
            </motion.div>
          )}
          <motion.div className="absolute inset-0" initial={{ opacity: still ? 1 : 0 }}
            animate={still ? undefined : { opacity: [0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1] }} transition={cocoaTiming}>
            <Image src={`${ASSETS}cocoa-surprise.webp`} alt="" fill sizes="168px" loading="eager" unoptimized />
          </motion.div>
        </motion.div>
      </div>
    </div>
  );
}

function TableScenePlayer({ scene, imageUrl, still, stop }: {
  scene: TableScene;
  imageUrl: string;
  still: boolean;
  stop: () => void;
}) {
  const [frame, setFrame] = useState<number | null>(null);

  useEffect(() => {
    if (still) return;
    let active = true;
    const timers: number[] = [];
    const atlas = new window.Image();
    atlas.src = scene.atlas;
    void atlas.decode().then(() => {
      if (!active) return;
      setFrame(0);
      let elapsed = 0;
      scene.frameMs.forEach((hold, index) => {
        elapsed += hold;
        const last = index === scene.frameMs.length - 1;
        timers.push(window.setTimeout(last ? stop : () => setFrame(index + 1), elapsed));
      });
    }, () => {
      if (active) timers.push(window.setTimeout(stop, 2000));
    });
    return () => {
      active = false;
      timers.forEach((timer) => window.clearTimeout(timer));
    };
  }, [scene, still, stop]);

  return (
    <div className="relative aspect-square h-full">
      {still || frame === null ? (
        <Image src={still ? scene.poster : imageUrl} alt="" fill sizes="168px" loading="eager" unoptimized />
      ) : (
        <div className="absolute inset-0 bg-no-repeat" style={{
          backgroundImage: `url(${scene.atlas})`,
          backgroundSize: "300% 200%",
          backgroundPosition: `${(frame % 3) * 50}% ${Math.floor(frame / 3) * 100}%`,
        }} />
      )}
    </div>
  );
}

export function TablePerformance({
  card,
  id,
  still,
  stop,
}: {
  card: MochiCardResponse;
  id: TablePerformer;
  still: boolean;
  stop: () => void;
}) {
  const scene = TABLE_PERFORMANCES[id];
  return (
    <div className="absolute inset-0 z-10 flex flex-col items-center overflow-hidden rounded-mochi bg-peach-soft px-2 pb-2 pt-1">
      <div role="img" aria-label={scene.label}
        className="flex min-h-0 w-full flex-1 justify-center">
        {"clip" in scene ? <TableClipPlayer key={String(still)} scene={scene} imageUrl={card.imageUrl} still={still} stop={stop} />
          : "atlas" in scene ? <TableScenePlayer scene={scene} imageUrl={card.imageUrl} still={still} stop={stop} />
          : id === "apple" ? <AppleToss still={still} />
            : <CocoaDive still={still} imageUrl={card.imageUrl} />}
      </div>
      <button type="button" onClick={stop} aria-label="식탁으로 돌아가기"
        className="absolute right-2 top-2 grid size-8 place-items-center rounded-full bg-cream-50 text-lg text-cocoa">
        ×
      </button>
    </div>
  );
}
