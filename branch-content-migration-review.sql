-- CreateEnum
CREATE TYPE "BranchPageSectionType" AS ENUM ('OVERVIEW', 'MANAGEMENT', 'PROGRAMS', 'ACTIVITIES', 'GALLERY', 'ACHIEVEMENTS', 'CONTACT');

-- AlterTable
ALTER TABLE "MediaItem" ADD COLUMN     "branchId" UUID;

-- AlterTable
ALTER TABLE "NewsArticle" ADD COLUMN     "branchId" UUID;

-- CreateTable
CREATE TABLE "BranchPageSection" (
    "id" UUID NOT NULL,
    "branchId" UUID NOT NULL,
    "authorId" UUID NOT NULL,
    "reviewerId" UUID,
    "section" "BranchPageSectionType" NOT NULL,
    "language" "NewsLanguage" NOT NULL,
    "content" JSONB NOT NULL,
    "publishedContent" JSONB,
    "status" "NewsTranslationStatus" NOT NULL DEFAULT 'DRAFT',
    "reviewerNotes" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "publishedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BranchPageSection_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "BranchPageSection_branchId_status_section_idx" ON "BranchPageSection"("branchId", "status", "section");

-- CreateIndex
CREATE INDEX "BranchPageSection_authorId_createdAt_idx" ON "BranchPageSection"("authorId", "createdAt");

-- CreateIndex
CREATE INDEX "BranchPageSection_reviewerId_reviewedAt_idx" ON "BranchPageSection"("reviewerId", "reviewedAt");

-- CreateIndex
CREATE UNIQUE INDEX "BranchPageSection_branchId_section_language_key" ON "BranchPageSection"("branchId", "section", "language");

-- CreateIndex
CREATE INDEX "MediaItem_branchId_status_createdAt_idx" ON "MediaItem"("branchId", "status", "createdAt");

-- CreateIndex
CREATE INDEX "NewsArticle_branchId_createdAt_idx" ON "NewsArticle"("branchId", "createdAt");

-- AddForeignKey
ALTER TABLE "BranchPageSection" ADD CONSTRAINT "BranchPageSection_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BranchPageSection" ADD CONSTRAINT "BranchPageSection_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BranchPageSection" ADD CONSTRAINT "BranchPageSection_reviewerId_fkey" FOREIGN KEY ("reviewerId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NewsArticle" ADD CONSTRAINT "NewsArticle_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MediaItem" ADD CONSTRAINT "MediaItem_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
