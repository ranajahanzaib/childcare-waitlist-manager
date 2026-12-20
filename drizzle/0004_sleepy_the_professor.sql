CREATE TABLE "arrangement" (
	"id" text PRIMARY KEY NOT NULL,
	"household_id" text NOT NULL,
	"child_id" text NOT NULL,
	"provider_id" text NOT NULL,
	"start_date" text NOT NULL,
	"end_date" text,
	"days" jsonb NOT NULL,
	"start" text NOT NULL,
	"end" text NOT NULL,
	"timezone" text NOT NULL
);
--> statement-breakpoint
ALTER TABLE "arrangement" ADD CONSTRAINT "arrangement_household_id_household_id_fk" FOREIGN KEY ("household_id") REFERENCES "public"."household"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "arrangement" ADD CONSTRAINT "arrangement_child_id_child_id_fk" FOREIGN KEY ("child_id") REFERENCES "public"."child"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "arrangement" ADD CONSTRAINT "arrangement_provider_id_provider_id_fk" FOREIGN KEY ("provider_id") REFERENCES "public"."provider"("id") ON DELETE no action ON UPDATE no action;