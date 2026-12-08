"use client";

import Image from "next/image";
import { motion } from "framer-motion";
import { useEffect, useState } from "react";
import type { MochiState } from "@/types/mochi";
import { cn } from "@/lib/utils";
import { mochiSpriteSrc } from "@/features/mochi/season";

interface MochiAvatarProps {
  state?: MochiState;
  className?: string;
  priority?: boolean;
}

/**
 * 모찌 캐릭터 (실제 아트). 진행도는 숫자가 아니라 표정/상태로 표현한다 (불변 #2).
 * 상태별 스프라이트: public/mochi/<state>.png (happy·sleepy·idle·cheer).
 * 시즌(크리스마스·새해·설)엔 그림이 준비된 포즈만 시즌 옷으로 바뀐다 — features/mochi/season.ts.
 * 부드러운 idle 바운스로 살아있는 느낌. 볼터치·복숭아 장식은 아트에 포함됨.
 */
export function MochiAvatar({ state = "idle", className, priority = false }: MochiAvatarProps) {
  const [mountedAt, setMountedAt] = useState<number | null>(null);

  // 정적 페이지는 빌드 날짜로 굳으므로, 시즌은 브라우저에서 화면이 붙은 뒤 오늘 날짜로 정한다.
  useEffect(() => {
    setMountedAt(Date.now());
  }, []);

  const src = mountedAt === null ? null : mochiSpriteSrc(state, mountedAt);
  const label = src?.endsWith("/bow.png") ? "세배하는 모찌" : `모찌 (${state})`;

  return (
    <motion.div
      animate={{ y: [0, -6, 0] }}
      transition={{ duration: 2.4, repeat: Infinity, ease: "easeInOut" }}
      className={cn("relative h-40 w-40", className)}
      aria-label={label}
    >
      {/* 날짜(시즌)가 정해지기 전엔 그리지 않는다 — 기본 그림을 먼저 그리면 산타로 바뀌는 순간이 보인다.
          자리(h-40 w-40)는 그대로라 레이아웃은 안 튀고, 정해지면 살짝 나타난다. */}
      {src && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.2, ease: "easeOut" }}
          className="absolute inset-0"
        >
          <Image
            src={src}
            alt={label}
            fill
            sizes="160px"
            priority={priority}
            draggable={false}
            className="select-none object-contain"
          />
        </motion.div>
      )}
    </motion.div>
  );
}
