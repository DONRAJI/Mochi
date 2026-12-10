"use client";

import Image from "next/image";
import { useEffect, useState } from "react";

export function TableClipPlayer({ scene, imageUrl, still, stop }: {
  scene: { clip: string; clipMs: number; poster: string };
  imageUrl: string;
  still: boolean;
  stop: () => void;
}) {
  const [animationUrl, setAnimationUrl] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (still) return;
    const controller = new AbortController();
    let objectUrl: string | undefined;

    // The browser can cache the file, while each object URL gets its own playback position.
    void fetch(scene.clip, { signal: controller.signal }).then((response) => {
      if (!response.ok) throw new Error("Could not load the table animation");
      return response.blob();
    }).then((blob) => {
      if (controller.signal.aborted) return;
      objectUrl = URL.createObjectURL(blob);
      setAnimationUrl(objectUrl);
    }).catch(() => {
      if (!controller.signal.aborted) setFailed(true);
    });

    return () => {
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [scene.clip, still]);

  useEffect(() => {
    if (still || (!loaded && !failed)) return;
    const timer = window.setTimeout(stop, failed ? 2500 : scene.clipMs);
    return () => window.clearTimeout(timer);
  }, [failed, loaded, scene.clipMs, still, stop]);

  return (
    <div className="relative aspect-square h-full">
      {!still && !failed && animationUrl ? (
        <Image src={animationUrl} alt="" fill sizes="168px" loading="eager" unoptimized
          onLoad={() => setLoaded(true)} onError={() => setFailed(true)} />
      ) : (
        <Image src={still || failed ? scene.poster : imageUrl} alt="" fill sizes="168px" loading="eager" unoptimized />
      )}
    </div>
  );
}
