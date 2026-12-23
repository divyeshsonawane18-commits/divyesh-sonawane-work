CREATE TABLE IF NOT EXISTS radar_cache (
  cache_key TEXT PRIMARY KEY NOT NULL,
  at INTEGER NOT NULL,
  payload TEXT NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS radar_cache_at_idx ON radar_cache(at);
