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
  bibimbap: { images: roomImages("bibimbap"), line: "골고루 쓱쓱 비벼 볼까요?", duration: 3550, travel: "glide" },
  bento: { images: roomImages("bento"), line: "오늘은 달걀말이부터 먹을래요.", duration: 3200, travel: "glide" },
  dessert: { images: roomImages("dessert"), line: "크림을 한 바퀴 더!", duration: 3500, travel: "hop" },
  gingerbread: { images: roomImages("gingerbread"), line: "쿠키 친구도 안녕!", duration: 3100, travel: "hop" },
  bungeoppang: { images: roomImages("bungeoppang"), line: "반을 가르니 팥이 보여요!", duration: 3450, travel: "hop" },
  salmon: { images: roomImages("salmon"), line: "연어를 도톰하게 썰어요.", duration: 3550, travel: "hop" },
  avocado: { images: roomImages("avocado"), line: "잘 익었어요. 부드럽게 꾹꾹!", duration: 3300, travel: "hop" },
  steak: { images: roomImages("steak"), line: "팬을 살짝 들고, 한 번에 휙!", duration: 3450, travel: "hop" },
  "sweet-potato": { images: roomImages("sweet-potato"), line: "속이 노랗고 따끈해요.", duration: 3500, travel: "hop" },
  shrimp: { images: roomImages("shrimp"), line: "탱글한 새우를 번쩍!", duration: 3100, travel: "hop" },
  cheese: { images: roomImages("cheese"), line: "한 입 물었더니 쭉 늘어나요!", duration: 3550, travel: "hop" },
  banana: { images: roomImages("banana"), line: "껍질을 살살 벗겨 볼게요.", duration: 3350, travel: "hop" },
  corn: { images: roomImages("corn"), line: "옥수수 한 줄씩, 톡톡 냠냠.", duration: 3550, travel: "hop" },
  tofu: { images: roomImages("tofu"), line: "말랑한 두부도 빙그르르!", duration: 3200, travel: "hop" },
  egg: { images: roomImages("egg"), line: "노른자를 떨어뜨리지 않게 휙!", duration: 3400, travel: "hop" },
  milk: { images: roomImages("milk"), line: "우유를 한 모금 홀짝.", duration: 3250, travel: "hop" },
  cabbage: { images: roomImages("cabbage"), line: "양배추 잎으로 살랑살랑.", duration: 3450, travel: "hop" },
  carrot: { images: roomImages("carrot"), line: "영차, 당근을 뽑았어요!", duration: 3400, travel: "hop" },
  broccoli: { images: roomImages("broccoli"), line: "브로콜리 꽃다발이에요!", duration: 3250, travel: "hop" },
  tomato: { images: roomImages("tomato"), line: "토마토가 데굴데굴 굴러요.", duration: 3300, travel: "hop" },
} as const;

export type RoomCharacterId = keyof typeof ROOM_CHARACTERS;
export type RoomCard = MochiCardResponse & { id: RoomCharacterId };

export function hasRoomCharacter(card: MochiCardResponse): card is RoomCard {
  return Object.hasOwn(ROOM_CHARACTERS, card.id);
}
