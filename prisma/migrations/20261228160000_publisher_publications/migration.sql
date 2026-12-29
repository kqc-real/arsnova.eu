BEGIN;
-- CreateEnum
CREATE TYPE "PublisherLaunchMode" AS ENUM ('NONE', 'PASSWORD', 'TOKEN');

-- AlterTable
ALTER TABLE "PublisherQuiz" ADD COLUMN     "allowOrder" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "allowPresentation" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "allowSelection" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "allowTimer" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "archivedAt" TIMESTAMP(3),
ADD COLUMN     "launchAccessMode" "PublisherLaunchMode",
ADD COLUMN     "launchSecretHash" TEXT,
ADD COLUMN     "linkEnabled" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "policyRevision" INTEGER NOT NULL DEFAULT 1,
ADD COLUMN     "publishedVersionId" UUID;

-- CreateTable
CREATE TABLE "PublisherBookLink" (
    "slug" UUID NOT NULL,
    "quizId" UUID,
    "locale" TEXT NOT NULL,
    "domain" TEXT NOT NULL,

    CONSTRAINT "PublisherBookLink_pkey" PRIMARY KEY ("slug")
);

-- CreateTable
CREATE TABLE "PublisherPublication" (
    "id" UUID NOT NULL,
    "quizId" UUID NOT NULL,
    "number" INTEGER NOT NULL,
    "revision" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "document" JSONB NOT NULL,
    "publishedByAccountId" UUID NOT NULL,
    "publishedByName" TEXT NOT NULL,
    "publishedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "sourceVersionId" UUID,
    "requestId" UUID NOT NULL,
    "expectedRevision" INTEGER NOT NULL,
    "previousVersionId" UUID,

    CONSTRAINT "PublisherPublication_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "PublisherBookLink_quizId_key" ON "PublisherBookLink"("quizId");

-- CreateIndex
CREATE UNIQUE INDEX "PublisherPublication_requestId_key" ON "PublisherPublication"("requestId");

-- CreateIndex
CREATE UNIQUE INDEX "PublisherPublication_quizId_id_key" ON "PublisherPublication"("quizId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "PublisherPublication_quizId_number_key" ON "PublisherPublication"("quizId", "number");

-- AddForeignKey
ALTER TABLE "PublisherQuiz" ADD CONSTRAINT "PublisherQuiz_id_publishedVersionId_fkey" FOREIGN KEY ("id", "publishedVersionId") REFERENCES "PublisherPublication"("quizId", "id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "PublisherBookLink" ADD CONSTRAINT "PublisherBookLink_quizId_fkey" FOREIGN KEY ("quizId") REFERENCES "PublisherQuiz"("id") ON DELETE SET NULL ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "PublisherPublication" ADD CONSTRAINT "PublisherPublication_quizId_fkey" FOREIGN KEY ("quizId") REFERENCES "PublisherQuiz"("id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "PublisherPublication" ADD CONSTRAINT "PublisherPublication_publishedByAccountId_fkey" FOREIGN KEY ("publishedByAccountId") REFERENCES "PublisherAccount"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- Veröffentlichungen werden nie überschrieben. Eine Löschung der zugehörigen
-- Vorlage entfernt den Verlauf über den Fremdschlüssel.
CREATE FUNCTION publisher_reject_publication_update() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    RAISE EXCEPTION 'Immutable publisher publication';
END;
$$;
CREATE TRIGGER publisher_immutable_publication BEFORE UPDATE ON "PublisherPublication"
    FOR EACH ROW EXECUTE FUNCTION publisher_reject_publication_update();

-- Nur das Stilllegen durch ON DELETE SET NULL zulassen. Auch eine bereits
-- stillgelegte Adresse kann weder neu zugeordnet noch freigegeben werden.
CREATE FUNCTION publisher_preserve_book_link() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF TG_OP = 'UPDATE' AND OLD."quizId" IS NOT NULL AND NEW."quizId" IS NULL
       AND NEW."slug" = OLD."slug" AND NEW."domain" = OLD."domain" AND NEW."locale" = OLD."locale" THEN
        RETURN NEW;
    END IF;
    RAISE EXCEPTION 'Reserved publisher book link';
END;
$$;
CREATE TRIGGER publisher_permanent_book_link BEFORE UPDATE OR DELETE ON "PublisherBookLink"
    FOR EACH ROW EXECUTE FUNCTION publisher_preserve_book_link();
COMMIT;
