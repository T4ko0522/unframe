ALTER TABLE "presentations" ADD COLUMN "singleton_key" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "presentations" ADD CONSTRAINT "presentations_singleton_uq" UNIQUE("singleton_key");--> statement-breakpoint
ALTER TABLE "presentations" ADD CONSTRAINT "presentations_singleton_key_is_one" CHECK ("presentations"."singleton_key" = 1);
