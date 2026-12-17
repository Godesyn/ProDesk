-- The new ProDesk sign-up: a 6-digit code instead of a link, and the landing
-- page's two email lists.
--
-- `user_id` carries no foreign key on purpose. A code is issued during sign-up,
-- when the GoTrue account exists but our `users` row does not yet — that row is
-- provisioned by `auth.ensureUser` on the first authenticated load.
--
-- Only the hash of a code is stored. `attempts` is the brute-force cap;
-- `window_started_at` + `sent_in_window` are the hourly resend cap.
CREATE TABLE IF NOT EXISTS "email_verification_codes" (
  "user_id" uuid PRIMARY KEY,
  "code_hash" text NOT NULL,
  "expires_at" timestamptz NOT NULL,
  "attempts" integer DEFAULT 0 NOT NULL,
  "sent_at" timestamptz NOT NULL,
  "window_started_at" timestamptz NOT NULL,
  "sent_in_window" integer DEFAULT 1 NOT NULL
);
--> statement-breakpoint
-- No policies: only the server (which bypasses RLS) may read either table. The
-- anon key is public, and these hold code hashes and strangers' addresses.
ALTER TABLE "email_verification_codes" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
-- Landing-page email capture. `list` is 'apps' (tell me when a coming-soon app
-- opens) or 'news' (the footer newsletter); `app` is the tile they had tapped.
CREATE TABLE IF NOT EXISTS "marketing_signups" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "email" text NOT NULL,
  "list" text NOT NULL,
  "app" text,
  "created_at" timestamptz DEFAULT now() NOT NULL,
  "updated_at" timestamptz DEFAULT now() NOT NULL
);
--> statement-breakpoint
-- Emails are stored lowercased, so a plain unique index is enough.
CREATE UNIQUE INDEX IF NOT EXISTS "marketing_signups_email_list_uniq"
  ON "marketing_signups" ("email", "list");
--> statement-breakpoint
ALTER TABLE "marketing_signups" ENABLE ROW LEVEL SECURITY;
