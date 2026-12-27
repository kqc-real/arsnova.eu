# Codeinventar der Phase 0a

Diese Momentaufnahme erfasst den gesamten [Vergleich von `main` (`14c9d67a`) mit PR #896 (`23dae13c`)](https://github.com/kqc-real/arsnova.eu/compare/14c9d67a...23dae13c) vor Aufnahme des Inventars. Sie schließt die Vorgänger-PRs ein. Die Quellverweise führen auf diesen Stand. Entfallene Namen verweisen auf die frühere Fassung.

Die [fachlichen Begriffe](../../GLOSSAR.md#phase-0a-im-beispiel), das [Domänenmodell](../../diagrams/architecture-overview.md#fachliches-domänenmodell) und die [Abläufe](DURCHLAEUFE.md) erklären, wie die Bausteine zusammenwirken.

## Überblick

Der untersuchte Stand umfasst **2.667 Dateien**. Phase 0a hat davon **141 Dateien** hinzugefügt oder verändert. Unter den 31 neuen Modulen sind zwölf für die Anwendung, acht für Tests und elf für die Abnahme von Phase 0a. Die Spalte »Bestand« enthält alles, was am Ende vorhanden ist. Die drei rechten Spalten zeigen die Änderungen gegenüber `main`.

| Art                      | Bestand | Neu | Geändert | Entfallen |
| ------------------------ | ------: | --: | -------: | --------: |
| Module                   |   1.260 |  31 |       51 |         0 |
| Klassen                  |     222 |   6 |       16 |         0 |
| Funktionen               |   6.458 | 169 |       34 |         3 |
| Methoden                 |   3.530 |  42 |      125 |         1 |
| Objektmethoden           |   1.380 |  26 |       11 |         0 |
| Konstruktoren            |      83 |   3 |        5 |         0 |
| Getter                   |      29 |   4 |        0 |         0 |
| Setter                   |       5 |   0 |        0 |         0 |
| Typaliase                |   1.364 |  16 |        6 |         0 |
| Interfaces               |     243 |   3 |        1 |         0 |
| Konstanten               |   4.058 |  46 |        5 |         0 |
| Schemata in Shared Types |     763 |  10 |       29 |         0 |
| tRPC-Router              |      24 |   0 |        5 |         0 |
| tRPC-Verfahren           |     227 |   2 |       51 |         0 |
| Prisma-Modelle           |      51 |   5 |        7 |         0 |
| Prisma-Felder            |     701 |  70 |        0 |         0 |
| SQL-Funktionen           |      77 |  16 |        0 |         0 |
| SQL-Trigger              |      42 |  11 |        0 |         0 |

Ein Modul entspricht hier einer TypeScript-, JavaScript-, Astro- oder Python-Datei. Die Zahlen enthalten Tests, Skripte und Deklarationsdateien. Funktionen umfassen auch benannte lokale Funktionen und Variablen mit Funktionswert. Klassenmethoden und Objektmethoden stehen getrennt. Anonyme Rückrufe und reine Überladsignaturen bleiben außen vor. Als Schema zählen Werte in `libs/shared-types` mit dem Namensende `Schema` oder `Enum`. Bei Prisma zählen alle Modellblöcke einschließlich `@@ignore`, bei SQL die Definitionen je Skript oder Migration.

Für die Zuordnung zählen Dateipfad, Art und qualifizierter Name. »Geändert« bedeutet, dass sich der erfasste Quelltext unterscheidet. Das kann auch an Formatierung oder Kommentaren liegen. Eine reine Verschiebung der Zeilennummer zählt nicht. Die Änderung einer Methode kann zugleich ihre Klasse und ihr Modul betreffen. Die Zeilen lassen sich daher nicht zu fachlichen Änderungen addieren.

Beispiel für einen Ortswechsel ist `buildQuizUploadPayloadFromStoredQuiz`. Die Funktion entfällt in `routers/quiz.ts` und taucht in `lib/freeQuiz.ts` wieder auf.

## Die zwölf neuen Anwendungsmodule

| Aufgabe              | Modul                                                                                                                                                      | Verantwortung                                                                                                       |
| -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| Entwurf              | Frontend · [`quiz-workspace.ts`](https://github.com/kqc-real/arsnova.eu/blob/23dae13c/apps/frontend/src/app/features/quiz/data/quiz-workspace.ts#L1)       | Vermittelt zwischen Editor und Speicher. Kapselt Zugriffsprüfung, Revision und Speicherergebnis.                    |
| Kopie                | Frontend · [`quiz-copy-journal.ts`](https://github.com/kqc-real/arsnova.eu/blob/23dae13c/apps/frontend/src/app/features/quiz/data/quiz-copy-journal.ts#L1) | Hält Kopien mitsamt Lernzielen und Löschungen fest, damit der Browser unterbrochene Vorgänge wieder aufnehmen kann. |
| Voreinstellungen     | Frontend · [`local-quiz-preset.ts`](https://github.com/kqc-real/arsnova.eu/blob/23dae13c/apps/frontend/src/app/features/quiz/data/local-quiz-preset.ts#L1) | Überträgt die im Browser gewählten Optionen auf die Startdaten des Quiz.                                            |
| Start im Browser     | Frontend · [`free-quiz-start.ts`](https://github.com/kqc-real/arsnova.eu/blob/23dae13c/apps/frontend/src/app/features/quiz/data/free-quiz-start.ts#L1)     | Erkennt Wiederholungen eines noch offenen Startversuchs und verwendet dessen Nachweise erneut.                      |
| Live-Kopie           | Backend · [`freeQuiz.ts`](https://github.com/kqc-real/arsnova.eu/blob/23dae13c/apps/backend/src/lib/freeQuiz.ts#L1)                                        | Prüft den Upload und das Speicherkontingent und schreibt den Quizstand für den Einsatz im Raum.                     |
| Start auf dem Server | Backend · [`freeQuizStart.ts`](https://github.com/kqc-real/arsnova.eu/blob/23dae13c/apps/backend/src/lib/freeQuizStart.ts#L1)                              | Ordnet eine wiederholte Startanfrage dem gespeicherten Vorgang zu.                                                  |
| Eintritt             | Backend · [`quizRuns.ts`](https://github.com/kqc-real/arsnova.eu/blob/23dae13c/apps/backend/src/lib/quizRuns.ts#L1)                                        | Prüft die Bindung an den Quizdurchlauf und bestätigt die Quizteilnahme.                                             |
| Wechsel              | Frontend · [`quiz-run.ts`](https://github.com/kqc-real/arsnova.eu/blob/23dae13c/apps/frontend/src/app/features/session/quiz-run.ts#L1)                     | Ordnet Anfragen und Aktualisierungen einem Durchlauf zu und erkennt veraltete Wechsel.                              |
| Ergebnisse           | Backend · [`quizRunResults.ts`](https://github.com/kqc-real/arsnova.eu/blob/23dae13c/apps/backend/src/lib/quizRunResults.ts#L1)                            | Prüft Teilnahme und Zeitfenster für persönliche Ergebnisse und Feedback.                                            |
| Historie             | Backend · [`quizRunHistory.ts`](https://github.com/kqc-real/arsnova.eu/blob/23dae13c/apps/backend/src/lib/quizRunHistory.ts#L1)                            | Prüft den privaten Zugriff und lädt Ausschnitte der Historie.                                                       |
| Löschschutz          | Backend · [`quizRunRetention.ts`](https://github.com/kqc-real/arsnova.eu/blob/23dae13c/apps/backend/src/lib/quizRunRetention.ts#L1)                        | Setzt Löschschutz um und regelt, welche Daten bei der Bereinigung erhalten bleiben.                                 |
| Bericht              | Shared Types · [`quiz-run-report.ts`](https://github.com/kqc-real/arsnova.eu/blob/23dae13c/libs/shared-types/src/quiz-run-report.ts#L1)                    | Erzeugt lokalisierte Beschriftungen, Durchlaufdaten und CSV-Zeilen für den Export.                                  |

## Neue Klassen, Verfahren und Modelle

- **Anwendung** · [`FreeQuizStartAttempt`](https://github.com/kqc-real/arsnova.eu/blob/23dae13c/apps/frontend/src/app/features/quiz/data/free-quiz-start.ts#L10), [`QuizCopyJournal`](https://github.com/kqc-real/arsnova.eu/blob/23dae13c/apps/frontend/src/app/features/quiz/data/quiz-copy-journal.ts#L23), [`LocalQuizWorkspaceFacade`](https://github.com/kqc-real/arsnova.eu/blob/23dae13c/apps/frontend/src/app/features/quiz/data/quiz-workspace.ts#L62), [`QuizWorkspaceFacade`](https://github.com/kqc-real/arsnova.eu/blob/23dae13c/apps/frontend/src/app/features/quiz/data/quiz-workspace.ts#L159), [`QuizAccessDenied`](https://github.com/kqc-real/arsnova.eu/blob/23dae13c/apps/frontend/src/app/features/quiz/data/quiz-workspace.ts#L339)
- **Tests** · [`MemoryWorkspace`](https://github.com/kqc-real/arsnova.eu/blob/23dae13c/apps/frontend/src/app/features/quiz/data/quiz-workspace.spec.ts#L32)
- **tRPC** · [`admin.applyQuizRunProtection`](https://github.com/kqc-real/arsnova.eu/blob/23dae13c/apps/backend/src/routers/admin.ts#L797), [`session.enterQuizRun`](https://github.com/kqc-real/arsnova.eu/blob/23dae13c/apps/backend/src/routers/session.ts#L6039)
- **Prisma** · [`QuizRun`](https://github.com/kqc-real/arsnova.eu/blob/23dae13c/prisma/schema.prisma#L236), [`QuizRunParticipant`](https://github.com/kqc-real/arsnova.eu/blob/23dae13c/prisma/schema.prisma#L266), [`QuizRunAudit`](https://github.com/kqc-real/arsnova.eu/blob/23dae13c/prisma/schema.prisma#L286), [`QuizRunControl`](https://github.com/kqc-real/arsnova.eu/blob/23dae13c/prisma/schema.prisma#L298), [`FreeQuizStartReplay`](https://github.com/kqc-real/arsnova.eu/blob/23dae13c/prisma/schema.prisma#L1199)

Die Namen und Aufrufarten aller 227 tRPC-Verfahren stimmen mit dem [Verfahrensverzeichnis](https://github.com/kqc-real/arsnova.eu/blob/23dae13c/.github/trpc-dod-baseline.json) überein. Für die Beziehungen der fünf neuen Modelle siehe [Durchlaufmodelle](../../diagrams/diagrams.md#durchlaufmodelle).

## Verzeichnis nach Datei

Die aufklappbaren Abschnitte nennen alle 141 betroffenen Dateien und die dort erfassten neuen, geänderten oder entfallenen Deklarationen. Jeder Dateipfad führt zum Quelltext. Bei qualifizierten Namen ist der letzte Teil der Suchbegriff, etwa `retrying` in `FreeQuizStartAttempt.retrying`. Wiederholt vorkommende Namen tragen die Zeilennummer.

<details>
<summary>Frontend · 23 Dateien</summary>

- [`apps/frontend/src/app/core/session-results-export.service.ts`](https://github.com/kqc-real/arsnova.eu/blob/23dae13c/apps/frontend/src/app/core/session-results-export.service.ts) · geändert
  - Klasse · geändert · `SessionResultsExportService`
  - Methode · geändert · `SessionResultsExportService.exportPdfFromSessionCode`
- [`apps/frontend/src/app/core/trpc.client.ts`](https://github.com/kqc-real/arsnova.eu/blob/23dae13c/apps/frontend/src/app/core/trpc.client.ts) · geändert
  - Konstante · geändert · `INSTANCE_CREATE_PATHS`
- [`apps/frontend/src/app/features/admin/admin.component.ts`](https://github.com/kqc-real/arsnova.eu/blob/23dae13c/apps/frontend/src/app/features/admin/admin.component.ts) · geändert
  - Klasse · geändert · `AdminComponent`
  - Methode · geändert · `AdminComponent.lookupByCode`, `AdminComponent.openSessionDetail`, `AdminComponent.deleteSelectedSession`, `AdminComponent.extractErrorMessage`
- [`apps/frontend/src/app/features/home/home.component.ts`](https://github.com/kqc-real/arsnova.eu/blob/23dae13c/apps/frontend/src/app/features/home/home.component.ts) · geändert
  - Typ · geändert · `HostSessionCta`
  - Klasse · geändert · `HomeComponent`
  - Methode · geändert · `HomeComponent.endHostedSessionFromHome`, `HomeComponent.resolveHostSessionCtaFromInfo`
- [`apps/frontend/src/app/features/quiz/data/free-quiz-start.ts`](https://github.com/kqc-real/arsnova.eu/blob/23dae13c/apps/frontend/src/app/features/quiz/data/free-quiz-start.ts) · neu
  - Funktion · neu · `newAttempt`
  - Klasse · neu · `FreeQuizStartAttempt`
  - Methode · neu · `FreeQuizStartAttempt.retrying`, `FreeQuizStartAttempt.prepare`, `FreeQuizStartAttempt.complete`
- [`apps/frontend/src/app/features/quiz/data/local-quiz-preset.ts`](https://github.com/kqc-real/arsnova.eu/blob/23dae13c/apps/frontend/src/app/features/quiz/data/local-quiz-preset.ts) · neu
  - Funktion · neu · `applyLocalQuizPreset`, `applyLocalQuizPreset.optionEnabled`
- [`apps/frontend/src/app/features/quiz/data/quiz-copy-journal.ts`](https://github.com/kqc-real/arsnova.eu/blob/23dae13c/apps/frontend/src/app/features/quiz/data/quiz-copy-journal.ts) · neu
  - Interface · neu · `QuizCopy`
  - Konstante · neu · `COPY_KEY`, `DELETED_COPY`
  - Funktion · neu · `copyStorageError`
  - Klasse · neu · `QuizCopyJournal`
  - Konstruktor · neu · `QuizCopyJournal.constructor`
  - Methode · neu · `QuizCopyJournal.markDeleted`, `QuizCopyJournal.deletions`, `QuizCopyJournal.read`, `QuizCopyJournal.forget`, `QuizCopyJournal.commit`
- [`apps/frontend/src/app/features/quiz/data/quiz-import-normalizer.ts`](https://github.com/kqc-real/arsnova.eu/blob/23dae13c/apps/frontend/src/app/features/quiz/data/quiz-import-normalizer.ts) · geändert
  - Funktion · geändert · `normalizeQuizImportPayload`
- [`apps/frontend/src/app/features/quiz/data/quiz-store.service.ts`](https://github.com/kqc-real/arsnova.eu/blob/23dae13c/apps/frontend/src/app/features/quiz/data/quiz-store.service.ts) · geändert
  - Interface · geändert · `QuizDocument`
  - Klasse · geändert · `QuizStoreService`
  - Methode · geändert · `QuizStoreService.onStorageChanged`, `QuizStoreService.duplicateQuiz`, `QuizStoreService.deleteQuizzes`, `QuizStoreService.exportQuiz`, `QuizStoreService.readNormalizedQuizFromLocalStorage`, `QuizStoreService.getUploadPayload`, `QuizStoreService.importQuiz`, `QuizStoreService.ensureDemoQuiz`, `QuizStoreService.loadFromStorage`, `QuizStoreService.persistToStorage`, `QuizStoreService.restoreExportSnapshot`, `QuizStoreService.syncFromYjsOrSeed`, `QuizStoreService.onYjsRootChanged`, `QuizStoreService.applyYjsLearningObjectivesSnapshot`, `QuizStoreService.applyYjsSnapshot`, `QuizStoreService.writeYjsSnapshot`
  - Methode · neu · `QuizStoreService.buildExport`, `QuizStoreService.upgradeHistoryScope`, `QuizStoreService.backupCollection`, `QuizStoreService.restoreCollection`, `QuizStoreService.checkedCopy`, `QuizStoreService.publishCopies`, `QuizStoreService.writeCopiesToYjs`, `QuizStoreService.reconcileCopiedQuizzes`, `QuizStoreService.restorePendingCopies`, `QuizStoreService.readCopyJournal`, `QuizStoreService.hasNewerLibraryMirror`
  - Funktion · neu · `QuizStoreService.publishCopies.claim`, `QuizStoreService.publishCopies.register`, `copyQuestionOptions`, `prepareLiveQuizUpload`, `prepareLiveQuizUpload.invalid`
  - Funktion · geändert · `QuizStoreService.ensureDemoQuiz.reseedDemoFromPayload`, `normalizeStoredQuiz`, `validateQuestionInput`
- [`apps/frontend/src/app/features/quiz/data/quiz-workspace.ts`](https://github.com/kqc-real/arsnova.eu/blob/23dae13c/apps/frontend/src/app/features/quiz/data/quiz-workspace.ts) · neu
  - Typ · neu · `QuizDraftEditor`, `LocalQuizTools`, `QuizSaveResult`, `QuizWorkspaceDraft`, `WorkspaceStatus`
  - Interface · neu · `QuizDraftSnapshot`, `QuizWorkspaceAdapter`
  - Klasse · neu · `LocalQuizWorkspaceFacade`, `QuizWorkspaceFacade`, `QuizAccessDenied`
  - Methode · neu · `LocalQuizWorkspaceFacade.load`, `QuizWorkspaceFacade.current`, `QuizWorkspaceFacade.join`, `QuizWorkspaceFacade.close`, `QuizWorkspaceFacade.open`, `QuizWorkspaceFacade.acceptCurrent`, `QuizWorkspaceFacade.objectives`, `QuizWorkspaceFacade.change`, `QuizWorkspaceFacade.save`, `QuizWorkspaceFacade.persist`
  - Objektmethode · neu · `LocalQuizWorkspaceFacade.load.isCurrent`, `LocalQuizWorkspaceFacade.load.hasConflict`, `LocalQuizWorkspaceFacade.load.accept`, `QUIZ_WORKSPACE.factory`
  - Konstante · neu · `QUIZ_WORKSPACE`
  - Konstruktor · neu · `QuizWorkspaceFacade.constructor`
  - Getter · neu · `QuizWorkspaceFacade.local`
  - Funktion · neu · `injectQuizWorkspace`
- [`apps/frontend/src/app/features/quiz/quiz-edit/quiz-edit.component.ts`](https://github.com/kqc-real/arsnova.eu/blob/23dae13c/apps/frontend/src/app/features/quiz/quiz-edit/quiz-edit.component.ts) · geändert
  - Klasse · geändert · `QuizEditComponent`
  - Getter · neu · `QuizEditComponent.id`
  - Konstruktor · geändert · `QuizEditComponent.constructor`
  - Methode · geändert · `QuizEditComponent.hasPendingChanges`, `QuizEditComponent.saveAll`, `QuizEditComponent.openPreview`, `QuizEditComponent.addAnotherQuestion`, `QuizEditComponent.commitAllQuestionChanges`, `QuizEditComponent.commitSettings`, `QuizEditComponent.commitMetadata`, `QuizEditComponent.cancelAllChanges`, `QuizEditComponent.setQuestionEnabledFlag`, `QuizEditComponent.confirmDiscardPendingChangesIfNeeded`, `QuizEditComponent.deleteQuestion`, `QuizEditComponent.onQuestionDrop`, `QuizEditComponent.moveQuestion`, `QuizEditComponent.validateMetadataForm`
  - Methode · neu · `QuizEditComponent.hasFormChanges`, `QuizEditComponent.retryLoad`, `QuizEditComponent.persistDraft`
- [`apps/frontend/src/app/features/quiz/quiz-learning-objectives/learning-objective-job.client.ts`](https://github.com/kqc-real/arsnova.eu/blob/23dae13c/apps/frontend/src/app/features/quiz/quiz-learning-objectives/learning-objective-job.client.ts) · geändert
  - Klasse · geändert · `LearningObjectiveJobClient`
- [`apps/frontend/src/app/features/quiz/quiz-learning-objectives/learning-objective-job.component.ts`](https://github.com/kqc-real/arsnova.eu/blob/23dae13c/apps/frontend/src/app/features/quiz/quiz-learning-objectives/learning-objective-job.component.ts) · geändert
  - Klasse · geändert · `LearningObjectiveJobComponent`
- [`apps/frontend/src/app/features/quiz/quiz-learning-objectives/quiz-learning-objectives.component.ts`](https://github.com/kqc-real/arsnova.eu/blob/23dae13c/apps/frontend/src/app/features/quiz/quiz-learning-objectives/quiz-learning-objectives.component.ts) · geändert
  - Klasse · geändert · `QuizLearningObjectivesComponent`
  - Getter · neu · `QuizLearningObjectivesComponent.backgroundJobs`
  - Methode · neu · `QuizLearningObjectivesComponent.ngOnInit`
  - Methode · geändert · `QuizLearningObjectivesComponent.deriveLearningObjectives`, `QuizLearningObjectivesComponent.confirmAllGeneratedObjectives`, `QuizLearningObjectivesComponent.save`, `QuizLearningObjectivesComponent.confirmDelete`, `QuizLearningObjectivesComponent.confirmDeleteAllDrafts`, `QuizLearningObjectivesComponent.resolveSyncConflict`, `QuizLearningObjectivesComponent.applyPublishedDerivationDrafts`
  - Konstruktor · geändert · `QuizLearningObjectivesComponent.constructor`
- [`apps/frontend/src/app/features/quiz/quiz-list/bonus-codes-dialog.component.ts`](https://github.com/kqc-real/arsnova.eu/blob/23dae13c/apps/frontend/src/app/features/quiz/quiz-list/bonus-codes-dialog.component.ts) · geändert
  - Klasse · geändert · `BonusCodesDialogComponent`
  - Methode · geändert · `BonusCodesDialogComponent.ngOnInit`
  - Funktion · neu · `BonusCodesDialogComponent.ngOnInit.page`
- [`apps/frontend/src/app/features/quiz/quiz-list/quiz-list.component.ts`](https://github.com/kqc-real/arsnova.eu/blob/23dae13c/apps/frontend/src/app/features/quiz/quiz-list/quiz-list.component.ts) · geändert
  - Klasse · geändert · `QuizListComponent`
  - Methode · geändert · `QuizListComponent.startLiveSession`, `QuizListComponent.resolveQuizHistoryAccessProof`, `QuizListComponent.bindLegacyQuizHistoryScope`
  - Funktion · entfallen · [`QuizListComponent.startLiveSession.optionEnabled`](https://github.com/kqc-real/arsnova.eu/blob/14c9d67a/apps/frontend/src/app/features/quiz/quiz-list/quiz-list.component.ts#L1539)
- [`apps/frontend/src/app/features/quiz/quiz-new/quiz-new.component.ts`](https://github.com/kqc-real/arsnova.eu/blob/23dae13c/apps/frontend/src/app/features/quiz/quiz-new/quiz-new.component.ts) · geändert
  - Klasse · geändert · `QuizNewComponent`
- [`apps/frontend/src/app/features/quiz/quiz-preview/quiz-preview.component.ts`](https://github.com/kqc-real/arsnova.eu/blob/23dae13c/apps/frontend/src/app/features/quiz/quiz-preview/quiz-preview.component.ts) · geändert
  - Klasse · geändert · `QuizPreviewComponent`
  - Getter · neu · `QuizPreviewComponent.id`
  - Konstruktor · geändert · `QuizPreviewComponent.constructor`
  - Methode · geändert · `QuizPreviewComponent.ngOnDestroy`, `QuizPreviewComponent.openLiveStartDialogForMode`, `QuizPreviewComponent.cancelInlineEditMode`, `QuizPreviewComponent.finishInlineEditMode`, `QuizPreviewComponent.confirmDiscardUnsavedIfNeeded`, `QuizPreviewComponent.persistInlineEditsNow`, `QuizPreviewComponent.commitInlineEdits`, `QuizPreviewComponent.buildLiveStartPayload`, `QuizPreviewComponent.startLiveSession`
  - Funktion · neu · `QuizPreviewComponent.startLiveSession.isCurrent`
  - Funktion · entfallen · [`QuizPreviewComponent.startLiveSession.optionEnabled`](https://github.com/kqc-real/arsnova.eu/blob/14c9d67a/apps/frontend/src/app/features/quiz/quiz-preview/quiz-preview.component.ts#L1507)
- [`apps/frontend/src/app/features/quiz/quiz-sync/quiz-sync.component.ts`](https://github.com/kqc-real/arsnova.eu/blob/23dae13c/apps/frontend/src/app/features/quiz/quiz-sync/quiz-sync.component.ts) · geändert
  - Klasse · geändert · `QuizSyncComponent`
- [`apps/frontend/src/app/features/session/quiz-run.ts`](https://github.com/kqc-real/arsnova.eu/blob/23dae13c/apps/frontend/src/app/features/session/quiz-run.ts) · neu
  - Typ · neu · `RunReference`
  - Funktion · neu · `runRequest`, `acceptsRun`, `runUpdate`
- [`apps/frontend/src/app/features/session/session-host/session-host.component.ts`](https://github.com/kqc-real/arsnova.eu/blob/23dae13c/apps/frontend/src/app/features/session/session-host/session-host.component.ts) · geändert
  - Klasse · geändert · `SessionHostComponent`
  - Methode · neu · `SessionHostComponent.exportSelection`, `SessionHostComponent.applyHostSession`, `SessionHostComponent.attachPreparedQuizToSession`
  - Methode · geändert · `SessionHostComponent.followModerationCompassSource`, `SessionHostComponent.reloadSessionInfo`, `SessionHostComponent.ensureStatusSubscription`, `SessionHostComponent.ensureCurrentQuestionSubscription`, `SessionHostComponent.ensureVoteProgressSubscription`, `SessionHostComponent.hasExportableResultsAfterSessionEnd`, `SessionHostComponent.shouldWarnAboutBonusCodesOnLeave`, `SessionHostComponent.abortUnconfiguredQaCreateAndReturnHome`, `SessionHostComponent.requestSessionEnd`, `SessionHostComponent.syncCurrentQuestionForHost`, `SessionHostComponent.syncHostVoteProgress`, `SessionHostComponent.isSameHostVoteProgress`, `SessionHostComponent.startQuizSelectionFlow`, `SessionHostComponent.buildFreetextWordCloudPresenterProjection`, `SessionHostComponent.publishFreetextWordCloudProjection`, `SessionHostComponent.toggleQuizPause`, `SessionHostComponent.nextQuestion`, `SessionHostComponent.executeSkipQuestion`, `SessionHostComponent.prevQuestion`, `SessionHostComponent.revealAnswers`, `SessionHostComponent.revealResults`, `SessionHostComponent.startDiscussion`, `SessionHostComponent.startSecondRound`, `SessionHostComponent.loadLeaderboard`, `SessionHostComponent.loadFinishedConfidenceSummary`, `SessionHostComponent.loadLearningOverview`, `SessionHostComponent.loadFeedbackSummary`, `SessionHostComponent.exportSessionResultsCsv`, `SessionHostComponent.exportSessionResultsPdf`, `SessionHostComponent.exportQaQuestionsCsv`, `SessionHostComponent.loadAllQaQuestionsForExportSnapshot`, `SessionHostComponent.refreshCurrentQuestionForHost`, `SessionHostComponent.refreshHostVoteProgress`, `SessionHostComponent.refreshLiveFreetext`
  - Methode · entfallen · [`SessionHostComponent.attachUploadedQuizToSession`](https://github.com/kqc-real/arsnova.eu/blob/14c9d67a/apps/frontend/src/app/features/session/session-host/session-host.component.ts#L12883)
  - Konstruktor · geändert · `SessionHostComponent.constructor`
  - Objektmethode · geändert · `SessionHostComponent.ensureStatusSubscription.onData`, `SessionHostComponent.ensureCurrentQuestionSubscription.onData`, `SessionHostComponent.ensureCurrentQuestionSubscription.onError`, `SessionHostComponent.ensureVoteProgressSubscription.onData`, `SessionHostComponent.ensureVoteProgressSubscription.onError`
  - Funktion · neu · `SessionHostComponent.refreshLiveFreetext.current`
- [`apps/frontend/src/app/features/session/session-present/session-present.component.ts`](https://github.com/kqc-real/arsnova.eu/blob/23dae13c/apps/frontend/src/app/features/session/session-present/session-present.component.ts) · geändert
  - Klasse · geändert · `SessionPresentComponent`
  - Methode · geändert · `SessionPresentComponent.startPresenterQuiz`, `SessionPresentComponent.revealPresenterAnswers`, `SessionPresentComponent.skipPresenterQuestion`, `SessionPresentComponent.revealPresenterResults`, `SessionPresentComponent.startPresenterDiscussion`, `SessionPresentComponent.startPresenterSecondRound`, `SessionPresentComponent.advancePresenterQuiz`, `SessionPresentComponent.pausePresenterQuiz`, `SessionPresentComponent.resumePresenterQuiz`, `SessionPresentComponent.adoptPresenterStatus`, `SessionPresentComponent.refreshSessionMeta`, `SessionPresentComponent.loadPresenterLeaderboards`, `SessionPresentComponent.refreshLiveFreetext`, `SessionPresentComponent.publishPresenterFreetextWordCloud`, `SessionPresentComponent.refreshFreetextWordCloudProjection`, `SessionPresentComponent.refreshHostQuestion`, `SessionPresentComponent.refreshHostVoteProgress`, `SessionPresentComponent.ensurePresenterSubscriptions`
  - Methode · neu · `SessionPresentComponent.applyPresenterSession`
  - Funktion · neu · `SessionPresentComponent.refreshLiveFreetext.current`, `SessionPresentComponent.refreshFreetextWordCloudProjection.current`
  - Objektmethode · geändert · `SessionPresentComponent.ensurePresenterSubscriptions.onData` (Z. 4486), `SessionPresentComponent.ensurePresenterSubscriptions.onError` (Z. 4505), `SessionPresentComponent.ensurePresenterSubscriptions.onData` (Z. 4515), `SessionPresentComponent.ensurePresenterSubscriptions.onError` (Z. 4522), `SessionPresentComponent.ensurePresenterSubscriptions.onData` (Z. 4533)
- [`apps/frontend/src/app/features/session/session-vote/session-vote.component.ts`](https://github.com/kqc-real/arsnova.eu/blob/23dae13c/apps/frontend/src/app/features/session/session-vote/session-vote.component.ts) · geändert
  - Klasse · geändert · `SessionVoteComponent`
  - Konstruktor · geändert · `SessionVoteComponent.constructor`
  - Methode · geändert · `SessionVoteComponent.selectChannel`, `SessionVoteComponent.runSessionEndRedirect`, `SessionVoteComponent.refreshFeedbackSubmittedForGate`, `SessionVoteComponent.loadSessionInfo`, `SessionVoteComponent.ensureStatusSubscription`, `SessionVoteComponent.refreshSessionInfoFallback`, `SessionVoteComponent.refreshQuestion`, `SessionVoteComponent.confirmReadingReady`, `SessionVoteComponent.submitVote`, `SessionVoteComponent.loadScorecard`, `SessionVoteComponent.fetchPersonalResult`, `SessionVoteComponent.loadPersonalLeaderboard`, `SessionVoteComponent.loadTeamLeaderboard`, `SessionVoteComponent.submitFeedback`, `SessionVoteComponent.loadFeedbackSummary`, `SessionVoteComponent.loadFeedbackState`
  - Methode · neu · `SessionVoteComponent.resultIdentity`, `SessionVoteComponent.isFeedbackCurrent`, `SessionVoteComponent.adoptRun`
  - Objektmethode · geändert · `SessionVoteComponent.ensureStatusSubscription.onData`

</details>

<details>
<summary>Vorlagen und Übersetzungen · 10 Dateien</summary>

- [`apps/frontend/src/app/features/admin/admin.component.html`](https://github.com/kqc-real/arsnova.eu/blob/23dae13c/apps/frontend/src/app/features/admin/admin.component.html) · geändert
- [`apps/frontend/src/app/features/quiz/quiz-edit/quiz-edit.component.html`](https://github.com/kqc-real/arsnova.eu/blob/23dae13c/apps/frontend/src/app/features/quiz/quiz-edit/quiz-edit.component.html) · geändert
- [`apps/frontend/src/app/features/quiz/quiz-learning-objectives/quiz-learning-objectives.component.html`](https://github.com/kqc-real/arsnova.eu/blob/23dae13c/apps/frontend/src/app/features/quiz/quiz-learning-objectives/quiz-learning-objectives.component.html) · geändert
- [`apps/frontend/src/app/features/quiz/quiz-preview/quiz-preview.component.html`](https://github.com/kqc-real/arsnova.eu/blob/23dae13c/apps/frontend/src/app/features/quiz/quiz-preview/quiz-preview.component.html) · geändert
- [`apps/frontend/src/app/features/session/session-host/session-host.component.html`](https://github.com/kqc-real/arsnova.eu/blob/23dae13c/apps/frontend/src/app/features/session/session-host/session-host.component.html) · geändert
- [`apps/frontend/src/locale/messages.en.xlf`](https://github.com/kqc-real/arsnova.eu/blob/23dae13c/apps/frontend/src/locale/messages.en.xlf) · geändert
- [`apps/frontend/src/locale/messages.es.xlf`](https://github.com/kqc-real/arsnova.eu/blob/23dae13c/apps/frontend/src/locale/messages.es.xlf) · geändert
- [`apps/frontend/src/locale/messages.fr.xlf`](https://github.com/kqc-real/arsnova.eu/blob/23dae13c/apps/frontend/src/locale/messages.fr.xlf) · geändert
- [`apps/frontend/src/locale/messages.it.xlf`](https://github.com/kqc-real/arsnova.eu/blob/23dae13c/apps/frontend/src/locale/messages.it.xlf) · geändert
- [`apps/frontend/src/locale/messages.xlf`](https://github.com/kqc-real/arsnova.eu/blob/23dae13c/apps/frontend/src/locale/messages.xlf) · geändert

</details>

<details>
<summary>Backend · 17 Dateien</summary>

- [`apps/backend/src/db.ts`](https://github.com/kqc-real/arsnova.eu/blob/23dae13c/apps/backend/src/db.ts) · geändert
  - Funktion · geändert · `createPgPool`
- [`apps/backend/src/lib/choiceVoteBatch.ts`](https://github.com/kqc-real/arsnova.eu/blob/23dae13c/apps/backend/src/lib/choiceVoteBatch.ts) · geändert
  - Typ · geändert · `VoteScope`, `VoteSession`
  - Funktion · geändert · `requireOpenVoteSession`, `assertOpenVoteSession`, `voteIdentity`, `storeBatch`
  - Konstante · geändert · `voteParticipantSelect`
- [`apps/backend/src/lib/freeQuiz.ts`](https://github.com/kqc-real/arsnova.eu/blob/23dae13c/apps/backend/src/lib/freeQuiz.ts) · neu
  - Funktion · neu · `buildQuizUploadPayloadFromStoredQuiz`, `authorizeFreeQuizUpload`, `chargeFreeQuizStorage`, `writeQuizSnapshot`, `writeFreeQuiz`
  - Typ · neu · `Upload`
- [`apps/backend/src/lib/freeQuizStart.ts`](https://github.com/kqc-real/arsnova.eu/blob/23dae13c/apps/backend/src/lib/freeQuizStart.ts) · neu
  - Typ · neu · `StartReceipt`
  - Konstante · neu · `validityMs`
  - Funktion · neu · `assertFreeQuizScopeAvailable`, `requestHash`, `envelopeContext`, `resumeFreeQuizStart`, `resumeFreeQuizStart.deny`, `rememberFreeQuizStart`
- [`apps/backend/src/lib/quizRunHistory.ts`](https://github.com/kqc-real/arsnova.eu/blob/23dae13c/apps/backend/src/lib/quizRunHistory.ts) · neu
  - Typ · neu · `HistoryEntry`
  - Funktion · neu · `accessible`, `historySelection`, `historyPage`, `historyToken`
- [`apps/backend/src/lib/quizRunResults.ts`](https://github.com/kqc-real/arsnova.eu/blob/23dae13c/apps/backend/src/lib/quizRunResults.ts) · neu
  - Funktion · neu · `deniedRun`, `checkRunWindow`, `checkParticipantWindow`, `requiresRun`, `authorizeMember`, `readScoringInputs`, `personalRun`, `resultForRun`, `runFeedback`, `confirmedCount`
  - Typ · neu · `ParticipantWindow`, `Reader`, `PersonalWindow`
  - Konstante · neu · `scoringReads`
- [`apps/backend/src/lib/quizRunRetention.ts`](https://github.com/kqc-real/arsnova.eu/blob/23dae13c/apps/backend/src/lib/quizRunRetention.ts) · neu
  - Typ · neu · `Tx`, `Address`
  - Funktion · neu · `reference`, `audit`, `maintenance`, `locked`, `invalidate`, `revoke`, `holdBoundRoom`, `protectQuizRun`, `minimize`, `retainOnlyHeld`, `eraseScope`, `deleteBoundRoom`, `cleanupQuizRuns`
- [`apps/backend/src/lib/quizRuns.ts`](https://github.com/kqc-real/arsnova.eu/blob/23dae13c/apps/backend/src/lib/quizRuns.ts) · neu
  - Funktion · neu · `runProjection`, `runConflict`, `assertRunBinding`, `assertRunMember`, `enterQuizRun`, `entryReceipt`, `activeRunId`, `boundCacheKey`, `assertLockedRun`
  - Konstante · neu · `runReplica`
- [`apps/backend/src/lib/sessionCleanup.ts`](https://github.com/kqc-real/arsnova.eu/blob/23dae13c/apps/backend/src/lib/sessionCleanup.ts) · geändert
  - Funktion · geändert · `cleanupOrphanQuizUploads`, `cleanupExpiredFinishedSessions`, `runAllCleanups`
- [`apps/backend/src/lib/sessionDeletion.ts`](https://github.com/kqc-real/arsnova.eu/blob/23dae13c/apps/backend/src/lib/sessionDeletion.ts) · geändert
  - Typ · geändert · `LockedSessionDeletionTarget`
  - Funktion · geändert · `lockSessionDeletionTargets`
- [`apps/backend/src/lib/sessionLifecycle.ts`](https://github.com/kqc-real/arsnova.eu/blob/23dae13c/apps/backend/src/lib/sessionLifecycle.ts) · geändert
  - Funktion · neu · `isQuizRunQaExportAllowed`
- [`apps/backend/src/routers/admin.ts`](https://github.com/kqc-real/arsnova.eu/blob/23dae13c/apps/backend/src/routers/admin.ts) · geändert
  - Funktion · neu · `rejectHeldDeletion`
  - tRPC-Router · geändert · `adminRouter`
  - tRPC · neu · `admin.applyQuizRunProtection`
  - tRPC · geändert · `admin.setLegalHold`, `admin.deleteSession`, `admin.deleteAllSessions`
- [`apps/backend/src/routers/qa.ts`](https://github.com/kqc-real/arsnova.eu/blob/23dae13c/apps/backend/src/routers/qa.ts) · geändert
  - tRPC-Router · geändert · `qaRouter`
  - tRPC · geändert · `qa.list`
- [`apps/backend/src/routers/quiz.ts`](https://github.com/kqc-real/arsnova.eu/blob/23dae13c/apps/backend/src/routers/quiz.ts) · geändert
  - tRPC-Router · geändert · `quizRouter`
  - tRPC · geändert · `quiz.upload`
  - Funktion · entfallen · [`buildQuizUploadPayloadFromStoredQuiz`](https://github.com/kqc-real/arsnova.eu/blob/14c9d67a/apps/backend/src/routers/quiz.ts#L70)
- [`apps/backend/src/routers/session.ts`](https://github.com/kqc-real/arsnova.eu/blob/23dae13c/apps/backend/src/routers/session.ts) · geändert
  - Funktion · geändert · `clearSessionInfoCache`, `clearStatusSnapshotCache`, `clearCurrentQuestionCache`, `clearHostVoteProgressSessionCache`, `fetchStatusSnapshot`, `loadSessionConfidenceSummaryByCode`, `loadFinishedQuizSessionExportData`, `resolveLastFinishedSessionCodeForQuiz`, `ensureUniqueSessionCode`, `buildSessionTeamLeaderboard`, `buildHostCurrentQuestionDto`, `loadHostQuestionSession`, `getTimerAccommodationProgress`, `fetchHostVoteProgress`, `fetchHostVoteProgress.loadHostVoteProgressSession`, `resolvePublicSessionInfo`, `session.getCurrentQuestionForStudent.loadStudentQuestionSession`
  - Funktion · neu · `session.create.chargeCreation`
  - Konstante · geändert · `quizHistoryAccessQuizSelect`
  - Typ · geändert · `HostCurrentQuestionSession`, `TimerAccommodationProgressInput`
  - tRPC-Router · geändert · `sessionCoreRouter`
  - tRPC · neu · `session.enterQuizRun`
  - tRPC · geändert · `session.create`, `session.attachQuizToSession`, `session.confirmReadingReady`, `session.setFreetextWordCloudProjection`, `session.getFreetextWordCloudProjection`, `session.pauseQuiz`, `session.resumeQuiz`, `session.onStatusChanged`, `session.nextQuestion`, `session.prevQuestion`, `session.showQuestionResult`, `session.revealAnswers`, `session.skipQuestion`, `session.revealResults`, `session.startDiscussion`, `session.startSecondRound`, `session.getCurrentQuestionForHost`, `session.getHostVoteProgress`, `session.onCurrentQuestionForHostChanged`, `session.onHostVoteProgressChanged`, `session.getCurrentQuestionForStudent`, `session.getLiveFreetext`, `session.getFreetextSessionExport`, `session.getLeaderboard`, `session.getLearningOverview`, `session.getTeamLeaderboard`, `session.getHostTeamLeaderboard`, `session.end`, `session.getBonusTokens`, `session.getBonusTokensForQuiz`, `session.getQuizCollectionHistoryAvailability`, `session.bindQuizHistoryScope`, `session.verifyBonusTokenForQuiz`, `session.deleteBonusTokenForQuiz`, `session.getLastSessionAnalysisForQuiz`, `session.getLastSessionExportDataForQuiz`, `session.getLastSessionExportPdfForQuiz`, `session.getPersonalScorecard`, `session.getPersonalResult`, `session.getExportData`, `session.getSessionExportPdf`, `session.submitSessionFeedback`, `session.getHasSubmittedFeedback`, `session.getSessionConfidenceSummary`, `session.getSessionFeedbackSummary`
- [`apps/backend/src/routers/vote.ts`](https://github.com/kqc-real/arsnova.eu/blob/23dae13c/apps/backend/src/routers/vote.ts) · geändert
  - tRPC-Router · geändert · `voteRouter`
  - tRPC · geändert · `vote.submit`
- [`apps/backend/src/trpc.ts`](https://github.com/kqc-real/arsnova.eu/blob/23dae13c/apps/backend/src/trpc.ts) · geändert
  - Funktion · neu · `checkUploadAttempt`
  - Konstante · geändert · `quizUploadAttemptProcedure`
  - Konstante · neu · `budgetPreparedUpload`

</details>

<details>
<summary>Shared Types · 4 Dateien</summary>

- [`libs/shared-types/src/index.ts`](https://github.com/kqc-real/arsnova.eu/blob/23dae13c/libs/shared-types/src/index.ts) · geändert
- [`libs/shared-types/src/index.workspace.ts`](https://github.com/kqc-real/arsnova.eu/blob/23dae13c/libs/shared-types/src/index.workspace.ts) · geändert
- [`libs/shared-types/src/quiz-run-report.ts`](https://github.com/kqc-real/arsnova.eu/blob/23dae13c/libs/shared-types/src/quiz-run-report.ts) · neu
  - Konstante · neu · `labels`
  - Funktion · neu · `quizRunReportLabels`, `quizRunReportMetadata`, `quizRunCsvRows`, `quizRunCsvRows.quote`, `quizRunCsvRows.scores`
- [`libs/shared-types/src/schemas.ts`](https://github.com/kqc-real/arsnova.eu/blob/23dae13c/libs/shared-types/src/schemas.ts) · geändert
  - Konstante · neu · `QA_CHANNEL_EXPORT_STATUSES`, `QuizRunProjection`, `protectionBase`
  - Schema · geändert · `QuizUploadInputSchema`, `CreateSessionInputSchema`, `CreateSessionOutputSchema`, `GetSessionInfoInputSchema`, `AttachQuizToSessionInputSchema`, `SessionStatusUpdateSchema`, `ConfirmReadingReadyInputSchema`, `HostCurrentQuestionDTOSchema`, `HostVoteProgressDTOSchema`, `SubmitVoteInputSchema`, `QuestionRevealedDTOSchema`, `QuestionStudentDTOSchema`, `QuestionPreviewDTOSchema`, `AttachQuizToSessionOutputSchema`, `SessionInfoDTOSchema`, `GetLiveFreetextInputSchema`, `LiveFreetextDTOSchema`, `BonusTokenListDTOSchema`, `GetBonusTokensForQuizInputSchema`, `BonusTokensForQuizOutputSchema`, `GetExportDataInputSchema`, `FreetextSessionExportDTOSchema`, `QuestionExportEntrySchema`, `SessionExportDTOSchema`, `AdminDeleteSessionOutputSchema`, `GetQaQuestionsInputSchema`, `SubmitSessionFeedbackInputSchema`, `LastSessionAnalysisForQuizDTOSchema`, `GetLastSessionExportDataForQuizInputSchema`
  - Schema · neu · `RoomCreateInputSchema`, `PreparedFreeQuizSchema`, `FreeQuizStartSchema`, `QuizRunEntryInputSchema`, `QuizRunEntryOutputSchema`, `ParticipantRunInputSchema`, `PersonalScorecardInputSchema`, `ExistingQuizAttachSchema`, `AdminQuizRunProtectionInputSchema`, `AdminQuizRunProtectionOutputSchema`
  - Typ · neu · `FreeQuizStart`, `AdminQuizRunProtectionInput`

</details>

<details>
<summary>Berichte · 1 Datei</summary>

- [`libs/session-export-report/src/session-results-report.util.ts`](https://github.com/kqc-real/arsnova.eu/blob/23dae13c/libs/session-export-report/src/session-results-report.util.ts) · geändert
  - Funktion · geändert · `renderQuestion`, `buildSessionResultsReportHtml`

</details>

<details>
<summary>Datenbank · 7 Dateien</summary>

- [`prisma/migrations/20261226190000_free_quiz_start_replay/migration.sql`](https://github.com/kqc-real/arsnova.eu/blob/23dae13c/prisma/migrations/20261226190000_free_quiz_start_replay/migration.sql) · neu
- [`prisma/migrations/20261226200000_quiz_runs/migration.sql`](https://github.com/kqc-real/arsnova.eu/blob/23dae13c/prisma/migrations/20261226200000_quiz_runs/migration.sql) · neu
  - SQL-Funktion · neu · `arsnova_run_contract`, `arsnova_bind_run`, `arsnova_project_run`, `arsnova_guard_run_vote`
  - SQL-Trigger · neu · `Session_run_binding`, `Session_run_projection`, `Vote_verify_run`
- [`prisma/migrations/20261226210000_quiz_results/migration.sql`](https://github.com/kqc-real/arsnova.eu/blob/23dae13c/prisma/migrations/20261226210000_quiz_results/migration.sql) · neu
  - SQL-Funktion · neu · `arsnova_finalize_run`, `arsnova_run_window`
  - SQL-Trigger · neu · `QuizRun_final`, `Session_run_window`
- [`prisma/migrations/20261226220000_quiz_run_retention/migration.sql`](https://github.com/kqc-real/arsnova.eu/blob/23dae13c/prisma/migrations/20261226220000_quiz_run_retention/migration.sql) · neu
  - SQL-Funktion · neu · `arsnova_bound_room_delete`, `arsnova_retained_record`
  - SQL-Trigger · neu · `Session_bound_delete`, `BonusToken_retention`, `SessionFeedback_retention`
- [`prisma/migrations/20261227090000_private_history_scope/migration.sql`](https://github.com/kqc-real/arsnova.eu/blob/23dae13c/prisma/migrations/20261227090000_private_history_scope/migration.sql) · neu
- [`prisma/migrations/20261227110000_quiz_window_accommodations/migration.sql`](https://github.com/kqc-real/arsnova.eu/blob/23dae13c/prisma/migrations/20261227110000_quiz_window_accommodations/migration.sql) · neu
  - SQL-Funktion · neu · `arsnova_window_accommodations`, `arsnova_run_window`
- [`prisma/schema.prisma`](https://github.com/kqc-real/arsnova.eu/blob/23dae13c/prisma/schema.prisma) · geändert
  - Prisma-Modell · geändert · `Quiz`, `Session`, `Participant`, `Vote`, `BonusToken`, `SessionFeedback`, `SessionQuizAttachReplay`
  - Prisma-Modell · neu · `QuizRun`, `QuizRunParticipant`, `QuizRunAudit`, `QuizRunControl`, `FreeQuizStartReplay`
  - Prisma-Feld · neu · `Quiz.runs`, `Quiz.legacyHistoryScopeId`, `Session.runBlockedAt`, `Session.accessRevokedAt`, `Session.deletionRequestedAt`, `Session.quizRunContract`, `Session.quizRunSequence`, `Session.quizRunId`, `Session.currentRun`, `Session.quizRuns`, `Session.freeQuizStartReplay`, `QuizRun.holdUntil`, `QuizRun.answerWindows`, `QuizRun.finalScores`, `QuizRun.bonusTokens`, `QuizRun.feedback`, `QuizRun.id`, `QuizRun.sessionId`, `QuizRun.session`, `QuizRun.currentIn`, `QuizRun.sequence`, `QuizRun.quizId`, `QuizRun.quiz`, `QuizRun.questionIds`, `QuizRun.origin`, `QuizRun.pacingMode`, `QuizRun.feedbackMode`, `QuizRun.startedAt`, `QuizRun.endedAt`, `QuizRun.questionProgress`, `QuizRun.awardState`, `QuizRun.participants`, `QuizRunParticipant.sessionId`, `QuizRunParticipant.quizRunId`, `QuizRunParticipant.participantId`, `QuizRunParticipant.run`, `QuizRunParticipant.participant`, `QuizRunParticipant.joinedAt`, `QuizRunParticipant.startedAt`, `QuizRunParticipant.completedAt`, `QuizRunParticipant.teamId`, `QuizRunParticipant.teamName`, `QuizRunParticipant.teamColor`, `QuizRunParticipant.votes`, `QuizRunAudit.id`, `QuizRunAudit.sessionHash`, `QuizRunAudit.runHash`, `QuizRunAudit.action`, `QuizRunAudit.actor`, `QuizRunAudit.reason`, `QuizRunAudit.createdAt`, `QuizRunControl.clusterIdentity`, `QuizRunControl.id`, `QuizRunControl.enabled`, `QuizRunControl.replicas`, `Participant.quizRuns`, `Vote.quizRunId`, `Vote.runMembership`, `BonusToken.quizRunId`, `BonusToken.quizRun`, `BonusToken.revokedAt`, `SessionFeedback.quizRunId`, `SessionFeedback.quizRun`, `FreeQuizStartReplay.operationId`, `FreeQuizStartReplay.sessionId`, `FreeQuizStartReplay.session`, `FreeQuizStartReplay.requestHash`, `FreeQuizStartReplay.encryptedEnvelope`, `FreeQuizStartReplay.expiresAt`, `SessionQuizAttachReplay.uploadHash`

</details>

<details>
<summary>Tests · 26 Dateien</summary>

- [`apps/backend/src/__tests__/admin.quiz-run.test.ts`](https://github.com/kqc-real/arsnova.eu/blob/23dae13c/apps/backend/src/__tests__/admin.quiz-run.test.ts) · neu
  - Objektmethode · neu · `prisma.$transaction`, `extractAdminToken`
  - Konstante · neu · `caller`, `request`, `room`
- [`apps/backend/src/__tests__/qa.test.ts`](https://github.com/kqc-real/arsnova.eu/blob/23dae13c/apps/backend/src/__tests__/qa.test.ts) · geändert
- [`apps/backend/src/__tests__/quiz.upload.test.ts`](https://github.com/kqc-real/arsnova.eu/blob/23dae13c/apps/backend/src/__tests__/quiz.upload.test.ts) · geändert
- [`apps/backend/src/__tests__/session.attach-quiz.test.ts`](https://github.com/kqc-real/arsnova.eu/blob/23dae13c/apps/backend/src/__tests__/session.attach-quiz.test.ts) · geändert
- [`apps/backend/src/__tests__/session.create.test.ts`](https://github.com/kqc-real/arsnova.eu/blob/23dae13c/apps/backend/src/__tests__/session.create.test.ts) · geändert
- [`apps/backend/src/__tests__/session.enable-channels.test.ts`](https://github.com/kqc-real/arsnova.eu/blob/23dae13c/apps/backend/src/__tests__/session.enable-channels.test.ts) · geändert
  - Funktion · geändert · `freetextSession`
  - Funktion · neu · `publish`
- [`apps/backend/src/__tests__/session.hold.pg.test.ts`](https://github.com/kqc-real/arsnova.eu/blob/23dae13c/apps/backend/src/__tests__/session.hold.pg.test.ts) · neu
  - Objektmethode · neu · `extractAdminToken`, `isAdminSessionTokenValid`
  - Funktion · neu · `hold`
- [`apps/backend/src/__tests__/session.live-freetext.test.ts`](https://github.com/kqc-real/arsnova.eu/blob/23dae13c/apps/backend/src/__tests__/session.live-freetext.test.ts) · geändert
- [`apps/backend/src/__tests__/session.misc-dod.test.ts`](https://github.com/kqc-real/arsnova.eu/blob/23dae13c/apps/backend/src/__tests__/session.misc-dod.test.ts) · geändert
- [`apps/backend/src/__tests__/session.quiz-run.test.ts`](https://github.com/kqc-real/arsnova.eu/blob/23dae13c/apps/backend/src/__tests__/session.quiz-run.test.ts) · neu
  - Konstante · neu · `tx`, `refresh`, `loadRoom`, `token`, `req`, `caller`, `input`, `id`, `room`
  - Objektmethode · neu · `boundCacheKey`, `prisma.$transaction`
- [`apps/backend/src/__tests__/session.submit-feedback.test.ts`](https://github.com/kqc-real/arsnova.eu/blob/23dae13c/apps/backend/src/__tests__/session.submit-feedback.test.ts) · geändert
- [`apps/frontend/src/app/features/admin/admin.component.spec.ts`](https://github.com/kqc-real/arsnova.eu/blob/23dae13c/apps/frontend/src/app/features/admin/admin.component.spec.ts) · geändert
- [`apps/frontend/src/app/features/quiz/data/quiz-copy.spec.ts`](https://github.com/kqc-real/arsnova.eu/blob/23dae13c/apps/frontend/src/app/features/quiz/data/quiz-copy.spec.ts) · neu
  - Konstante · neu · `bind`, `media`
  - Funktion · neu · `openStore`, `fixtures`, `ids`, `attach`, `own`, `verify`
  - Objektmethode · neu · `attach.sync`
- [`apps/frontend/src/app/features/quiz/data/quiz-store.service.spec.ts`](https://github.com/kqc-real/arsnova.eu/blob/23dae13c/apps/frontend/src/app/features/quiz/data/quiz-store.service.spec.ts) · geändert
- [`apps/frontend/src/app/features/quiz/data/quiz-workspace.spec.ts`](https://github.com/kqc-real/arsnova.eu/blob/23dae13c/apps/frontend/src/app/features/quiz/data/quiz-workspace.spec.ts) · neu
  - Funktion · neu · `deferred`, `configure`, `seed`, `rename`
  - Klasse · neu · `MemoryWorkspace`
  - Konstruktor · neu · `MemoryWorkspace.constructor`
  - Methode · neu · `MemoryWorkspace.load`, `MemoryWorkspace.save`
  - Objektmethode · neu · `MemoryWorkspace.load.editor.getQuizById`, `MemoryWorkspace.load.editor.getLearningObjectiveBundle`, `MemoryWorkspace.load.editor.updateQuizMetadata`, `MemoryWorkspace.load.editor.updateQuestion`, `MemoryWorkspace.load.editor.reorderQuestions`, `configure.useFactory`
  - Konstante · neu · `routes`
- [`apps/frontend/src/app/features/quiz/quiz-list/bonus-codes-dialog.component.spec.ts`](https://github.com/kqc-real/arsnova.eu/blob/23dae13c/apps/frontend/src/app/features/quiz/quiz-list/bonus-codes-dialog.component.spec.ts) · geändert
- [`apps/frontend/src/app/features/quiz/quiz-list/quiz-list.component.spec.ts`](https://github.com/kqc-real/arsnova.eu/blob/23dae13c/apps/frontend/src/app/features/quiz/quiz-list/quiz-list.component.spec.ts) · geändert
- [`apps/frontend/src/app/features/quiz/quiz-preview/quiz-preview.component.spec.ts`](https://github.com/kqc-real/arsnova.eu/blob/23dae13c/apps/frontend/src/app/features/quiz/quiz-preview/quiz-preview.component.spec.ts) · geändert
- [`apps/frontend/src/app/features/session/quiz-run.spec.ts`](https://github.com/kqc-real/arsnova.eu/blob/23dae13c/apps/frontend/src/app/features/session/quiz-run.spec.ts) · neu
- [`apps/frontend/src/app/features/session/session-host/session-host.component.spec.ts`](https://github.com/kqc-real/arsnova.eu/blob/23dae13c/apps/frontend/src/app/features/session/session-host/session-host.component.spec.ts) · geändert
  - Konstante · geändert · `quizStoreMock`
  - Funktion · geändert · `refresh` (Z. 4617)
  - Funktion · neu · `refresh` (Z. 9936), `text`
- [`apps/frontend/src/app/features/session/session-present/session-present.component.spec.ts`](https://github.com/kqc-real/arsnova.eu/blob/23dae13c/apps/frontend/src/app/features/session/session-present/session-present.component.spec.ts) · geändert
  - Funktion · neu · `refresh`
- [`apps/frontend/src/app/features/session/session-vote/session-vote.component.spec.ts`](https://github.com/kqc-real/arsnova.eu/blob/23dae13c/apps/frontend/src/app/features/session/session-vote/session-vote.component.spec.ts) · geändert
  - Funktion · neu · `action`
- [`libs/shared-types/src/quiz-run-report.test.ts`](https://github.com/kqc-real/arsnova.eu/blob/23dae13c/libs/shared-types/src/quiz-run-report.test.ts) · neu
  - Konstante · neu · `id`, `data`
- [`libs/shared-types/src/schemas.test.ts`](https://github.com/kqc-real/arsnova.eu/blob/23dae13c/libs/shared-types/src/schemas.test.ts) · geändert
- [`scripts/load/participant-capability-harness.test.mjs`](https://github.com/kqc-real/arsnova.eu/blob/23dae13c/scripts/load/participant-capability-harness.test.mjs) · geändert
- [`scripts/phase-0a/handover.test.mjs`](https://github.com/kqc-real/arsnova.eu/blob/23dae13c/scripts/phase-0a/handover.test.mjs) · neu
  - Konstante · neu · `plan`, `matrix`, `amounts`, `ids`, `later`, `states`, `required`
  - Funktion · neu · `ancestor`, `supplied`, `priced`, `assess`, `specimen`, `check`

</details>

<details>
<summary>Skripte · 14 Dateien</summary>

- [`scripts/load/artillery/500-live-session.yml`](https://github.com/kqc-real/arsnova.eu/blob/23dae13c/scripts/load/artillery/500-live-session.yml) · geändert
- [`scripts/phase-0a/apps.mjs`](https://github.com/kqc-real/arsnova.eu/blob/23dae13c/scripts/phase-0a/apps.mjs) · neu
  - Funktion · neu · `port`, `withApps`, `withApps.client`
- [`scripts/phase-0a/artillery.mjs`](https://github.com/kqc-real/arsnova.eu/blob/23dae13c/scripts/phase-0a/artillery.mjs) · neu
  - Konstante · neu · `previous`
- [`scripts/phase-0a/backfill.sql`](https://github.com/kqc-real/arsnova.eu/blob/23dae13c/scripts/phase-0a/backfill.sql) · neu
- [`scripts/phase-0a/isolated.sql`](https://github.com/kqc-real/arsnova.eu/blob/23dae13c/scripts/phase-0a/isolated.sql) · neu
  - SQL-Funktion · neu · `phase0a_ready`, `phase0a_maintenance`, `phase0a_visible`, `phase0a_quiz_visible`, `phase0a_detach`, `phase0a_redacting`
  - SQL-Trigger · neu · `Session_zzdetach`, `Session_enforce_lifecycle`, `Participant_guard_active_session`
- [`scripts/phase-0a/load.mjs`](https://github.com/kqc-real/arsnova.eu/blob/23dae13c/scripts/phase-0a/load.mjs) · neu
  - Konstante · neu · `size`
  - Funktion · neu · `waitForStatus`, `disconnect`, `subscribe`, `wave`
  - Objektmethode · neu · `subscribe.onData`, `subscribe.onError`
- [`scripts/phase-0a/restore.mjs`](https://github.com/kqc-real/arsnova.eu/blob/23dae13c/scripts/phase-0a/restore.mjs) · neu
  - Konstante · neu · `source`, `original`, `fixtures`, `authority`
  - Funktion · neu · `docker`, `localUrl`, `dump`, `list`, `manifest`, `policy`, `restore`, `reconcile`
- [`scripts/phase-0a/results.mjs`](https://github.com/kqc-real/arsnova.eu/blob/23dae13c/scripts/phase-0a/results.mjs) · neu
  - Konstante · neu · `settings`
  - Funktion · neu · `info`, `review`, `plain`, `pdf`, `change`, `answer`, `history`, `team`, `team.p`, `pagination`, `words`, `words.textCopy`, `words.send`, `words.checkLatePublication`, `words.ask`, `timeout`, `timeout.updateGuest`, `rounds`
- [`scripts/phase-0a/retention-helpers.mjs`](https://github.com/kqc-real/arsnova.eu/blob/23dae13c/scripts/phase-0a/retention-helpers.mjs) · neu
  - Funktion · neu · `copy`, `lab`, `lab.admin`, `sweep`, `measure`, `prepare`, `pair`, `denied`, `denied.deny`, `expire`, `state`
- [`scripts/phase-0a/retention.mjs`](https://github.com/kqc-real/arsnova.eu/blob/23dae13c/scripts/phase-0a/retention.mjs) · neu
  - Funktion · neu · `protect`, `count`, `remove`, `sink`
  - Objektmethode · neu · `sink.onData`, `sink.onComplete`, `sink.onError`
- [`scripts/phase-0a/run-helpers.mjs`](https://github.com/kqc-real/arsnova.eu/blob/23dae13c/scripts/phase-0a/run-helpers.mjs) · neu
  - Funktion · neu · `upload`, `start`, `activate`, `reject`, `join`, `member`, `enter`, `row`, `ref`, `next`, `attach`, `finish`, `openQa`
- [`scripts/phase-0a/runs.mjs`](https://github.com/kqc-real/arsnova.eu/blob/23dae13c/scripts/phase-0a/runs.mjs) · neu
  - Funktion · neu · `waitFor`, `checkParticipantVisibility`, `expiredRun`, `legacyProof`, `legacyProof.evidence`, `ask`, `sink`
  - Objektmethode · neu · `sink.onData`, `sink.onError`, `onComplete`
- [`scripts/phase-0a/start.mjs`](https://github.com/kqc-real/arsnova.eu/blob/23dae13c/scripts/phase-0a/start.mjs) · neu
  - Funktion · neu · `attempt`, `denied`, `count`
- [`scripts/phase-0a/upgrade.mjs`](https://github.com/kqc-real/arsnova.eu/blob/23dae13c/scripts/phase-0a/upgrade.mjs) · neu
  - Konstante · neu · `empty`, `scratch`, `copy`, `sql`
  - Objektmethode · neu · `filter`
  - Funktion · neu · `answer`, `check`

</details>

<details>
<summary>Projekt und CI · 4 Dateien</summary>

- [`.github/trpc-dod-baseline.json`](https://github.com/kqc-real/arsnova.eu/blob/23dae13c/.github/trpc-dod-baseline.json) · geändert
- [`.github/workflows/ci.yml`](https://github.com/kqc-real/arsnova.eu/blob/23dae13c/.github/workflows/ci.yml) · geändert
- [`README.md`](https://github.com/kqc-real/arsnova.eu/blob/23dae13c/README.md) · geändert
- [`ROADMAP.md`](https://github.com/kqc-real/arsnova.eu/blob/23dae13c/ROADMAP.md) · geändert

</details>

<details>
<summary>Dokumentation · 35 Dateien</summary>

- [`docs/APP-FUNKTIONSUEBERSICHT.md`](https://github.com/kqc-real/arsnova.eu/blob/23dae13c/docs/APP-FUNKTIONSUEBERSICHT.md) · geändert
- [`docs/CI-WORKFLOW.md`](https://github.com/kqc-real/arsnova.eu/blob/23dae13c/docs/CI-WORKFLOW.md) · geändert
- [`docs/GLOSSAR.md`](https://github.com/kqc-real/arsnova.eu/blob/23dae13c/docs/GLOSSAR.md) · geändert
- [`docs/README.md`](https://github.com/kqc-real/arsnova.eu/blob/23dae13c/docs/README.md) · geändert
- [`docs/TESTING.md`](https://github.com/kqc-real/arsnova.eu/blob/23dae13c/docs/TESTING.md) · geändert
- [`docs/architecture/decisions/0037-optional-instance-create-gate.md`](https://github.com/kqc-real/arsnova.eu/blob/23dae13c/docs/architecture/decisions/0037-optional-instance-create-gate.md) · geändert
- [`docs/architecture/handbook.md`](https://github.com/kqc-real/arsnova.eu/blob/23dae13c/docs/architecture/handbook.md) · geändert
- [`docs/architecture/quiz-library-sync.md`](https://github.com/kqc-real/arsnova.eu/blob/23dae13c/docs/architecture/quiz-library-sync.md) · geändert
- [`docs/diagrams/README.md`](https://github.com/kqc-real/arsnova.eu/blob/23dae13c/docs/diagrams/README.md) · geändert
- [`docs/diagrams/architecture-overview.md`](https://github.com/kqc-real/arsnova.eu/blob/23dae13c/docs/diagrams/architecture-overview.md) · geändert
- [`docs/diagrams/diagram-consistency-check.md`](https://github.com/kqc-real/arsnova.eu/blob/23dae13c/docs/diagrams/diagram-consistency-check.md) · geändert
- [`docs/diagrams/diagrams.md`](https://github.com/kqc-real/arsnova.eu/blob/23dae13c/docs/diagrams/diagrams.md) · geändert
- [`docs/diagrams/netzwerkplan.md`](https://github.com/kqc-real/arsnova.eu/blob/23dae13c/docs/diagrams/netzwerkplan.md) · geändert
- [`docs/didaktik/dritter-kurs-data-analytics-nlp.md`](https://github.com/kqc-real/arsnova.eu/blob/23dae13c/docs/didaktik/dritter-kurs-data-analytics-nlp.md) · geändert
- [`docs/examples/quiz-import/quiz-lernziel-v2.json`](https://github.com/kqc-real/arsnova.eu/blob/23dae13c/docs/examples/quiz-import/quiz-lernziel-v2.json) · neu
- [`docs/features/blitzlicht-quickfeedback-api.md`](https://github.com/kqc-real/arsnova.eu/blob/23dae13c/docs/features/blitzlicht-quickfeedback-api.md) · geändert
- [`docs/features/bonus-codes.md`](https://github.com/kqc-real/arsnova.eu/blob/23dae13c/docs/features/bonus-codes.md) · geändert
- [`docs/features/intelligent-text-processing-overview.md`](https://github.com/kqc-real/arsnova.eu/blob/23dae13c/docs/features/intelligent-text-processing-overview.md) · geändert
- [`docs/features/moderation-compass-onboarding-1.3.md`](https://github.com/kqc-real/arsnova.eu/blob/23dae13c/docs/features/moderation-compass-onboarding-1.3.md) · geändert
- [`docs/features/motd.md`](https://github.com/kqc-real/arsnova.eu/blob/23dae13c/docs/features/motd.md) · geändert
- [`docs/features/numeric-estimate.md`](https://github.com/kqc-real/arsnova.eu/blob/23dae13c/docs/features/numeric-estimate.md) · geändert
- [`docs/features/preset-modes.md`](https://github.com/kqc-real/arsnova.eu/blob/23dae13c/docs/features/preset-modes.md) · geändert
- [`docs/features/server-status-widget.md`](https://github.com/kqc-real/arsnova.eu/blob/23dae13c/docs/features/server-status-widget.md) · geändert
- [`docs/features/session-lifecycle.md`](https://github.com/kqc-real/arsnova.eu/blob/23dae13c/docs/features/session-lifecycle.md) · geändert
- [`docs/features/team-mode.md`](https://github.com/kqc-real/arsnova.eu/blob/23dae13c/docs/features/team-mode.md) · geändert
- [`docs/features/tempo-tendenzberechnung.md`](https://github.com/kqc-real/arsnova.eu/blob/23dae13c/docs/features/tempo-tendenzberechnung.md) · geändert
- [`docs/implementation/EPIC-11-IMPLEMENTATION-PLAN.md`](https://github.com/kqc-real/arsnova.eu/blob/23dae13c/docs/implementation/EPIC-11-IMPLEMENTATION-PLAN.md) · geändert
- [`docs/implementation/PHASE-0A-IMPLEMENTATION-PLAN.md`](https://github.com/kqc-real/arsnova.eu/blob/23dae13c/docs/implementation/PHASE-0A-IMPLEMENTATION-PLAN.md) · neu
- [`docs/implementation/PHASE-0A-UEBERGABE.md`](https://github.com/kqc-real/arsnova.eu/blob/23dae13c/docs/implementation/PHASE-0A-UEBERGABE.md) · neu
- [`docs/implementation/phase-0a/DURCHLAEUFE.md`](https://github.com/kqc-real/arsnova.eu/blob/23dae13c/docs/implementation/phase-0a/DURCHLAEUFE.md) · neu
- [`docs/implementation/phase-0a/REVIEW-PR-896.md`](https://github.com/kqc-real/arsnova.eu/blob/23dae13c/docs/implementation/phase-0a/REVIEW-PR-896.md) · neu
- [`docs/onboarding.md`](https://github.com/kqc-real/arsnova.eu/blob/23dae13c/docs/onboarding.md) · geändert
- [`docs/operations/KUBERNETES-SIZING-5000.md`](https://github.com/kqc-real/arsnova.eu/blob/23dae13c/docs/operations/KUBERNETES-SIZING-5000.md) · geändert
- [`docs/operations/MULTI-INSTANCE-PLAN.md`](https://github.com/kqc-real/arsnova.eu/blob/23dae13c/docs/operations/MULTI-INSTANCE-PLAN.md) · geändert
- [`docs/praktikum/HANDOUT-TAGESREKORD-KI-AGENT.md`](https://github.com/kqc-real/arsnova.eu/blob/23dae13c/docs/praktikum/HANDOUT-TAGESREKORD-KI-AGENT.md) · geändert

</details>
