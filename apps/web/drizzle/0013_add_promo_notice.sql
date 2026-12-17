CREATE TABLE IF NOT EXISTS "promo_notice" (
	"id" text PRIMARY KEY NOT NULL,
	"userId" text NOT NULL REFERENCES "user"("id") ON DELETE CASCADE,
	"promoKey" text NOT NULL,
	"pushSentAt" timestamp,
	CONSTRAINT "promo_notice_user_promo" UNIQUE("userId","promoKey")
);
