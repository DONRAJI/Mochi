import { listMealCombos } from "@/server/services/record.service";
import { getSessionUserId } from "@/server/auth/session";
import { ok, fail, toErrorResponse } from "@/lib/api-response";
import { messages } from "@/lib/messages";

/** GET /api/records/frequent — 다시 먹을 한 끼(최근 끼니 조합, 홈 '다음 한 끼', PRD 13.5-2). 인증 필수. */
export async function GET() {
  try {
    const userId = await getSessionUserId();
    if (!userId) return fail("UNAUTHORIZED", messages.error.UNAUTHORIZED, 401);
    return ok(await listMealCombos(userId));
  } catch (error) {
    return toErrorResponse(error);
  }
}
