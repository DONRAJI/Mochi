ALTER TABLE "users"
  ADD COLUMN "season_draw_key" TEXT,
  ADD COLUMN "season_draw_misses" INTEGER NOT NULL DEFAULT 0;
