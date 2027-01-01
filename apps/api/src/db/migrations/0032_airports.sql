-- Where a traveller can land, moved from the code into the admin. The six active ones
-- are those the planner's map already showed; the others wait in the admin, hidden.
CREATE TABLE `airports` (
	`code` varchar(3) NOT NULL,
	`name` varchar(120) NOT NULL,
	`city` varchar(120) NOT NULL,
	`lat` double NOT NULL,
	`lon` double NOT NULL,
	`sort_order` int NOT NULL DEFAULT 0,
	`active` boolean NOT NULL DEFAULT true,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `airports_code` PRIMARY KEY(`code`)
);
--> statement-breakpoint
INSERT INTO `airports` (`code`, `name`, `city`, `lat`, `lon`, `sort_order`, `active`) VALUES
('RAK', 'Marrakech Menara', 'Marrakech', 31.6069, -8.0363, 10, true),
('CMN', 'Casablanca Mohammed V', 'Casablanca', 33.3675, -7.59, 20, true),
('RBA', 'Rabat-Salé', 'Rabat', 34.0515, -6.7515, 30, true),
('FEZ', 'Fès-Saïss', 'Fès', 33.9273, -4.9779, 40, true),
('TNG', 'Tangier Ibn Battouta', 'Tangier', 35.7269, -5.9169, 50, true),
('AGA', 'Agadir Al Massira', 'Agadir', 30.325, -9.4131, 60, true),
('TTU', 'Tétouan Sania Ramel', 'Tétouan', 35.5943, -5.32, 70, false),
('ESU', 'Essaouira Mogador', 'Essaouira', 31.3975, -9.6817, 80, false),
('OZZ', 'Ouarzazate', 'Ouarzazate', 30.9391, -6.9094, 90, false),
('ERH', 'Errachidia Moulay Ali Cherif', 'Errachidia', 31.9475, -4.3983, 100, false),
('NDR', 'Nador Al Aroui', 'Nador', 34.9888, -3.0282, 110, false),
('OUD', 'Oujda Angads', 'Oujda', 34.7872, -1.924, 120, false),
('EUN', 'Laâyoune Hassan I', 'Laâyoune', 27.1517, -13.2192, 130, false),
('VIL', 'Dakhla', 'Dakhla', 23.7183, -15.932, 140, false),
('AHU', 'Al Hoceima Cherif Al Idrissi', 'Al Hoceima', 35.1771, -3.8395, 150, false),
('BEM', 'Béni Mellal', 'Béni Mellal', 32.4019, -6.3159, 160, false),
('GLN', 'Guelmim', 'Guelmim', 29.0267, -10.0503, 170, false);
