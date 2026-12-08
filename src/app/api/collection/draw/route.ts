import { drawMochiCard } from "@/server/services/collection.service";
import { getSessionUserId } from "@/server/auth/session";
import { ok, fail, toErrorResponse } from "@/lib/api-response";
import { messages } from "@/lib/messages";
import { checkRateLimit } from "@/server/auth/rate-limit";
import { isCardSeasonId } from "@/features/collection/cardSeason";

/** POST /api/collection/draw — 모찌 카드 1회 뽑기(씨앗 차감). 인증 필수. */
export async function POST(request: Request) {
  try {
    const userId = await getSessionUserId();
    if (!userId) return fail("UNAUTHORIZED", messages.error.UNAUTHORIZED, 401);
    // 뽑기 남용 방지 — 유저당 분당 제한(security.md §5).
    if (!(await checkRateLimit(`draw:${userId}`, 30, 60_000))) {
      return fail("RATE_LIMITED", messages.error.RATE_LIMITED, 429);
    }
    const pool = new URL(request.url).searchParams.get("pool") ?? "standard";
    if (pool !== "standard" && !isCardSeasonId(pool)) {
      return fail("VALIDATION", "뽑기 종류를 다시 골라 주세요.");
    }
    return ok(await drawMochiCard(userId, pool));
  } catch (error) {
    return toErrorResponse(error);
  }
}
