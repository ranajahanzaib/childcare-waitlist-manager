CREATE TABLE "provider_closure" (
	"id" text PRIMARY KEY NOT NULL,
	"provider_id" text NOT NULL,
	"date" text NOT NULL
);
--> statement-breakpoint
ALTER TABLE "provider_closure" ADD CONSTRAINT "provider_closure_provider_id_provider_id_fk" FOREIGN KEY ("provider_id") REFERENCES "public"."provider"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "provider_closure_unique" ON "provider_closure" USING btree ("provider_id","date");