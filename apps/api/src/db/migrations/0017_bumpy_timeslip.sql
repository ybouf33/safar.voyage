CREATE TABLE `app_settings` (
	`setting_key` varchar(64) NOT NULL,
	`value` json NOT NULL,
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `app_settings_setting_key` PRIMARY KEY(`setting_key`)
);
--> statement-breakpoint
CREATE TABLE `partner_blocks` (
	`id` varchar(36) NOT NULL,
	`partner_id` varchar(36) NOT NULL,
	`service_id` varchar(36),
	`start_date` date NOT NULL,
	`end_date` date NOT NULL,
	`note` varchar(200) NOT NULL DEFAULT '',
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `partner_blocks_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `plan_messages` (
	`id` varchar(36) NOT NULL,
	`plan_id` varchar(36) NOT NULL,
	`author` enum('traveller','admin') NOT NULL,
	`author_name` varchar(120) NOT NULL,
	`body` text NOT NULL,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `plan_messages_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `reviews` (
	`id` varchar(36) NOT NULL,
	`plan_item_id` varchar(36) NOT NULL,
	`partner_id` varchar(36) NOT NULL,
	`user_id` varchar(36) NOT NULL,
	`rating` int NOT NULL,
	`comment` text NOT NULL,
	`reply` text,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `reviews_id` PRIMARY KEY(`id`),
	CONSTRAINT `reviews_plan_item_id_unique` UNIQUE(`plan_item_id`)
);
--> statement-breakpoint
CREATE TABLE `whatsapp_confirmations` (
	`id` varchar(36) NOT NULL,
	`session_key` varchar(64) NOT NULL,
	`to_number` varchar(40) NOT NULL,
	`to_lid` varchar(80),
	`question` text NOT NULL,
	`status` enum('pending','confirmed','declined','expired') NOT NULL DEFAULT 'pending',
	`external_id` varchar(160),
	`reply_text` text,
	`reply_name` varchar(120),
	`answered_at` timestamp,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `whatsapp_confirmations_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `whatsapp_messages` (
	`id` varchar(36) NOT NULL,
	`session_key` varchar(64) NOT NULL,
	`direction` enum('outbound','inbound') NOT NULL DEFAULT 'outbound',
	`to_number` varchar(40) NOT NULL,
	`sender_name` varchar(120),
	`message` text NOT NULL,
	`kind` enum('test','partner','client') NOT NULL DEFAULT 'test',
	`status` enum('sent','failed') NOT NULL,
	`external_id` varchar(160),
	`error` text,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `whatsapp_messages_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `whatsapp_sessions` (
	`id` varchar(36) NOT NULL,
	`session_key` varchar(64) NOT NULL,
	`status` enum('disconnected','connecting','qr_ready','connected','error') NOT NULL DEFAULT 'disconnected',
	`phone_number` varchar(40),
	`push_name` varchar(120),
	`qr_data_url` text,
	`last_error` text,
	`connected_at` timestamp,
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `whatsapp_sessions_id` PRIMARY KEY(`id`),
	CONSTRAINT `whatsapp_sessions_session_key_unique` UNIQUE(`session_key`)
);
--> statement-breakpoint
ALTER TABLE `plans` ADD `arrival_airport` varchar(3);--> statement-breakpoint
ALTER TABLE `plans` ADD `arrival_clock` varchar(5);--> statement-breakpoint
ALTER TABLE `plans` ADD `interests` json;--> statement-breakpoint
ALTER TABLE `plans` ADD `stay_mode` enum('recommend','booked') DEFAULT 'recommend' NOT NULL;--> statement-breakpoint
ALTER TABLE `plans` ADD `stay_name` varchar(200);--> statement-breakpoint
ALTER TABLE `plans` ADD `level` enum('essential','comfort','vip') DEFAULT 'comfort' NOT NULL;--> statement-breakpoint
ALTER TABLE `plans` ADD `budget_mode` enum('set','auto') DEFAULT 'set' NOT NULL;--> statement-breakpoint
ALTER TABLE `plans` ADD `locale` varchar(5) DEFAULT 'en' NOT NULL;--> statement-breakpoint
ALTER TABLE `plans` ADD `admin_notes` text;--> statement-breakpoint
ALTER TABLE `services` ADD `location` varchar(200);--> statement-breakpoint
ALTER TABLE `services` ADD `lat` double;--> statement-breakpoint
ALTER TABLE `services` ADD `lon` double;--> statement-breakpoint
ALTER TABLE `services` ADD `interests` json;--> statement-breakpoint
ALTER TABLE `services` ADD `stay_kind` enum('riad','hotel','villa');--> statement-breakpoint
ALTER TABLE `services` ADD `level` enum('essential','comfort','vip');--> statement-breakpoint
ALTER TABLE `users` ADD `active` boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE `users` ADD `prefs` json;--> statement-breakpoint
ALTER TABLE `partner_blocks` ADD CONSTRAINT `partner_blocks_partner_id_partners_id_fk` FOREIGN KEY (`partner_id`) REFERENCES `partners`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `partner_blocks` ADD CONSTRAINT `partner_blocks_service_id_services_id_fk` FOREIGN KEY (`service_id`) REFERENCES `services`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `plan_messages` ADD CONSTRAINT `plan_messages_plan_id_plans_id_fk` FOREIGN KEY (`plan_id`) REFERENCES `plans`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `reviews` ADD CONSTRAINT `reviews_plan_item_id_plan_items_id_fk` FOREIGN KEY (`plan_item_id`) REFERENCES `plan_items`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `reviews` ADD CONSTRAINT `reviews_partner_id_partners_id_fk` FOREIGN KEY (`partner_id`) REFERENCES `partners`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `reviews` ADD CONSTRAINT `reviews_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;