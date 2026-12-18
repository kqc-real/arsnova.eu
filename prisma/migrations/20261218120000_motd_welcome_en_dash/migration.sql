-- Only correct the original English welcome copy. Preserve customised messages
-- and contentVersion so the punctuation change does not reopen a dismissed notice.
UPDATE "MotdLocale"
SET "markdown" = replace("markdown", 'feedback — or run', 'feedback – or run')
WHERE "motdId" = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
  AND "locale" = 'en'
  AND "markdown" = $v7en$# One click. You’re live.

Start instant pulse feedback — or run quizzes, polls, Q&A, Peer Instruction, team mode, and bonus codes. Mentimeter-style interaction without vendor lock-in. Kahoot energy with real teaching value. Slido-style Q&A plus full live engagement. No account, no tracking, open source, and free to use.

**Try it now**$v7en$;
