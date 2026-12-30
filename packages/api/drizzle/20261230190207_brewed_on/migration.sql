ALTER TABLE "aeropress_brews" ADD COLUMN "brewed_on" date;--> statement-breakpoint
UPDATE "aeropress_brews" SET "brewed_on" = CASE WHEN "roast_date" > "created_at"::date AND "roast_date" <= ("created_at" + interval '14 hours')::date THEN "roast_date" ELSE "created_at"::date END;--> statement-breakpoint
ALTER TABLE "aeropress_brews" ALTER COLUMN "brewed_on" SET DEFAULT (now() at time zone 'utc')::date;--> statement-breakpoint
ALTER TABLE "aeropress_brews" ALTER COLUMN "brewed_on" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "cold_brew_brews" ADD COLUMN "brewed_on" date;--> statement-breakpoint
UPDATE "cold_brew_brews" SET "brewed_on" = CASE WHEN "roast_date" > "created_at"::date AND "roast_date" <= ("created_at" + interval '14 hours')::date THEN "roast_date" ELSE "created_at"::date END;--> statement-breakpoint
ALTER TABLE "cold_brew_brews" ALTER COLUMN "brewed_on" SET DEFAULT (now() at time zone 'utc')::date;--> statement-breakpoint
ALTER TABLE "cold_brew_brews" ALTER COLUMN "brewed_on" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "espresso_shots" ADD COLUMN "brewed_on" date;--> statement-breakpoint
UPDATE "espresso_shots" SET "brewed_on" = CASE WHEN "roast_date" > "created_at"::date AND "roast_date" <= ("created_at" + interval '14 hours')::date THEN "roast_date" ELSE "created_at"::date END;--> statement-breakpoint
ALTER TABLE "espresso_shots" ALTER COLUMN "brewed_on" SET DEFAULT (now() at time zone 'utc')::date;--> statement-breakpoint
ALTER TABLE "espresso_shots" ALTER COLUMN "brewed_on" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "frenchpress_brews" ADD COLUMN "brewed_on" date;--> statement-breakpoint
UPDATE "frenchpress_brews" SET "brewed_on" = CASE WHEN "roast_date" > "created_at"::date AND "roast_date" <= ("created_at" + interval '14 hours')::date THEN "roast_date" ELSE "created_at"::date END;--> statement-breakpoint
ALTER TABLE "frenchpress_brews" ALTER COLUMN "brewed_on" SET DEFAULT (now() at time zone 'utc')::date;--> statement-breakpoint
ALTER TABLE "frenchpress_brews" ALTER COLUMN "brewed_on" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "pourover_brews" ADD COLUMN "brewed_on" date;--> statement-breakpoint
UPDATE "pourover_brews" SET "brewed_on" = CASE WHEN "roast_date" > "created_at"::date AND "roast_date" <= ("created_at" + interval '14 hours')::date THEN "roast_date" ELSE "created_at"::date END;--> statement-breakpoint
ALTER TABLE "pourover_brews" ALTER COLUMN "brewed_on" SET DEFAULT (now() at time zone 'utc')::date;--> statement-breakpoint
ALTER TABLE "pourover_brews" ALTER COLUMN "brewed_on" SET NOT NULL;