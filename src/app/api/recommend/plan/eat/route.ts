import { eatPlansSchema } from "@/features/recommend/plan";
import { eatPlans } from "@/server/services/plan.service";
import { getSessionUserId } from "@/server/auth/session";
import { ok, fail, toErrorResponse } from "@/lib/api-response";
import { messages } from "@/lib/messages";

/** POST /api/recommend/plan/eat — 같은 끼니로 묶인 오늘 계획들을 '먹었어요' 한 번에(PRD 13.5-2). */
export async function POST(request: Request) {
  try {
    const userId = await getSessionUserId();
    if (!userId) return fail("UNAUTHORIZED", messages.error.UNAUTHORIZED, 401);

    const body = await request.json().catch(() => null);
    const parsed = eatPlansSchema.safeParse(body);
    if (!parsed.success) {
      return fail("VALIDATION", parsed.error.issues[0]?.message ?? messages.error.VALIDATION, 400);
    }

    return ok(await eatPlans(userId, parsed.data.ids));
  } catch (error) {
    return toErrorResponse(error);
  }
}
