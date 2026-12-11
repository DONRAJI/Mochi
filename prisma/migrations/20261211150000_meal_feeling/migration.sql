-- 먹고 나서 한 탭(든든·적당·허전, 선택) — 다음 한 끼를 고를 때 다시 쓴다(PRD 13.5-3).
-- 추가형: 새 타입 + nullable 칼럼. 기존 행은 NULL(반응 없음).
CREATE TYPE "MealFeeling" AS ENUM ('full', 'okay', 'light');
ALTER TABLE "meal_records" ADD COLUMN "feeling" "MealFeeling";
