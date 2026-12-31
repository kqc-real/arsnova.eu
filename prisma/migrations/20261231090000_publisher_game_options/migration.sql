-- Published quizzes retain their original settings until explicitly delegated.
ALTER TABLE "PublisherQuiz" ADD COLUMN "allowGameOptions" BOOLEAN NOT NULL DEFAULT false;
