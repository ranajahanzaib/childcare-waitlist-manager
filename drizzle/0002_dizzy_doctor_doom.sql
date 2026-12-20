CREATE TABLE "report" (
	"id" text PRIMARY KEY NOT NULL,
	"household_id" text NOT NULL,
	"subject" text NOT NULL,
	"detail" text NOT NULL,
	"status" text DEFAULT 'Open' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "report" ADD CONSTRAINT "report_household_id_household_id_fk" FOREIGN KEY ("household_id") REFERENCES "public"."household"("id") ON DELETE no action ON UPDATE no action;