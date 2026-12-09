ALTER TABLE `Material` DROP FOREIGN KEY `Material_plantId_fkey`;

DROP INDEX `Material_plantId_idx` ON `Material`;

ALTER TABLE `Material` DROP COLUMN `plantId`;
