INSERT INTO "mochi_cards" ("id", "name", "rarity", "image_url", "flavor", "food_theme", "sort_order")
VALUES
    ('gingerbread', '진저브레드 모찌', 'seasonal', '/mochi-cards/gingerbread.webp', '쿠키 친구랑 인사해요. 함께라서 더 포근해요 🍪', '진저브레드', 101),
    ('hot-cocoa', '핫코코아 모찌', 'seasonal', '/mochi-cards/hot-cocoa.webp', '마시멜로 두 개를 퐁당. 따뜻하게 한 모금 할까요? ☕', '핫코코아', 102),
    ('bungeoppang', '붕어빵 모찌', 'seasonal', '/mochi-cards/bungeoppang.webp', '따끈따끈한 붕어빵이에요. 꼬리까지 바삭해요 🐟', '붕어빵', 103),
    ('hotteok', '호떡 모찌', 'seasonal', '/mochi-cards/hotteok.webp', '노릇한 호떡 속에 달콤한 한 입이 숨어 있어요 🍯', '호떡', 104)
ON CONFLICT ("id") DO NOTHING;
