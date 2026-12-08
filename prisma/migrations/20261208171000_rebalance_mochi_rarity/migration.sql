UPDATE "mochi_cards" AS card
SET "rarity" = ranks.rarity, "sort_order" = ranks.position
FROM (VALUES
  ('tofu', 'common'::"Rarity", 1), ('egg', 'common', 2),
  ('milk', 'common', 3), ('cabbage', 'common', 4),
  ('apple', 'common', 5), ('carrot', 'common', 6),
  ('broccoli', 'common', 7), ('tomato', 'common', 8),
  ('shrimp', 'rare', 9), ('cheese', 'rare', 10),
  ('banana', 'rare', 11), ('corn', 'rare', 12),
  ('salmon', 'epic', 13), ('avocado', 'epic', 14),
  ('steak', 'epic', 15), ('sweet-potato', 'epic', 16),
  ('bibimbap', 'legendary', 17), ('ramen', 'legendary', 18),
  ('bento', 'legendary', 19), ('dessert', 'legendary', 20)
) AS ranks(id, rarity, position)
WHERE card.id = ranks.id;

UPDATE "collection_entries" AS entry
SET "rarity" = card.rarity
FROM "mochi_cards" AS card
WHERE entry.type = 'mochi'
  AND entry.ref_id = card.id
  AND card.id IN ('broccoli', 'tomato', 'banana', 'corn');
