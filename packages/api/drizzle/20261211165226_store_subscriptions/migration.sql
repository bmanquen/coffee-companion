CREATE TYPE "store" AS ENUM('appStore', 'playStore');--> statement-breakpoint
CREATE TABLE "store_subscriptions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"user_id" text NOT NULL,
	"store" "store" NOT NULL,
	"product_id" text NOT NULL,
	"plan_id" "plan_id" NOT NULL,
	"expires_at" timestamp with time zone,
	"will_renew" boolean NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "store_subscriptions_user_idx" ON "store_subscriptions" ("user_id");--> statement-breakpoint
ALTER TABLE "store_subscriptions" ADD CONSTRAINT "store_subscriptions_user_id_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE;