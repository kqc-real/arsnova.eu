CREATE TYPE "QaModerationProfile" AS ENUM ('workshop', 'panel');
CREATE TYPE "QaContributionLabel" AS ENUM (
  'aufgabenklaerung', 'bearbeitungszeit', 'teilnahme_blockiert',
  'nachfrage', 'belegfrage', 'gegenposition', 'praxisfrage'
);
CREATE TYPE "QaContributionLabelState" AS ENUM ('PENDING', 'READY', 'FAILED');

ALTER TABLE "Session"
  ADD COLUMN "qaAutoLabelProfile" "QaModerationProfile",
  ADD COLUMN "qaLabelRevision" INTEGER NOT NULL DEFAULT 0;

ALTER TABLE "QaQuestion"
  ADD COLUMN "moderationLabelProfile" "QaModerationProfile",
  ADD COLUMN "moderationLabelState" "QaContributionLabelState",
  ADD COLUMN "moderationLabel" "QaContributionLabel",
  ADD COLUMN "moderationLabelByAuthor" BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN "moderationLabelNextAt" TIMESTAMP(3),
  ADD COLUMN "moderationLabelClaim" TEXT,
  ADD COLUMN "moderationLabelFailures" INTEGER NOT NULL DEFAULT 0;

CREATE INDEX "QaQuestion_due_moderation_label_idx"
  ON "QaQuestion" ("moderationLabelNextAt", "id")
  WHERE "moderationLabelState" = 'PENDING' AND "status" <> 'DELETED';

CREATE FUNCTION arsnova_prepare_qa_moderation_label()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW."status" = 'DELETED' THEN
      RETURN NEW;
    END IF;
    SELECT "qaAutoLabelProfile" INTO NEW."moderationLabelProfile"
    FROM "Session" WHERE "id" = NEW."sessionId";
  ELSIF NEW."text" IS NOT DISTINCT FROM OLD."text" OR OLD."moderationLabelByAuthor" THEN
    RETURN NEW;
  END IF;

  -- Queue state is stored on the contribution in the same transaction.
  IF NEW."moderationLabelProfile" IS NOT NULL THEN
    NEW."moderationLabelState" := 'PENDING';
    NEW."moderationLabel" := NULL;
    NEW."moderationLabelClaim" := NULL;
    NEW."moderationLabelFailures" := 0;
    NEW."moderationLabelNextAt" := timezone('UTC', statement_timestamp());
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER "QaQuestion_prepare_moderation_label"
  BEFORE INSERT OR UPDATE OF "text" ON "QaQuestion"
  FOR EACH ROW EXECUTE FUNCTION arsnova_prepare_qa_moderation_label();
