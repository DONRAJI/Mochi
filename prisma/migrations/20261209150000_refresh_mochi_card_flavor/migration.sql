-- 레어·에픽 카드 그림 개편(2026-12-09)에 맞춰 플레이버 문구를 새 동작으로 갱신 (데이터만, 스키마 변경 없음).
UPDATE "mochi_cards" AS card
SET "flavor" = texts.flavor
FROM (VALUES
  ('shrimp', '탱글탱글 새우를 번쩍 들었어요. 조금 특별한 날 🦐'),
  ('cheese', '한 입 물었더니 치즈가 쭉 늘어나요. 기분 좋은 발견! 🧀'),
  ('banana', '껍질을 살살 벗겼어요. 달콤하게 기운이 쑥 나요 🍌'),
  ('corn', '옥수수를 한 줄씩 톡톡 냠냠. 기분까지 노란빛 🌽'),
  ('salmon', '연어를 도톰하게 썰고 있어요. 영양 가득 든든해요 🍣'),
  ('avocado', '아보카도를 꾹꾹 으깨요. 부드러운 초록 크림 완성 🥑'),
  ('steak', '팬 위에서 스테이크를 휙! 육즙 가득 든든한 날 🥩'),
  ('sweet-potato', '군고구마를 반으로 쪼갰더니 김이 모락모락. 마음까지 따뜻 🍠')
) AS texts(id, flavor)
WHERE card.id = texts.id;
