-- The new SigKitt: who is in which department and whether they have installed,
-- campaigns per department with banners we serve ourselves, versions of your own
-- signature, per-brand settings, and how many seats a brand had over time.

-- What a department's signature looks like, where that differs from the brand kit.
-- The kit's own columns are read by the whole suite, so restyling a signature must
-- not repaint the brand. See modules/signatures/content.ts.
ALTER TABLE "brand_kits" ADD COLUMN IF NOT EXISTS "design" jsonb;
--> statement-breakpoint
-- Anyone who installed before this still has the old look in their email app.
ALTER TABLE "brand_kits" ADD COLUMN IF NOT EXISTS "design_changed_at" timestamptz;
--> statement-breakpoint
-- What the design was before the Strategist's last change, for "Undo".
ALTER TABLE "brand_kits" ADD COLUMN IF NOT EXISTS "undo" jsonb;
--> statement-breakpoint
-- Null = the brand's default department.
ALTER TABLE "signature_members" ADD COLUMN IF NOT EXISTS "department_id" uuid REFERENCES "brand_kits"("id") ON DELETE SET NULL;
--> statement-breakpoint
-- A look of their own, on top of the department's. Null = just the department's.
ALTER TABLE "signature_members" ADD COLUMN IF NOT EXISTS "design" jsonb;
--> statement-breakpoint
-- The secret in their install link. Never put it in a signature: every reader would have it.
ALTER TABLE "signature_members" ADD COLUMN IF NOT EXISTS "install_key" uuid DEFAULT gen_random_uuid() NOT NULL;
--> statement-breakpoint
ALTER TABLE "signature_members" ADD COLUMN IF NOT EXISTS "steps_sent_at" timestamptz;
--> statement-breakpoint
ALTER TABLE "signature_members" ADD COLUMN IF NOT EXISTS "opened_at" timestamptz;
--> statement-breakpoint
ALTER TABLE "signature_members" ADD COLUMN IF NOT EXISTS "installed_at" timestamptz;
--> statement-breakpoint
ALTER TABLE "signature_members" ADD COLUMN IF NOT EXISTS "installed_app" text;
--> statement-breakpoint
ALTER TABLE "signature_members" ADD COLUMN IF NOT EXISTS "reminders" integer DEFAULT 0 NOT NULL;
--> statement-breakpoint
-- Set while SigKitt is off the brand. An inactive seat without it is waiting for a card.
ALTER TABLE "signature_members" ADD COLUMN IF NOT EXISTS "paused_at" timestamptz;
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "signature_members_install_key_unique" ON "signature_members" ("install_key");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "signature_members_department_idx" ON "signature_members" ("department_id");
--> statement-breakpoint
-- A click from someone's signature means it is in their email app.
UPDATE "signature_members" m SET "installed_at" = e."first"
  FROM (
    SELECT "member_id", min("created_at") AS "first" FROM "signature_analytics_events"
    WHERE "member_id" IS NOT NULL AND NOT "is_bot" GROUP BY 1
  ) e
  WHERE m."id" = e."member_id" AND m."installed_at" IS NULL;
--> statement-breakpoint
-- Null = every department.
ALTER TABLE "signature_campaigns" ADD COLUMN IF NOT EXISTS "department_ids" uuid[];
--> statement-breakpoint
ALTER TABLE "signature_campaigns" ADD COLUMN IF NOT EXISTS "is_draft" boolean DEFAULT false NOT NULL;
--> statement-breakpoint
-- How many times an email app has asked us for this campaign's banner.
ALTER TABLE "signature_campaigns" ADD COLUMN IF NOT EXISTS "views" integer DEFAULT 0 NOT NULL;
--> statement-breakpoint
UPDATE "signature_campaigns" c SET "department_ids" = ARRAY[c."signature_brand_id"]
  FROM "brand_kits" k
  WHERE k."id" = c."signature_brand_id" AND NOT k."is_default" AND c."department_ids" IS NULL;
--> statement-breakpoint
-- A banner can have its own link; otherwise it goes where the campaign goes.
ALTER TABLE "signature_campaign_banners" ADD COLUMN IF NOT EXISTS "link_url" text;
--> statement-breakpoint
ALTER TABLE "signature_analytics_events" ADD COLUMN IF NOT EXISTS "banner_id" uuid REFERENCES "signature_campaign_banners"("id") ON DELETE SET NULL;
--> statement-breakpoint
-- Versions of someone's own signature. At most one is the one they use.
ALTER TABLE "saved_signatures" ADD COLUMN IF NOT EXISTS "member_id" uuid REFERENCES "signature_members"("id") ON DELETE SET NULL;
--> statement-breakpoint
ALTER TABLE "saved_signatures" ADD COLUMN IF NOT EXISTS "is_live" boolean DEFAULT false NOT NULL;
--> statement-breakpoint
-- A brand's SigKitt settings. No row = the defaults.
CREATE TABLE IF NOT EXISTS "signature_settings" (
  "brand_id" uuid PRIMARY KEY REFERENCES "brands"("id") ON DELETE CASCADE,
  "disclaimer_on" boolean DEFAULT true NOT NULL,
  "install_reminders" boolean DEFAULT true NOT NULL,
  "strategist_can_change" boolean DEFAULT true NOT NULL,
  "email_campaign_live" boolean DEFAULT true NOT NULL,
  "email_monthly_summary" boolean DEFAULT true NOT NULL,
  "removed_at" timestamptz,
  "updated_at" timestamptz DEFAULT now() NOT NULL
);
--> statement-breakpoint
-- One row per day the number of seats changed; the last change of a day wins.
CREATE TABLE IF NOT EXISTS "signature_seat_counts" (
  "brand_id" uuid NOT NULL REFERENCES "brands"("id") ON DELETE CASCADE,
  "day" date NOT NULL,
  "seats" integer NOT NULL,
  PRIMARY KEY ("brand_id", "day")
);
--> statement-breakpoint
INSERT INTO "signature_seat_counts" ("brand_id", "day", "seats")
  SELECT "brand_id", current_date, count(*) FROM "signature_members" WHERE "is_active" GROUP BY 1
  ON CONFLICT DO NOTHING;
--> statement-breakpoint
-- No policies: both are read through the server, which checks access.
ALTER TABLE "signature_settings" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "signature_seat_counts" ENABLE ROW LEVEL SECURITY;
