BEGIN;
-- Die logische Quiz-ID bleibt auch bei einer neuen internen Zeile gleich.
-- Bereits vor diesem Stand verwaiste Kennungen bleiben gesperrt.
ALTER TABLE "PublisherBookLink" ADD COLUMN "reservedSourceQuizId" UUID;
DROP TRIGGER publisher_permanent_book_link ON "PublisherBookLink";
UPDATE "PublisherBookLink" AS b SET "reservedSourceQuizId" = q."sourceQuizId"
  FROM "PublisherQuiz" AS q WHERE q."id" = b."quizId";
CREATE UNIQUE INDEX "PublisherBookLink_reservedSourceQuizId_key" ON "PublisherBookLink"("reservedSourceQuizId");

CREATE OR REPLACE FUNCTION publisher_preserve_book_link() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF TG_OP = 'INSERT' THEN
        SELECT q."sourceQuizId" INTO STRICT NEW."reservedSourceQuizId" FROM "PublisherQuiz" q
          WHERE q."id" = NEW."quizId";
        RETURN NEW;
    END IF;
    IF TG_OP = 'UPDATE' AND NEW."slug" = OLD."slug" AND NEW."domain" = OLD."domain"
       AND NEW."locale" = OLD."locale" AND NEW."reservedSourceQuizId" = OLD."reservedSourceQuizId" THEN
        IF OLD."quizId" IS NOT NULL AND NEW."quizId" IS NULL THEN
            RETURN NEW;
        END IF;
        IF OLD."quizId" IS NULL AND current_setting('arsnova.publisher_restore', true) = 'on'
           AND EXISTS (SELECT FROM "PublisherQuiz" q WHERE q."id" = NEW."quizId"
               AND q."sourceQuizId" = OLD."reservedSourceQuizId"
               AND NOT q."linkEnabled" AND q."launchSecretHash" IS NULL) THEN
            RETURN NEW;
        END IF;
    END IF;
    RAISE EXCEPTION 'Reserved publisher book link';
END;
$$;
CREATE TRIGGER publisher_permanent_book_link BEFORE INSERT OR UPDATE OR DELETE ON "PublisherBookLink"
    FOR EACH ROW EXECUTE FUNCTION publisher_preserve_book_link();
COMMIT;
