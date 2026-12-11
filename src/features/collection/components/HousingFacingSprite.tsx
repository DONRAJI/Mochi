"use client";

import Image from "next/image";
import { animate, motion, useMotionValue, useTransform, type MotionValue } from "framer-motion";
import { useEffect, useState } from "react";
import { HOUSING_FRONT, housingViewOpacity, nearestFacingAngle, type HousingFacing } from "../mochiHousingFacing";

const VIEWS = [
  { key: "front-right", view: "front", mirrored: true },
  { key: "side-right", view: "side", mirrored: true },
  { key: "back-right", view: "back", mirrored: true },
  { key: "back-left", view: "back", mirrored: false },
  { key: "side-left", view: "side", mirrored: false },
  { key: "front-left", view: "front", mirrored: false },
] as const;

type SpriteView = typeof VIEWS[number];

function FacingLayer({ angle, index, view, src, onLoad }: {
  angle: MotionValue<number>;
  index: number;
  view: SpriteView;
  src: string;
  onLoad?: () => void;
}) {
  const opacity = useTransform(angle, (value) => housingViewOpacity(value, index));
  return (
    <motion.span className="pointer-events-none absolute inset-0" style={{ opacity, scaleX: view.mirrored ? -1 : 1 }}>
      <Image src={src} alt="" fill sizes="80px" loading="eager" draggable={false}
        className="select-none object-contain" onLoad={onLoad} />
    </motion.span>
  );
}

export function HousingFacingSprite({ images, facing, seconds, still }: {
  images: { front: string; side: string; back: string };
  facing: HousingFacing;
  seconds: number;
  still: boolean;
}) {
  const angle = useMotionValue<number>(HOUSING_FRONT);
  const [sideReady, setSideReady] = useState(false);
  const [backReady, setBackReady] = useState(false);
  const ready = sideReady && backReady;

  useEffect(() => {
    if (still || !ready) {
      angle.set(HOUSING_FRONT);
      return;
    }
    const current = angle.get();
    const target = nearestFacingAngle(current, facing);
    const turn = animate(angle, target, { duration: seconds || .2, ease: "easeInOut" });
    return () => turn.stop();
  }, [angle, facing, ready, seconds, still]);

  if (still) {
    return <Image src={images.front} alt="" fill sizes="80px" draggable={false} className="select-none object-contain" />;
  }

  return VIEWS.map((view, index) => (
    <FacingLayer key={view.key} index={index} view={view} angle={angle} src={images[view.view]}
      onLoad={view.view === "side" ? () => setSideReady(true) : view.view === "back" ? () => setBackReady(true) : undefined} />
  ));
}
