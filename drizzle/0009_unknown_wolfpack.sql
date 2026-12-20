CREATE TABLE "dispute" (
	"id" text PRIMARY KEY NOT NULL,
	"swap_id" text NOT NULL,
	"opened_by" text NOT NULL,
	"reason" text NOT NULL,
	"status" text DEFAULT 'Open' NOT NULL,
	"resolution" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "dispute_swap_id_unique" UNIQUE("swap_id")
);
--> statement-breakpoint
ALTER TABLE "swap" ADD COLUMN "area" text DEFAULT 'Not specified' NOT NULL;--> statement-breakpoint
ALTER TABLE "swap" ADD COLUMN "requirements" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "swap" ADD COLUMN "expires" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "swap" ADD COLUMN "consent" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "dispute" ADD CONSTRAINT "dispute_swap_id_swap_id_fk" FOREIGN KEY ("swap_id") REFERENCES "public"."swap"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dispute" ADD CONSTRAINT "dispute_opened_by_household_id_fk" FOREIGN KEY ("opened_by") REFERENCES "public"."household"("id") ON DELETE no action ON UPDATE no action;