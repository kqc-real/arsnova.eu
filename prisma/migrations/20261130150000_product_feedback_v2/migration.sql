ALTER TYPE "ProductFeedbackAuditAction" ADD VALUE 'TRIAGE_CLASSIFIED';

ALTER TABLE "ProductFeedback"
    ADD COLUMN "collectionVersion" INTEGER NOT NULL DEFAULT 1,
    ADD COLUMN "submittedWithMessage" BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN "triageKind" TEXT,
    ADD COLUMN "triageArea" TEXT,
    ADD COLUMN "triageImpact" TEXT,
    ADD COLUMN "actionability" TEXT;
