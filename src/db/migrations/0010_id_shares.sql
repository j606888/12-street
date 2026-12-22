CREATE TABLE "id_share_photos" (
	"id" uuid PRIMARY KEY NOT NULL,
	"share_id" uuid NOT NULL,
	"r2_key" text NOT NULL,
	"file_name" text NOT NULL,
	"size_bytes" bigint NOT NULL,
	"size" text NOT NULL,
	"note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "id_share_photos_r2_key_unique" UNIQUE("r2_key")
);
--> statement-breakpoint
CREATE TABLE "id_shares" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"token" text NOT NULL,
	"customer_name" text NOT NULL,
	"customer_phone" text,
	"keep_months" integer NOT NULL,
	"keep_until" date NOT NULL,
	"consented_at" timestamp with time zone,
	"last_opened_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "id_shares_token_unique" UNIQUE("token")
);
--> statement-breakpoint
ALTER TABLE "id_share_photos" ADD CONSTRAINT "id_share_photos_share_id_id_shares_id_fk" FOREIGN KEY ("share_id") REFERENCES "public"."id_shares"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "id_share_photos_share_idx" ON "id_share_photos" USING btree ("share_id");--> statement-breakpoint
CREATE INDEX "id_shares_created_idx" ON "id_shares" USING btree ("created_at");