import Image from "next/image";
import { cn } from "@/lib/utils";
import { emojiForIngredient, imageForIngredient } from "../ingredients";

const sizes = {
  shelf: { emoji: "text-sm", box: "size-5", image: 16 },
  picker: { emoji: "text-2xl", box: "size-8", image: 28 },
  grid: { emoji: "text-3xl", box: "size-9", image: 32 },
} as const;

/** 재료명은 옆에 따로 표시하므로 그림과 이모지는 장식으로 처리한다. */
export function IngredientIcon({
  name,
  emoji,
  size,
}: {
  name: string;
  emoji?: string;
  size: keyof typeof sizes;
}) {
  const src = imageForIngredient(name);
  const appearance = sizes[size];

  return src ? (
    <span
      aria-hidden="true"
      className={cn("inline-flex shrink-0 items-center justify-center", appearance.box)}
    >
      <Image src={src} alt="" width={appearance.image} height={appearance.image} unoptimized />
    </span>
  ) : (
    <span aria-hidden="true" className={appearance.emoji}>
      {emoji ?? emojiForIngredient(name)}
    </span>
  );
}
