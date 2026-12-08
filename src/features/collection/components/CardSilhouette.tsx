import { cn } from "@/lib/utils";

/** 기존 투명 카드의 알파로 윤곽만 그린다. */
export function CardSilhouette({ imageUrl, className }: { imageUrl: string; className?: string }) {
  const mask = `url(${JSON.stringify(imageUrl)})`;
  return (
    <span
      aria-hidden="true"
      className={cn("block shrink-0 bg-cocoa opacity-40", className)}
      style={{
        maskImage: mask,
        maskSize: "contain",
        maskPosition: "center",
        maskRepeat: "no-repeat",
        WebkitMaskImage: mask,
        WebkitMaskSize: "contain",
        WebkitMaskPosition: "center",
        WebkitMaskRepeat: "no-repeat",
      }}
    />
  );
}
