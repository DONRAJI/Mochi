import { mealFeelingSchema } from "@/features/record/types";
import { setMealFeeling } from "@/server/services/record.service";
import { getSessionUserId } from "@/server/auth/session";
import { ok, fail, toErrorResponse } from "@/lib/api-response";
import { messages } from "@/lib/messages";

/** PATCH /api/records/meals/feeling — 방금 먹은 한 끼에 든든·적당·허전(선택, PRD 13.5-3). 인증 필수. */
export async function PATCH(request: Request) {
  try {
    const userId = await getSessionUserId();
    if (!userId) return fail("UNAUTHORIZED", messages.error.UNAUTHORIZED, 401);

    const body = await request.json().catch(() => null);
    const parsed = mealFeelingSchema.safeParse(body);
    if (!parsed.success) {
      return fail("VALIDATION", parsed.error.issues[0]?.message ?? messages.error.VALIDATION, 400);
    }

    return ok(await setMealFeeling(userId, parsed.data));
  } catch (error) {
    return toErrorResponse(error);
  }
}
