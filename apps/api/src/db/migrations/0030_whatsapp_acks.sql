ALTER TABLE `whatsapp_outbox` ADD COLUMN `ack` varchar(16);
--> statement-breakpoint
ALTER TABLE `whatsapp_outbox` ADD COLUMN `ack_at` timestamp NULL;
--> statement-breakpoint
ALTER TABLE `whatsapp_messages` ADD COLUMN `ack` varchar(16);
--> statement-breakpoint
ALTER TABLE `whatsapp_messages` ADD COLUMN `ack_at` timestamp NULL;
