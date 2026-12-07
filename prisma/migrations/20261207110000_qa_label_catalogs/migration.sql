ALTER TYPE "QaModerationProfile" ADD VALUE 'general';
ALTER TYPE "QaModerationProfile" ADD VALUE 'teaching';
ALTER TYPE "QaModerationProfile" ADD VALUE 'talk';
ALTER TYPE "QaModerationProfile" ADD VALUE 'seminar';
ALTER TYPE "QaModerationProfile" ADD VALUE 'webinar';
ALTER TYPE "QaModerationProfile" ADD VALUE 'conference';
ALTER TYPE "QaContributionLabel" ADD VALUE 'inhalt';
ALTER TYPE "QaContributionLabel" ADD VALUE 'ablauf';
ALTER TYPE "QaContributionLabel" ADD VALUE 'technik';
ALTER TYPE "QaContributionLabel" ADD VALUE 'barrierefreiheit';
ALTER TYPE "QaContributionLabel" ADD VALUE 'klaerungsbedarf';
ALTER TYPE "QaContributionLabel" ADD VALUE 'wiederholung';
ALTER TYPE "QaContributionLabel" ADD VALUE 'tempo';
ALTER TYPE "QaContributionLabel" ADD VALUE 'materialfehler';
ALTER TYPE "QaContributionLabel" ADD VALUE 'pruefung';
ALTER TYPE "QaContributionLabel" ADD VALUE 'vertiefungsfrage';
ALTER TYPE "QaContributionLabel" ADD VALUE 'folien';
ALTER TYPE "QaContributionLabel" ADD VALUE 'feedback_erbeten';
ALTER TYPE "QaContributionLabel" ADD VALUE 'methodenfrage';
ALTER TYPE "QaContributionLabel" ADD VALUE 'ergebnis';
ALTER TYPE "QaContributionLabel" ADD VALUE 'thesenbeitrag';
ALTER TYPE "QaContributionLabel" ADD VALUE 'diskussionsimpuls';
ALTER TYPE "QaContributionLabel" ADD VALUE 'zugang';
ALTER TYPE "QaContributionLabel" ADD VALUE 'audio_video';
ALTER TYPE "QaContributionLabel" ADD VALUE 'aufzeichnung';
ALTER TYPE "QaContributionLabel" ADD VALUE 'programm';
ALTER TYPE "QaContributionLabel" ADD VALUE 'raumwechsel';
ALTER TYPE "QaContributionLabel" ADD VALUE 'austausch';
ALTER TYPE "QaContributionLabel" ADD VALUE 'frage_an_alle';
ALTER TYPE "QaContributionLabel" ADD VALUE 'perspektive';

ALTER TABLE "Session" ADD COLUMN "qaLabelCatalogProfile" "QaModerationProfile";

UPDATE "Session"
SET "qaLabelCatalogProfile" = "qaAutoLabelProfile"
WHERE "qaAutoLabelProfile" IS NOT NULL;
