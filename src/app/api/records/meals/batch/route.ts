import { markMealsSchema } from "@/features/record/types";
import { markMealsEaten } from "@/server/services/record.service";
import { getSessionUserId } from "@/server/auth/session";
import { created, fail, toErrorResponse } from "@/lib/api-response";
import { messages } from "@/lib/messages";

/**
 * POST /api/records/meals/batch — '다시 먹을 한 끼'를 지금 먹었어요(여러 항목을 한 끼로, PRD 13.5-2).
 * 전부 남거나 하나도 안 남는다. 같은 requestKey는 한 번만 처리한다. 인증 필수.
 */
export async function POST(request: Request) {
  try {
    const userId = await getSessionUserId();
    if (!userId) return fail("UNAUTHORIZED", messages.error.UNAUTHORIZED, 401);

    const body = await request.json().catch(() => null);
    const parsed = markMealsSchema.safeParse(body);
    if (!parsed.success) {
      return fail("VALIDATION", parsed.error.issues[0]?.message ?? messages.error.VALIDATION, 400);
    }

    return created(await markMealsEaten(userId, parsed.data));
  } catch (error) {
    return toErrorResponse(error);
  }
}
