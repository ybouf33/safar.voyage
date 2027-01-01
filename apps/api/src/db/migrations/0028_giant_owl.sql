CREATE TABLE `interests` (
	`id` varchar(36) NOT NULL,
	`key` varchar(40) NOT NULL,
	`label_en` varchar(120) NOT NULL,
	`label_fr` varchar(120) NOT NULL DEFAULT '',
	`label_es` varchar(120) NOT NULL DEFAULT '',
	`label_ar` varchar(120) NOT NULL DEFAULT '',
	`hint_en` varchar(160) NOT NULL DEFAULT '',
	`hint_fr` varchar(160) NOT NULL DEFAULT '',
	`hint_es` varchar(160) NOT NULL DEFAULT '',
	`hint_ar` varchar(160) NOT NULL DEFAULT '',
	`icon` varchar(40) NOT NULL DEFAULT 'compass',
	`sort_order` int NOT NULL DEFAULT 0,
	`active` boolean NOT NULL DEFAULT true,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `interests_id` PRIMARY KEY(`id`),
	CONSTRAINT `interests_key_unique` UNIQUE(`key`)
);
--> statement-breakpoint
ALTER TABLE `plan_items` MODIFY COLUMN `unit_price_cents` int;
--> statement-breakpoint
ALTER TABLE `plan_items` MODIFY COLUMN `proposed_total_cents` int;
--> statement-breakpoint
ALTER TABLE `services` MODIFY COLUMN `price_cents` int;
--> statement-breakpoint
ALTER TABLE `services` MODIFY COLUMN `capacity` int;
