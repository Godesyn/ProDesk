-- The new ProDesk home: which apps a brand has added, the Records feed, and
-- "has this code ever been live".

-- Apps the brand has added ('addey', 'sigkitt'). Adding one is free: it only
-- moves the app from "Discover apps" to "Your apps".
ALTER TABLE "brands" ADD COLUMN IF NOT EXISTS "desk_apps" text[] DEFAULT '{}' NOT NULL;
--> statement-breakpoint
-- Schedules and the weekly summary run on the brand's clock. NULL = not chosen
-- yet, read as Australia/Sydney (see modules/desk/time-zone.ts).
ALTER TABLE "brands" ADD COLUMN IF NOT EXISTS "time_zone" text;
--> statement-breakpoint
-- Brands already using an app have, in effect, added it.
UPDATE "brands" b SET "desk_apps" = array_append(b."desk_apps", 'addey')
  WHERE NOT ('addey' = ANY (b."desk_apps"))
    AND EXISTS (SELECT 1 FROM "short_links" l WHERE l."brand_id" = b."id");
--> statement-breakpoint
UPDATE "brands" b SET "desk_apps" = array_append(b."desk_apps", 'sigkitt')
  WHERE NOT ('sigkitt' = ANY (b."desk_apps"))
    AND EXISTS (SELECT 1 FROM "signature_members" m WHERE m."brand_id" = b."id");
--> statement-breakpoint
-- Set the first time a code is switched on, never cleared. Codes left off for 30
-- days are deleted to free their address, but a draft that was never live must
-- not be: nobody has printed it and nobody was warned.
ALTER TABLE "short_links" ADD COLUMN IF NOT EXISTS "first_live_at" timestamptz;
--> statement-breakpoint
UPDATE "short_links" SET "first_live_at" = "created_at"
  WHERE "first_live_at" IS NULL AND ("is_active" OR "billed_price_id" IS NOT NULL);
--> statement-breakpoint
-- What happened in a brand, newest first: a code went live, a teammate joined.
-- `dedupe_key` makes "this happened" safe to write from a job that runs twice.
CREATE TABLE IF NOT EXISTS "desk_records" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "brand_id" uuid NOT NULL REFERENCES "brands"("id") ON DELETE CASCADE,
  "app" text NOT NULL,
  "kind" text NOT NULL,
  "title" text NOT NULL,
  "needs_attention" boolean DEFAULT false NOT NULL,
  "path" text,
  "actor_user_id" uuid REFERENCES "users"("id") ON DELETE SET NULL,
  "dedupe_key" text,
  "created_at" timestamptz DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "desk_records_brand_created_idx"
  ON "desk_records" ("brand_id", "created_at" DESC);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "desk_records_dedupe_uniq"
  ON "desk_records" ("brand_id", "dedupe_key");
--> statement-breakpoint
-- "Mark all read": everything up to `read_at` is read, per person and brand.
CREATE TABLE IF NOT EXISTS "desk_record_reads" (
  "user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "brand_id" uuid NOT NULL REFERENCES "brands"("id") ON DELETE CASCADE,
  "read_at" timestamptz DEFAULT now() NOT NULL,
  PRIMARY KEY ("user_id", "brand_id")
);
--> statement-breakpoint
-- No policies: both are read through the server, which checks what each person
-- may see. A record can name a teammate or an invoice, so the anon key gets none.
ALTER TABLE "desk_records" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "desk_record_reads" ENABLE ROW LEVEL SECURITY;
