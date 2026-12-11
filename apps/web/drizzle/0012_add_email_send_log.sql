CREATE TABLE IF NOT EXISTS "email_send_log" (
	"id" text PRIMARY KEY NOT NULL,
	"sentAt" timestamp DEFAULT now() NOT NULL,
	"sentByName" text DEFAULT '' NOT NULL,
	"sentByEmail" text NOT NULL,
	"audience" text NOT NULL,
	"subject" text NOT NULL,
	"bodyHtml" text NOT NULL,
	"buttonLabel" text,
	"buttonUrl" text,
	"recipientCount" integer DEFAULT 0 NOT NULL,
	"recipients" text,
	"failed" text,
	"resendId" text
);
CREATE INDEX IF NOT EXISTS "email_send_log_sentAt_idx" ON "email_send_log" ("sentAt");
