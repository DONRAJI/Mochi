-- 묶음 기록(다시 먹을 한 끼)의 재시도 중복 방지 키 — 같은 저장 요청은 한 번만 처리한다(PRD 13.5-2).
-- 추가형: 기존 행은 NULL, 유니크 인덱스는 NULL을 서로 다르게 본다.
ALTER TABLE "meal_records" ADD COLUMN "request_key" TEXT;
CREATE UNIQUE INDEX "meal_records_user_id_request_key_key" ON "meal_records"("user_id", "request_key");
