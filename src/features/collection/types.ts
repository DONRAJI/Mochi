/** 모찌 뽑기 카드 한 장 (PRD 12). 미획득이면 acquired=false·count=0(실루엣 티저). */
export interface MochiCardResponse {
  id: string;
  name: string;
  rarity: string;
  imageUrl: string;
  flavor: string;
  acquired: boolean;
  count: number; // 중복 친밀도(보유 수)
  acquiredAt: string | null;
}

/** 모찌 도감 전체 — 씨앗·뽑기비용 + 카드 그리드. */
export interface MochiCollectionResponse {
  seeds: number;
  drawCost: number;
  total: number;
  acquired: number;
  cards: MochiCardResponse[];
  /** 지금 시즌 카드 + 지난 시즌에 모은 카드. inSeason=지금 뽑기에서 나올 수 있음 */
  seasonalCards: (MochiCardResponse & { inSeason: boolean })[];
  /** 지금 열린 시즌 이름("크리스마스 · 겨울 간식"), 시즌이 아니면 null */
  seasonLabel: string | null;
}

/** 뽑기 결과 — 카드 + 신규 여부 + 중복 환급 + 남은 씨앗. */
export interface DrawResultResponse {
  card: MochiCardResponse;
  isNew: boolean;
  refund: number;
  seedsLeft: number;
}
