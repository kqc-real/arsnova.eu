-- Alle bestehenden Vorlagen erben die bisherige Instanzvorgabe.
ALTER TABLE "PublisherQuiz" ADD COLUMN "launchOverride" "PublisherLaunchMode";
