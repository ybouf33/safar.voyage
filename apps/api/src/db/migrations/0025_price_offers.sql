ALTER TABLE `plan_items` ADD `offered_price_cents` int;
--> statement-breakpoint
ALTER TABLE `plan_items` ADD `offer_note` text;
--> statement-breakpoint
ALTER TABLE `plan_items` ADD `offered_at` timestamp NULL;
