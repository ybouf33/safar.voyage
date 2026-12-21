CREATE TABLE `events` (
	`id` varchar(36) NOT NULL,
	`plan_id` varchar(36) NOT NULL,
	`type` varchar(80) NOT NULL,
	`payload` json NOT NULL,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `events_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `invites` (
	`id` varchar(36) NOT NULL,
	`email` varchar(255) NOT NULL,
	`role` enum('traveller','partner','admin') NOT NULL,
	`partner_id` varchar(36),
	`token_hash` varchar(64) NOT NULL,
	`expires_at` timestamp NOT NULL,
	`accepted_at` timestamp,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `invites_id` PRIMARY KEY(`id`),
	CONSTRAINT `invites_token_hash_unique` UNIQUE(`token_hash`)
);
--> statement-breakpoint
CREATE TABLE `partners` (
	`id` varchar(36) NOT NULL,
	`user_id` varchar(36),
	`name` varchar(200) NOT NULL,
	`type` enum('stay','activity','transport') NOT NULL,
	`city` varchar(120) NOT NULL,
	`phone` varchar(60) NOT NULL,
	`whatsapp` varchar(60) NOT NULL,
	`notes` text,
	`active` boolean NOT NULL DEFAULT true,
	`response_target_hours` int NOT NULL DEFAULT 24,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `partners_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `password_resets` (
	`id` varchar(36) NOT NULL,
	`user_id` varchar(36) NOT NULL,
	`token_hash` varchar(64) NOT NULL,
	`expires_at` timestamp NOT NULL,
	`used_at` timestamp,
	CONSTRAINT `password_resets_id` PRIMARY KEY(`id`),
	CONSTRAINT `password_resets_token_hash_unique` UNIQUE(`token_hash`)
);
--> statement-breakpoint
CREATE TABLE `plan_items` (
	`id` varchar(36) NOT NULL,
	`plan_id` varchar(36) NOT NULL,
	`service_id` varchar(36) NOT NULL,
	`partner_id` varchar(36) NOT NULL,
	`day_index` int NOT NULL,
	`quantity` int NOT NULL,
	`unit_price_cents` int NOT NULL,
	`proposed_total_cents` int NOT NULL,
	`confirmed_price_cents` int,
	`status` enum('proposed','sent','accepted','declined','expired') NOT NULL DEFAULT 'proposed',
	`decline_reason` text,
	`sent_at` timestamp,
	`answered_at` timestamp,
	CONSTRAINT `plan_items_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `plans` (
	`id` varchar(36) NOT NULL,
	`user_id` varchar(36),
	`public_token` varchar(64) NOT NULL,
	`traveller_name` varchar(120) NOT NULL,
	`traveller_contact` varchar(255) NOT NULL,
	`city` varchar(120) NOT NULL,
	`start_date` date NOT NULL,
	`nights` int NOT NULL,
	`people` int NOT NULL,
	`activities` json NOT NULL,
	`budget_cents` int NOT NULL,
	`status` enum('draft','planned','sent','partially_confirmed','confirmed','expired','cancelled') NOT NULL DEFAULT 'draft',
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `plans_id` PRIMARY KEY(`id`),
	CONSTRAINT `plans_public_token_unique` UNIQUE(`public_token`)
);
--> statement-breakpoint
CREATE TABLE `services` (
	`id` varchar(36) NOT NULL,
	`partner_id` varchar(36) NOT NULL,
	`type` enum('stay','activity','transport') NOT NULL,
	`title` varchar(200) NOT NULL,
	`city` varchar(120) NOT NULL,
	`description` text,
	`price_cents` int NOT NULL,
	`currency` varchar(3) NOT NULL DEFAULT 'EUR',
	`unit` enum('night','person','group','day','trip') NOT NULL,
	`capacity` int NOT NULL,
	`min_nights` int NOT NULL DEFAULT 1,
	`season` enum('low','high','all') NOT NULL DEFAULT 'all',
	`active` boolean NOT NULL DEFAULT true,
	CONSTRAINT `services_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `sessions` (
	`id` varchar(36) NOT NULL,
	`user_id` varchar(36) NOT NULL,
	`token_hash` varchar(64) NOT NULL,
	`expires_at` timestamp NOT NULL,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`ip` varchar(64),
	`user_agent` text,
	CONSTRAINT `sessions_id` PRIMARY KEY(`id`),
	CONSTRAINT `sessions_token_hash_unique` UNIQUE(`token_hash`)
);
--> statement-breakpoint
CREATE TABLE `users` (
	`id` varchar(36) NOT NULL,
	`email` varchar(255) NOT NULL,
	`password_hash` text NOT NULL,
	`name` varchar(120) NOT NULL,
	`phone` varchar(40),
	`role` enum('traveller','partner','admin') NOT NULL DEFAULT 'traveller',
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`last_login_at` timestamp,
	CONSTRAINT `users_id` PRIMARY KEY(`id`),
	CONSTRAINT `users_email_unique` UNIQUE(`email`)
);
--> statement-breakpoint
ALTER TABLE `events` ADD CONSTRAINT `events_plan_id_plans_id_fk` FOREIGN KEY (`plan_id`) REFERENCES `plans`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `invites` ADD CONSTRAINT `invites_partner_id_partners_id_fk` FOREIGN KEY (`partner_id`) REFERENCES `partners`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `partners` ADD CONSTRAINT `partners_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `password_resets` ADD CONSTRAINT `password_resets_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `plan_items` ADD CONSTRAINT `plan_items_plan_id_plans_id_fk` FOREIGN KEY (`plan_id`) REFERENCES `plans`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `plan_items` ADD CONSTRAINT `plan_items_service_id_services_id_fk` FOREIGN KEY (`service_id`) REFERENCES `services`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `plan_items` ADD CONSTRAINT `plan_items_partner_id_partners_id_fk` FOREIGN KEY (`partner_id`) REFERENCES `partners`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `plans` ADD CONSTRAINT `plans_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `services` ADD CONSTRAINT `services_partner_id_partners_id_fk` FOREIGN KEY (`partner_id`) REFERENCES `partners`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `sessions` ADD CONSTRAINT `sessions_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;