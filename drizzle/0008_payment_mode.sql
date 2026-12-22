CREATE TYPE "public"."payment_mode" AS ENUM('off', 'demo', 'razorpay');--> statement-breakpoint
ALTER TYPE "public"."purchase_method" ADD VALUE 'demo';--> statement-breakpoint
ALTER TABLE "site_settings" ADD COLUMN "payment_mode" "payment_mode" DEFAULT 'razorpay' NOT NULL;