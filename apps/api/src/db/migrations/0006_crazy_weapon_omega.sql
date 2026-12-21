CREATE TABLE `cities` (
	`id` varchar(36) NOT NULL,
	`slug` varchar(120) NOT NULL,
	`name` varchar(120) NOT NULL,
	`tagline` varchar(160) NOT NULL DEFAULT '',
	`category` enum('cities','deserts','mountains','coast') NOT NULL DEFAULT 'cities',
	`image` varchar(500) NOT NULL DEFAULT '',
	`focus` varchar(40) NOT NULL DEFAULT '50% 50%',
	`rating` decimal(2,1) NOT NULL DEFAULT 0,
	`reviews` varchar(40) NOT NULL DEFAULT '',
	`lat` decimal(9,6) NOT NULL DEFAULT 0,
	`lon` decimal(9,6) NOT NULL DEFAULT 0,
	`description` text,
	`active` boolean NOT NULL DEFAULT true,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `cities_id` PRIMARY KEY(`id`),
	CONSTRAINT `cities_slug_unique` UNIQUE(`slug`),
	CONSTRAINT `cities_name_unique` UNIQUE(`name`)
);

--> statement-breakpoint
-- Seed the destinations that already existed on the landing pages so partner city
-- pickers and the /start explorer have rows to show right after migrating.
INSERT IGNORE INTO `cities`
  (`id`, `slug`, `name`, `tagline`, `category`, `image`, `focus`, `rating`, `reviews`, `lat`, `lon`, `description`, `active`)
VALUES
  ('c1a1e000-0000-4000-8000-000000000001', 'marrakech', 'Marrakech', 'The Red City', 'cities', '/media/destinations/marrakech.jpg', '50% 38%', 4.8, '2.5k', 31.629500, -7.981100, 'Rose-coloured walls, buzzing souks and the call to prayer over Jemaa el-Fna. Marrakech is the gateway to the south, with riads, gardens and the High Atlas on its doorstep.', true),
  ('c1a1e000-0000-4000-8000-000000000002', 'chefchaouen', 'Chefchaouen', 'The Blue Pearl', 'mountains', '/media/destinations/chefchaouen.jpg', '50% 50%', 4.7, '1.8k', 35.168800, -5.263600, 'A hillside town washed in blue, tucked into the Rif mountains. Slow lanes, craft workshops and easy hikes into the surrounding peaks.', true),
  ('c1a1e000-0000-4000-8000-000000000003', 'merzouga', 'Merzouga', 'The Golden Dunes', 'deserts', '/media/destinations/merzouga.jpg', '50% 58%', 4.9, '1.2k', 31.080200, -4.013400, 'The edge of the Erg Chebbi dunes. Camel treks at sunset, desert camps under the stars and the quiet of the Sahara stretching in every direction.', true),
  ('c1a1e000-0000-4000-8000-000000000004', 'agadir', 'Agadir', 'The Atlantic Coast', 'coast', '/media/destinations/agadir.jpg', '50% 55%', 4.6, '1.1k', 30.427800, -9.598100, 'A wide crescent of sand, a palm-lined seafront promenade and year-round sun on the southern Atlantic coast — easy days and fresh seafood.', true),
  ('c1a1e000-0000-4000-8000-000000000005', 'essaouira', 'Essaouira', 'The City of the Wind', 'coast', '/media/destinations/essaouira.jpg', '50% 55%', 4.7, '0.9k', 31.508500, -9.759500, 'White-and-blue ramparts, a working fishing port and breezy squares. A favourite of artists, surfers and anyone who likes their coast calm.', true);
