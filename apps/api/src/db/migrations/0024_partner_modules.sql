ALTER TABLE `partners` ADD `kind` varchar(20);
--> statement-breakpoint
ALTER TABLE `partners` ADD `details` json;
--> statement-breakpoint
ALTER TABLE `services` ADD `details` json;
--> statement-breakpoint
ALTER TABLE `plans` ADD `transport_mode` varchar(10) DEFAULT 'driver' NOT NULL;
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
ALTER TABLE `rentals` ADD CONSTRAINT `rentals_partner_id_partners_id_fk` FOREIGN KEY (`partner_id`) REFERENCES `partners`(`id`) ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE `rentals` ADD CONSTRAINT `rentals_service_id_services_id_fk` FOREIGN KEY (`service_id`) REFERENCES `services`(`id`) ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE `rentals` ADD CONSTRAINT `rentals_plan_item_id_plan_items_id_fk` FOREIGN KEY (`plan_item_id`) REFERENCES `plan_items`(`id`) ON DELETE set null ON UPDATE no action;
