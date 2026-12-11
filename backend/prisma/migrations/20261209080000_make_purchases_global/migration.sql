ALTER TABLE `Purchase` DROP FOREIGN KEY `Purchase_plantId_fkey`;

DROP INDEX `Purchase_plantId_status_idx` ON `Purchase`;

ALTER TABLE `Purchase` DROP COLUMN `plantId`;

CREATE INDEX `Purchase_status_idx` ON `Purchase`(`status`);
