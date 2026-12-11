CREATE TABLE `ProductionPayment` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `code` VARCHAR(40) NOT NULL,
    `productionId` INTEGER NOT NULL,
    `plantId` INTEGER NOT NULL,
    `date` DATE NOT NULL,
    `amount` DECIMAL(18, 2) NOT NULL,
    `paymentMethod` VARCHAR(100) NOT NULL,
    `paymentMethodId` INTEGER NULL,
    `bankId` INTEGER NULL,
    `proof` VARCHAR(255) NULL,
    `notes` TEXT NULL,
    `createdByName` VARCHAR(120) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `ProductionPayment_code_key`(`code`),
    INDEX `ProductionPayment_productionId_idx`(`productionId`),
    INDEX `ProductionPayment_plantId_idx`(`plantId`),
    INDEX `ProductionPayment_date_idx`(`date`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `ProductionPayment`
    ADD CONSTRAINT `ProductionPayment_productionId_fkey` FOREIGN KEY (`productionId`) REFERENCES `Production`(`id`) ON DELETE CASCADE ON UPDATE CASCADE,
    ADD CONSTRAINT `ProductionPayment_plantId_fkey` FOREIGN KEY (`plantId`) REFERENCES `Plant`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
    ADD CONSTRAINT `ProductionPayment_paymentMethodId_fkey` FOREIGN KEY (`paymentMethodId`) REFERENCES `PaymentMethod`(`id`) ON DELETE SET NULL ON UPDATE CASCADE,
    ADD CONSTRAINT `ProductionPayment_bankId_fkey` FOREIGN KEY (`bankId`) REFERENCES `Bank`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
