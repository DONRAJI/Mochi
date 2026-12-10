import { addPlansSchema } from "@/features/recommend/plan";
import { addPlans } from "@/server/services/plan.service";
import { getSessionUserId } from "@/server/auth/session";
import { created, fail, toErrorResponse } from "@/lib/api-response";
import { messages } from "@/lib/messages";

/** POST /api/recommend/plan/batch — '다시 먹을 한 끼'를 오늘 계획의 한 끼니에 한 번에 담기(PRD 13.5-2). */
export async function POST(request: Request) {
  try {
    const userId = await getSessionUserId();
    if (!userId) return fail("UNAUTHORIZED", messages.error.UNAUTHORIZED, 401);

    const body = await request.json().catch(() => null);
    const parsed = addPlansSchema.safeParse(body);
    if (!parsed.success) {
      return fail("VALIDATION", parsed.error.issues[0]?.message ?? messages.error.VALIDATION, 400);
    }

    return created(await addPlans(userId, parsed.data));
  } catch (error) {
    return toErrorResponse(error);
  }
}
