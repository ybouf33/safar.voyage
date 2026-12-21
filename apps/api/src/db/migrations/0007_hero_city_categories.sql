CREATE TABLE `categories` (
	`id` varchar(36) NOT NULL,
	`slug` varchar(120) NOT NULL,
	`name` varchar(120) NOT NULL,
	`icon` varchar(40) NOT NULL DEFAULT 'compass',
	`sort_order` int NOT NULL DEFAULT 0,
	`active` boolean NOT NULL DEFAULT true,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `categories_id` PRIMARY KEY(`id`),
	CONSTRAINT `categories_slug_unique` UNIQUE(`slug`),
	CONSTRAINT `categories_name_unique` UNIQUE(`name`)
);
--> statement-breakpoint
INSERT IGNORE INTO `categories` (`id`, `slug`, `name`, `icon`, `sort_order`, `active`) VALUES
  ('c2a2e000-0000-4000-8000-000000000001', 'cities', 'Cities', 'building', 0, true),
  ('c2a2e000-0000-4000-8000-000000000002', 'deserts', 'Deserts', 'mountain', 1, true),
  ('c2a2e000-0000-4000-8000-000000000003', 'mountains', 'Mountains', 'mountain-snow', 2, true),
  ('c2a2e000-0000-4000-8000-000000000004', 'coast', 'Coast', 'waves', 3, true);
--> statement-breakpoint
ALTER TABLE `cities` MODIFY COLUMN `category` varchar(120) NOT NULL DEFAULT 'cities';--> statement-breakpoint
ALTER TABLE `hero_slides` ADD `city_id` varchar(36);--> statement-breakpoint
ALTER TABLE `hero_slides` ADD `coming_soon` boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `hero_slides` ADD CONSTRAINT `hero_slides_city_id_cities_id_fk` FOREIGN KEY (`city_id`) REFERENCES `cities`(`id`) ON DELETE set null ON UPDATE no action;