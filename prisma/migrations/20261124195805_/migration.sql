/*
  Warnings:

  - You are about to drop the `dictionaryentry` table. If the table is not empty, all the data it contains will be lost.

*/
-- DropTable
DROP TABLE `dictionaryentry`;

-- CreateTable
CREATE TABLE `Translation` (
    `id` VARCHAR(191) NOT NULL,
    `srcLang` VARCHAR(12) NOT NULL,
    `dstLang` VARCHAR(12) NOT NULL,
    `kind` VARCHAR(12) NOT NULL,
    `textHash` CHAR(64) NOT NULL,
    `text` VARCHAR(500) NOT NULL,
    `data` JSON NOT NULL,
    `source` VARCHAR(12) NOT NULL,
    `hits` INTEGER NOT NULL DEFAULT 0,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `Translation_srcLang_dstLang_textHash_key`(`srcLang`, `dstLang`, `textHash`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `DictEntry` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `word` VARCHAR(120) NOT NULL,
    `pos` VARCHAR(32) NOT NULL,
    `ipa` VARCHAR(128) NULL,
    `senses` JSON NOT NULL,
    `example` TEXT NULL,

    INDEX `DictEntry_word_idx`(`word`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `DictForm` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `form` VARCHAR(120) NOT NULL,
    `lemma` VARCHAR(120) NOT NULL,
    `tags` VARCHAR(120) NULL,

    INDEX `DictForm_form_idx`(`form`),
    UNIQUE INDEX `DictForm_form_lemma_key`(`form`, `lemma`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
