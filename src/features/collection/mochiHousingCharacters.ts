import type { MochiCardResponse } from "./types";

function roomImages(id: string) {
  const path = `/mochi/table/room-${id}`;
  return { front: `${path}.webp`, side: `${path}-side.webp`, back: `${path}-back.webp` };
}

export const ROOM_CHARACTERS = {
  ramen: { images: roomImages("ramen"), line: "면 한 입 먹어볼까요?", duration: 3900, travel: "glide" },
  hotteok: { images: roomImages("hotteok"), line: "달콤한 호떡 냄새가 나요!", duration: 2700, travel: "hop" },
  apple: { images: roomImages("apple"), line: "빙글 돌아도 놓치지 않아요!", duration: 3450, travel: "hop" },
  "hot-cocoa": { images: roomImages("hot-cocoa"), line: "앗, 코코아가 볼에 묻었어요!", duration: 3750, travel: "glide" },
} as const;

export type RoomCharacterId = keyof typeof ROOM_CHARACTERS;
export type RoomCard = MochiCardResponse & { id: RoomCharacterId };

export function hasRoomCharacter(card: MochiCardResponse): card is RoomCard {
  return Object.hasOwn(ROOM_CHARACTERS, card.id);
}
