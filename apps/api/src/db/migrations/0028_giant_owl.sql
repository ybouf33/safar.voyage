CREATE TABLE `admin_log` (
	`id` varchar(36) NOT NULL,
	`user_id` varchar(36),
	`user_name` varchar(120) NOT NULL,
	`action` varchar(120) NOT NULL,
	`target` varchar(64),
	`about` varchar(200),
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `admin_log_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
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
CREATE TABLE `phone_verifications` (
	`id` varchar(36) NOT NULL,
	`phone` varchar(20) NOT NULL,
	`code_hash` varchar(64) NOT NULL,
	`ip` varchar(64),
	`attempts` int NOT NULL DEFAULT 0,
	`expires_at` timestamp NOT NULL,
	`used_at` timestamp,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `phone_verifications_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `rentals` (
	`id` varchar(36) NOT NULL,
	`partner_id` varchar(36) NOT NULL,
	`service_id` varchar(36) NOT NULL,
	`plan_item_id` varchar(36),
	`client_name` varchar(120) NOT NULL,
	`client_phone` varchar(60),
	`licence_no` varchar(60),
	`start_at` varchar(16) NOT NULL,
	`end_at` varchar(16) NOT NULL,
	`status` varchar(12) NOT NULL DEFAULT 'booked',
	`total_cents` int NOT NULL DEFAULT 0,
	`deposit_cents` int NOT NULL DEFAULT 0,
	`deposit_back` boolean NOT NULL DEFAULT false,
	`km_out` int,
	`km_back` int,
	`fuel_out` int,
	`fuel_back` int,
	`note` text,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `rentals_id` PRIMARY KEY(`id`),
	CONSTRAINT `rentals_plan_item_id_unique` UNIQUE(`plan_item_id`)
);
--> statement-breakpoint
CREATE TABLE `whatsapp_outbox` (
	`id` varchar(36) NOT NULL,
	`to_number` varchar(40) NOT NULL,
	`message` text NOT NULL,
	`kind` enum('test','partner','client') NOT NULL DEFAULT 'partner',
	`mode` enum('text','confirm') NOT NULL DEFAULT 'text',
	`plan_id` varchar(36),
	`partner_id` varchar(36),
	`status` enum('pending','sending','sent','failed') NOT NULL DEFAULT 'pending',
	`attempts` int NOT NULL DEFAULT 0,
	`not_before` timestamp NOT NULL DEFAULT (now()),
	`external_id` varchar(160),
	`error` text,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`sent_at` timestamp,
	CONSTRAINT `whatsapp_outbox_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `plan_items` MODIFY COLUMN `unit_price_cents` int;--> statement-breakpoint
ALTER TABLE `plan_items` MODIFY COLUMN `proposed_total_cents` int;--> statement-breakpoint
ALTER TABLE `services` MODIFY COLUMN `price_cents` int;--> statement-breakpoint
ALTER TABLE `services` MODIFY COLUMN `capacity` int;--> statement-breakpoint
ALTER TABLE `partners` ADD `kind` varchar(20);--> statement-breakpoint
ALTER TABLE `partners` ADD `details` json;--> statement-breakpoint
ALTER TABLE `plan_items` ADD `offered_price_cents` int;--> statement-breakpoint
ALTER TABLE `plan_items` ADD `offered_day_index` int;--> statement-breakpoint
ALTER TABLE `plan_items` ADD `offered_service_id` varchar(36);--> statement-breakpoint
ALTER TABLE `plan_items` ADD `offer_note` text;--> statement-breakpoint
ALTER TABLE `plan_items` ADD `offered_at` timestamp;--> statement-breakpoint
ALTER TABLE `plans` ADD `cities` json;--> statement-breakpoint
ALTER TABLE `plans` ADD `children` int DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `plans` ADD `transport_mode` varchar(10) DEFAULT 'driver' NOT NULL;--> statement-breakpoint
ALTER TABLE `services` ADD `source_url` varchar(500);--> statement-breakpoint
ALTER TABLE `services` ADD `image_url` varchar(500);--> statement-breakpoint
ALTER TABLE `services` ADD `image_source_url` varchar(500);--> statement-breakpoint
ALTER TABLE `services` ADD `phone` varchar(48);--> statement-breakpoint
ALTER TABLE `services` ADD `website` varchar(255);--> statement-breakpoint
ALTER TABLE `services` ADD `details` json;--> statement-breakpoint
ALTER TABLE `whatsapp_confirmations` ADD `plan_id` varchar(36);--> statement-breakpoint
ALTER TABLE `whatsapp_confirmations` ADD `partner_id` varchar(36);--> statement-breakpoint
ALTER TABLE `rentals` ADD CONSTRAINT `rentals_partner_id_partners_id_fk` FOREIGN KEY (`partner_id`) REFERENCES `partners`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `rentals` ADD CONSTRAINT `rentals_service_id_services_id_fk` FOREIGN KEY (`service_id`) REFERENCES `services`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `rentals` ADD CONSTRAINT `rentals_plan_item_id_plan_items_id_fk` FOREIGN KEY (`plan_item_id`) REFERENCES `plan_items`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `admin_log_created_idx` ON `admin_log` (`created_at`);--> statement-breakpoint
CREATE INDEX `whatsapp_outbox_queue_idx` ON `whatsapp_outbox` (`status`,`not_before`,`created_at`);