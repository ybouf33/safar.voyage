ALTER TABLE `whatsapp_messages` ADD `direction` enum('outbound','inbound') NOT NULL DEFAULT 'outbound';--> statement-breakpoint
ALTER TABLE `whatsapp_messages` ADD `sender_name` varchar(120);
