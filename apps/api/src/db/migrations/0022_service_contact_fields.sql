ALTER TABLE `services` MODIFY COLUMN `price_cents` int NULL;
--> statement-breakpoint
ALTER TABLE `services` MODIFY COLUMN `capacity` int NULL;
--> statement-breakpoint
ALTER TABLE `services` ADD `source_url` varchar(500);
--> statement-breakpoint
ALTER TABLE `services` ADD `image_url` varchar(500);
--> statement-breakpoint
ALTER TABLE `services` ADD `image_source_url` varchar(500);
--> statement-breakpoint
ALTER TABLE `services` ADD `phone` varchar(48);
--> statement-breakpoint
ALTER TABLE `services` ADD `website` varchar(255);
--> statement-breakpoint
ALTER TABLE `plan_items` MODIFY COLUMN `unit_price_cents` int NULL;
--> statement-breakpoint
ALTER TABLE `plan_items` MODIFY COLUMN `proposed_total_cents` int NULL;
