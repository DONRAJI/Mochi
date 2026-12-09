export const TABLE_SEATS = 4;

/** 오래된 저장 데이터와 더는 소장하지 않은 카드를 빈 자리로 복원한다. */
export function readTable(value: string | null, owned: ReadonlySet<string>): (string | null)[] {
  let saved: unknown;
  try {
    saved = JSON.parse(value ?? "null");
  } catch {
    saved = null;
  }

  const seen = new Set<string>();
  return Array.from({ length: TABLE_SEATS }, (_, index) => {
    const id = Array.isArray(saved) ? saved[index] : null;
    if (typeof id !== "string" || !owned.has(id) || seen.has(id)) return null;
    seen.add(id);
    return id;
  });
}

/** 이미 놓인 모찌는 새 자리의 모찌와 자리를 바꾼다. */
export function placeTableCard(seats: (string | null)[], seat: number, cardId: string | null) {
  const next = [...seats];
  if (seat < 0 || seat >= next.length) return next;
  const previousSeat = cardId === null ? -1 : next.indexOf(cardId);
  if (previousSeat >= 0) next[previousSeat] = next[seat];
  next[seat] = cardId;
  return next;
}

/** 선택 순서대로 빈 자리를 채우고, 기존에 놓인 모찌의 자리는 유지한다. */
export function toggleTableCard(seats: (string | null)[], cardId: string) {
  const previous = seats.indexOf(cardId);
  const seat = previous >= 0 ? previous : seats.indexOf(null);
  return placeTableCard(seats, seat, previous >= 0 ? null : cardId);
}
