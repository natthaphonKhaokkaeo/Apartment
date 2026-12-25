CREATE TYPE "public"."subscription_interval" AS ENUM('MONTHLY', 'YEARLY');--> statement-breakpoint
CREATE TYPE "public"."subscription_plan" AS ENUM('FREE', 'PRO', 'BUSINESS');--> statement-breakpoint
CREATE TYPE "public"."subscription_request_status" AS ENUM('PENDING', 'APPROVED', 'REJECTED', 'CANCELLED');--> statement-breakpoint
CREATE TYPE "public"."subscription_source" AS ENUM('REQUEST', 'ADMIN', 'GRANDFATHERED');--> statement-breakpoint
CREATE TABLE "organization_subscriptions" (
	"organization_id" uuid PRIMARY KEY NOT NULL,
	"plan" "subscription_plan" NOT NULL,
	"current_period_end" timestamp with time zone,
	"source" "subscription_source" NOT NULL,
	"updated_by" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "subscription_requests" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"plan" "subscription_plan" NOT NULL,
	"billing_interval" "subscription_interval" NOT NULL,
	"amount_satang" integer NOT NULL,
	"status" "subscription_request_status" DEFAULT 'PENDING' NOT NULL,
	"transfer_reference" varchar(60),
	"requested_by" uuid NOT NULL,
	"reviewed_by" uuid,
	"review_note" varchar(300),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"reviewed_at" timestamp with time zone,
	CONSTRAINT "uq_subscription_transfer_reference" UNIQUE("transfer_reference"),
	CONSTRAINT "subscription_request_paid_plan" CHECK ("subscription_requests"."plan" <> 'FREE' AND "subscription_requests"."amount_satang" > 0)
);
--> statement-breakpoint
ALTER TABLE "organization_subscriptions" ADD CONSTRAINT "organization_subscriptions_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "organization_subscriptions" ADD CONSTRAINT "organization_subscriptions_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "subscription_requests" ADD CONSTRAINT "subscription_requests_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "subscription_requests" ADD CONSTRAINT "subscription_requests_requested_by_users_id_fk" FOREIGN KEY ("requested_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "subscription_requests" ADD CONSTRAINT "subscription_requests_reviewed_by_users_id_fk" FOREIGN KEY ("reviewed_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "uq_subscription_request_open" ON "subscription_requests" USING btree ("organization_id") WHERE "subscription_requests"."status" = 'PENDING';--> statement-breakpoint
CREATE INDEX "idx_subscription_request_org" ON "subscription_requests" USING btree ("organization_id","created_at");--> statement-breakpoint
CREATE INDEX "idx_subscription_request_queue" ON "subscription_requests" USING btree ("status","created_at");--> statement-breakpoint
CREATE INDEX "idx_audit_org_created" ON "audit_logs" USING btree ("organization_id","created_at");--> statement-breakpoint
CREATE INDEX "idx_invoice_lines_invoice" ON "invoice_lines" USING btree ("invoice_id");--> statement-breakpoint
CREATE INDEX "idx_leases_property" ON "leases" USING btree ("property_id");--> statement-breakpoint
CREATE INDEX "idx_leases_tenant_subject" ON "leases" USING btree ("tenant_line_subject");--> statement-breakpoint
CREATE INDEX "idx_line_outbox_org_month" ON "line_outbox" USING btree ("organization_id","created_at");--> statement-breakpoint
CREATE INDEX "idx_member_user" ON "memberships" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "idx_meter_property_day" ON "meter_readings" USING btree ("property_id","read_at");--> statement-breakpoint
CREATE INDEX "idx_payment_ledger_property" ON "payment_ledger" USING btree ("property_id");--> statement-breakpoint
CREATE INDEX "idx_session_expiry" ON "sessions" USING btree ("expires_at");--> statement-breakpoint
-- Organizations that existed before plans keep everything they already had. New ones start on FREE (no row).
INSERT INTO "organization_subscriptions" ("organization_id","plan","current_period_end","source")
SELECT "id",'BUSINESS',NULL,'GRANDFATHERED' FROM "organizations" ON CONFLICT DO NOTHING;
