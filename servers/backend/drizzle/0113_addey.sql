-- The new Addey: tags, destination history, saved drafts, destination health,
-- campaign colours, per-brand settings, and keeping deleted addresses safe.

ALTER TABLE "short_links" ADD COLUMN IF NOT EXISTS "tags" text[] DEFAULT '{}' NOT NULL;
--> statement-breakpoint
-- The highest click milestone already announced (100, 1000, 10000). Codes past
-- one before this existed start there, so nobody is told old news.
ALTER TABLE "short_links" ADD COLUMN IF NOT EXISTS "clicks_milestone" integer DEFAULT 0 NOT NULL;
--> statement-breakpoint
UPDATE "short_links" SET "clicks_milestone" = CASE
    WHEN "click_count" >= 10000 THEN 10000
    WHEN "click_count" >= 1000 THEN 1000
    ELSE 100 END
  WHERE "click_count" >= 100 AND "clicks_milestone" = 0;
--> statement-breakpoint
-- The page a live code opens is checked every few minutes. Two failures in a row
-- means down; one success clears it. See modules/short-links/health.ts.
ALTER TABLE "short_links" ADD COLUMN IF NOT EXISTS "failed_checks" integer DEFAULT 0 NOT NULL;
--> statement-breakpoint
ALTER TABLE "short_links" ADD COLUMN IF NOT EXISTS "failing_since" timestamptz;
--> statement-breakpoint
ALTER TABLE "short_links" ADD COLUMN IF NOT EXISTS "failure" text;
--> statement-breakpoint
ALTER TABLE "link_destination_windows" ADD COLUMN IF NOT EXISTS "color" text;
--> statement-breakpoint
-- Every page a code has pointed to, the first one included.
CREATE TABLE IF NOT EXISTS "link_destination_changes" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "link_id" uuid NOT NULL REFERENCES "short_links"("id") ON DELETE CASCADE,
  "destination_url" text NOT NULL,
  "actor_user_id" uuid REFERENCES "users"("id") ON DELETE SET NULL,
  "created_at" timestamptz DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "link_destination_changes_link_idx"
  ON "link_destination_changes" ("link_id", "created_at" DESC);
--> statement-breakpoint
INSERT INTO "link_destination_changes" ("link_id", "destination_url", "actor_user_id", "created_at")
  SELECT l."id", l."destination_url", l."created_by_user_id", l."created_at"
  FROM "short_links" l
  WHERE l."kind" = 'link' AND l."destination_url" IS NOT NULL
    AND NOT EXISTS (SELECT 1 FROM "link_destination_changes" c WHERE c."link_id" = l."id");
--> statement-breakpoint
-- Work that isn't complete enough to be a code yet: a link with no page, a
-- half-planned campaign, a pasted list with rows to fix. `content` is the form as
-- it was left. Nothing here holds an address or costs anything.
CREATE TABLE IF NOT EXISTS "link_drafts" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "brand_id" uuid NOT NULL REFERENCES "brands"("id") ON DELETE CASCADE,
  "kind" text NOT NULL,
  "name" text NOT NULL,
  "content" jsonb NOT NULL,
  "created_by_user_id" uuid REFERENCES "users"("id") ON DELETE SET NULL,
  "created_at" timestamptz DEFAULT now() NOT NULL,
  "updated_at" timestamptz DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "link_drafts_brand_idx" ON "link_drafts" ("brand_id", "updated_at" DESC);
--> statement-breakpoint
-- Addresses of deleted codes that were once live and may be in print. Nobody
-- else can claim one for 90 days, and scanners are told whose code it was.
CREATE TABLE IF NOT EXISTS "retired_slugs" (
  "slug" text PRIMARY KEY,
  "brand_id" uuid REFERENCES "brands"("id") ON DELETE SET NULL,
  "retired_at" timestamptz DEFAULT now() NOT NULL
);
--> statement-breakpoint
-- A brand's Addey settings. No row = the defaults.
CREATE TABLE IF NOT EXISTS "link_settings" (
  "brand_id" uuid PRIMARY KEY REFERENCES "brands"("id") ON DELETE CASCADE,
  "branded_paused_page" boolean DEFAULT true NOT NULL,
  "paused_website" text,
  "paused_phone" text,
  "email_campaign_switch" boolean DEFAULT true NOT NULL,
  "email_destination_down" boolean DEFAULT true NOT NULL,
  "email_milestones" boolean DEFAULT true NOT NULL,
  "email_weekly_summary" boolean DEFAULT true NOT NULL,
  "email_editors" boolean DEFAULT false NOT NULL,
  "updated_at" timestamptz DEFAULT now() NOT NULL
);
--> statement-breakpoint
-- No policies: all four are read through the server, which checks access.
ALTER TABLE "link_destination_changes" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "link_drafts" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "retired_slugs" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "link_settings" ENABLE ROW LEVEL SECURITY;
