-- Migration 0017 was generated against a database that had drifted from this
-- migration chain (its schema had been created with drizzle-kit push), so drizzle
-- dumped the whole schema again. Every table, column and foreign key below is
-- already created by migrations 0009 to 0016, which means the original file failed
-- on any database that had run them: "Table 'app_settings' already exists", then
-- "Duplicate column name 'arrival_airport'".
--
-- It is kept in place (not renumbered, not deleted) so that databases which already
-- recorded it as applied stay consistent, and it is now safe to run on every
-- database:
--   * each table is created only when it is missing;
--   * the ALTER statements for plans, services and users are gone, because
--     0012 (arrival_airport, locale), 0013 (interests, stay_mode, stay_name,
--     stay_kind, location, lat, lon), 0014 (level, budget_mode),
--     0015 (arrival_clock) and 0016 (admin_notes, users.active, users.prefs)
--     already add exactly those columns and foreign keys, and MySQL has no
--     "ADD COLUMN IF NOT EXISTS" to guard a duplicate.
-- Do not regenerate this migration with drizzle-kit: the snapshot history has no
-- 0009-0016 entries, so it will dump the whole schema again and break the chain.

CREATE TABLE IF NOT EXISTS `app_settings` (
	`setting_key` varchar(64) NOT NULL,
	`value` json NOT NULL,
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `app_settings_setting_key` PRIMARY KEY(`setting_key`)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `partner_blocks` (
	`id` varchar(36) NOT NULL,
	`partner_id` varchar(36) NOT NULL,
	`service_id` varchar(36),
	`start_date` date NOT NULL,
	`end_date` date NOT NULL,
	`note` varchar(200) NOT NULL DEFAULT '',
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `partner_blocks_id` PRIMARY KEY(`id`),
	CONSTRAINT `partner_blocks_partner_id_partners_id_fk` FOREIGN KEY (`partner_id`) REFERENCES `partners`(`id`) ON DELETE cascade,
	CONSTRAINT `partner_blocks_service_id_services_id_fk` FOREIGN KEY (`service_id`) REFERENCES `services`(`id`) ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `plan_messages` (
	`id` varchar(36) NOT NULL,
	`plan_id` varchar(36) NOT NULL,
	`author` enum('traveller','admin') NOT NULL,
	`author_name` varchar(120) NOT NULL,
	`body` text NOT NULL,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `plan_messages_id` PRIMARY KEY(`id`),
	CONSTRAINT `plan_messages_plan_id_plans_id_fk` FOREIGN KEY (`plan_id`) REFERENCES `plans`(`id`) ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `reviews` (
	`id` varchar(36) NOT NULL,
	`plan_item_id` varchar(36) NOT NULL,
	`partner_id` varchar(36) NOT NULL,
	`user_id` varchar(36) NOT NULL,
	`rating` int NOT NULL,
	`comment` text NOT NULL,
	`reply` text,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `reviews_id` PRIMARY KEY(`id`),
	CONSTRAINT `reviews_plan_item_id_unique` UNIQUE(`plan_item_id`),
	CONSTRAINT `reviews_plan_item_id_plan_items_id_fk` FOREIGN KEY (`plan_item_id`) REFERENCES `plan_items`(`id`) ON DELETE cascade,
	CONSTRAINT `reviews_partner_id_partners_id_fk` FOREIGN KEY (`partner_id`) REFERENCES `partners`(`id`) ON DELETE cascade,
	CONSTRAINT `reviews_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `whatsapp_confirmations` (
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
CREATE TABLE IF NOT EXISTS `whatsapp_messages` (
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
CREATE TABLE IF NOT EXISTS `whatsapp_sessions` (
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
