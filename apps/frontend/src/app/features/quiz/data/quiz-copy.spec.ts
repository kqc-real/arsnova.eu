import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as Y from 'yjs';
import v2Example from '../../../../../../../docs/examples/quiz-import/quiz-lernziel-v2.json';
import { QuizExportV2Schema, QuizExportV1Schema } from '@arsnova/shared-types';
import {
  MemoryQuizDraft,
  prepareLiveQuizUpload,
  QuizStoreService,
  DEMO_QUIZ_ID,
  LOCAL_EXPORT_ONLY,
  QUIZ_STORAGE_KEY,
  type QuizDocument,
} from './quiz-store.service';
import { LocalQuizWorkspaceFacade } from './quiz-workspace';
import { FreeQuizStartAttempt } from './free-quiz-start';
import { COPY_KEY, DELETED_COPY, QuizCopyJournal } from './quiz-copy-journal';

const bind = vi.hoisted(() => vi.fn());
vi.mock('../../../core/trpc.client', () => ({
  trpc: { session: { bindQuizHistoryScope: { mutate: bind } } },
}));

const media = 'https://example.org/bilder/regen.png';
function openStore(exportOnly = false) {
  TestBed.resetTestingModule();
  TestBed.configureTestingModule({
    providers: [provideRouter([]), { provide: LOCAL_EXPORT_ONLY, useValue: exportOnly }],
  });
  const store = TestBed.inject(QuizStoreService);
  if (!exportOnly) store.ensureHostLibraryReady();
  return store;
}

function fixtures(store: QuizStoreService) {
  const { id } = store.createQuiz({ name: 'Wolken', motifImageUrl: media });
  const questions = [0, 1].map(() =>
    store.addQuestion(id, {
      text: 'Gleicher Wortlaut',
      type: 'SINGLE_CHOICE',
      difficulty: 'EASY',
      answers: [
        { text: 'Ja', isCorrect: true },
        { text: 'Nein', isCorrect: false },
      ],
    }),
  );
  store.saveQuizLearningObjective(id, {
    text: 'Den zweiten Fall erklären',
    confirmationState: 'confirmed',
    scope: { kind: 'question-set', sourceQuestionIds: [questions[1]!.id] },
  });
  const v2 = QuizExportV2Schema.parse(JSON.parse(JSON.stringify(store.exportQuiz(id))));
  const { sourceQuizId, learningObjectives, questions: exported, ...quiz } = v2.quiz;
  const v1 = QuizExportV1Schema.parse({
    exportVersion: 1,
    exportedAt: v2.exportedAt,
    quiz: {
      ...quiz,
      questions: exported.map(({ sourceQuestionId, ...question }) => {
        expect(sourceQuestionId).toBeTruthy();
        return question;
      }),
    },
  });
  expect(learningObjectives.quizId).toBe(sourceQuizId);
  return { id, v1, v2 };
}

function ids(store: QuizStoreService, doc: QuizDocument) {
  return [
    doc.id,
    ...doc.questions.flatMap((q) => [q.id, ...q.answers.map((a) => a.id)]),
    ...store.getLearningObjectiveBundle(doc.id).objectives.map((o) => o.id),
  ].sort();
}

function attach(store: QuizStoreService, doc = new Y.Doc()) {
  const root = doc.getMap<string>('quiz-library');
  const objectives = doc.getMap<string>('quiz-learning-objectives-v1');
  const internal = store as unknown as {
    yRoot: Y.Map<string>;
    yLearningObjectivesRoot: Y.Map<string>;
    yDoc: Y.Doc;
    finishLearningObjectiveYjsRestore(): void;
    syncFromYjsOrSeed(): void;
    onYjsRootChanged: (event: Y.YMapEvent<string>, tx: Y.Transaction) => void;
    onYjsLearningObjectivesChanged: () => void;
  };
  internal.finishLearningObjectiveYjsRestore();
  internal.yRoot = root;
  internal.yLearningObjectivesRoot = objectives;
  internal.yDoc = doc;
  root.observe(internal.onYjsRootChanged);
  objectives.observe(internal.onYjsLearningObjectivesChanged);
  return { root, objectives, doc, sync: () => internal.syncFromYjsOrSeed() };
}

function own(store: QuizStoreService) {
  return store
    .quizzes()
    .filter((d) => d.id !== DEMO_QUIZ_ID)
    .map((d) => d.id)
    .sort();
}
function verify(store: QuizStoreService, id: string, questionId: string) {
  expect(store.getQuizById(id)?.motifImageUrl).toBe(media);
  const file = QuizExportV2Schema.parse(store.exportQuiz(id));
  expect(file.quiz.learningObjectives.quizId).toBe(id);
  expect(file.quiz.learningObjectives.objectives).toMatchObject([
    { scope: { kind: 'question-set', sourceQuestionIds: [questionId] } },
  ]);
  expect(file.quiz.questions.map((q) => q.sourceQuestionId)).toContain(questionId);
}

describe('Kopien und Sammlungssicherung – T20, T115, T116', () => {
  let store: QuizStoreService;
  let source: ReturnType<typeof fixtures>;
  beforeEach(() => {
    localStorage.clear();
    store = openStore();
    source = fixtures(store);
  });
  afterEach(() => {
    vi.restoreAllMocks();
    TestBed.resetTestingModule();
    localStorage.clear();
  });

  it('T13 trennt zwei gleichnamige Arbeitskopien selbst bei derselben ID vom aktiven Yjs-Dokument', () => {
    const sync = attach(store);
    sync.sync();
    const local = store.importQuiz(source.v2).quiz;
    const before = store.exportQuiz(local.id);
    const yjs = Y.encodeStateAsUpdate(sync.doc);
    const storage = JSON.stringify(localStorage);
    const left = new MemoryQuizDraft(local.id, QuizExportV2Schema.parse(before));
    const right = new MemoryQuizDraft(local.id, QuizExportV2Schema.parse(before));
    left.reorderQuestions(local.id, 0, 1);
    right.updateQuizMetadata(local.id, { name: 'Rechts' });
    expect(left.getQuizById(local.id)?.name).toBe(local.name);
    expect(right.getQuizById(local.id)?.questions[0].id).toBe(local.questions[0].id);
    expect(store.exportQuiz(local.id).quiz).toEqual(before.quiz);
    expect(Y.encodeStateAsUpdate(sync.doc)).toEqual(yjs);
    expect(JSON.stringify(localStorage)).toEqual(storage);
    store.updateQuizMetadata(local.id, { name: 'Lokal' });
    expect(Y.encodeStateAsUpdate(sync.doc)).not.toEqual(yjs);
    expect(left.getQuizById(local.id)?.name).toBe(local.name);
  });

  it('wiederholt nur denselben offenen Startversuch innerhalb von fünf Minuten', () => {
    const draft = store.importQuiz(source.v2).quiz;
    const upload = prepareLiveQuizUpload(draft, store.getLearningObjectiveBundle(draft.id)).payload;
    const attempt = new FreeQuizStartAttempt();
    const clock = vi.spyOn(Date, 'now').mockReturnValue(1000);
    const start = () => attempt.prepare(draft.id, upload, 'SERIOUS');
    const first = start();
    expect(first).not.toHaveProperty('startQuestionIndex');
    expect(attempt.retrying('andere-id')).toBe(false);
    clock.mockReturnValue(300999);
    expect(start()).toEqual(first);
    clock.mockReturnValue(301000);
    const renewed = start();
    expect(renewed.operationId).not.toBe(first.operationId);
    expect(renewed.retryProof).not.toBe(first.retryProof);
    const later = attempt.prepare(draft.id, upload, 'SERIOUS', 1);
    expect(later.startQuestionIndex).toBe(1);
    expect(later.operationId).not.toBe(renewed.operationId);
    attempt.complete();
    expect(attempt.retrying(draft.id)).toBe(false);
    expect(attempt.prepare(draft.id, upload, 'SERIOUS', 1).operationId).not.toBe(later.operationId);
  });

  it('behält nach Teilbestätigung nur offene Kopien und ignoriert einen Beobachterfehler nach Veröffentlichung', () => {
    const journal = new QuizCopyJournal('isoliert');
    const copies = [0, 1].map(() => {
      const document = store.importQuiz(source.v2).quiz;
      return { document, objectives: store.getLearningObjectiveBundle(document.id) };
    });
    const first = copies[0]!.document.id,
      second = copies[1]!.document.id;
    journal.commit(copies, new Map(), (commit) => {
      expect(journal.read().pending).toEqual(new Set([first, second]));
      commit();
      throw new Error('Beobachter nach Commit');
    });
    expect([...journal.read().committed.keys()]).toEqual([first, second]);
    journal.forget(new Set([first]));
    expect([...journal.read().committed.keys()]).toEqual([second]);
    journal.markDeleted(new Set([second]));
    expect(journal.read().committed.size).toBe(0);
    expect(journal.read().deleted).toEqual(new Set([second]));
    journal.forget(new Set([second]));
    expect(localStorage.getItem(journal.prefix + first)).toBeNull();
  });

  it('stellt bei Abbruch den ursprünglichen Speicher wieder her und respektiert einen späteren Tab-Schreibzugriff', () => {
    const journal = new QuizCopyJournal('isoliert');
    const document = store.importQuiz(source.v2).quiz;
    const copy = { document, objectives: store.getLearningObjectiveBundle(document.id) };
    localStorage.setItem('vorhanden', 'alt');
    const updates = new Map([
      ['vorhanden', 'neu'],
      ['erstellt', 'neu'],
      ['geteilt', 'neu'],
    ]);
    expect(() =>
      journal.commit([copy], updates, () => {
        localStorage.setItem('geteilt', 'anderer Tab');
        throw new Error('Abbruch');
      }),
    ).toThrow();
    expect(localStorage.getItem('vorhanden')).toBe('alt');
    expect(localStorage.getItem('erstellt')).toBeNull();
    expect(localStorage.getItem('geteilt')).toBe('anderer Tab');
    expect(journal.read().pending.size).toBe(0);
  });

  it.each([
    [COPY_KEY, '1{}'],
    [DELETED_COPY, '{}'],
    [DELETED_COPY, '["a",42]'],
  ] as const)('lehnt unlesbare Einträge im eigenen Journal ab (%s, %s)', (prefix, value) => {
    localStorage.setItem(prefix + 'beschädigt:eintrag', value);
    expect(() => new QuizCopyJournal('beschädigt').read()).toThrow();
    expect(() => new QuizCopyJournal('anderer-raum').read()).not.toThrow();
  });

  it('T118 trennt zwei Aufbereitungen von Auswahl, Ursprung und nachträglicher Änderung', () => {
    const document = structuredClone(store.importQuiz(v2Example).quiz);
    const goals = store.getLearningObjectiveBundle(document.id);
    const [a, b] = document.questions.map((q) => q.id) as [string, string];
    const first = prepareLiveQuizUpload(document, goals, {
      selection: [b, a],
      settings: { defaultTimer: 55 },
    }).payload;
    const second = prepareLiveQuizUpload(document, goals, {
      selection: [a],
      settings: { defaultTimer: 60 },
    });
    expect(first.questions.map((q) => [q.sourceQuestionId, q.order])).toEqual([
      [b, 0],
      [a, 1],
    ]);
    expect(first.learningObjectives?.objectives[0]?.scope).toEqual({
      kind: 'question-set',
      sourceQuestionIds: [b],
    });
    expect(second.omittedObjectiveCount).toBe(1);
    expect(second.payload.learningObjectives?.objectives).toEqual([]);
    document.questions[0]!.text = 'Anders';
    document.questions[0]!.answers[0]!.text = 'Neue Antwort';
    document.questions[1]!.enabled = false;
    expect(prepareLiveQuizUpload(document, goals).omittedObjectiveCount).toBe(1);
    expect(first.questions[1]).toEqual({ ...second.payload.questions[0], order: 1 });
    expect(first.questions[1]?.text).not.toBe('Anders');
    expect(first.questions[1]?.answers[0]?.text).not.toBe('Neue Antwort');
    expect(first.defaultTimer).toBe(55);
    expect(second.payload.defaultTimer).toBe(60);
    expect(goals.objectives).toHaveLength(1);
    for (const selection of [[], [a, a], [b], [crypto.randomUUID()]]) {
      expect(() => prepareLiveQuizUpload(document, goals, { selection })).toThrow();
    }
    expect(() =>
      prepareLiveQuizUpload(document, { ...goals, quizId: crypto.randomUUID() }),
    ).toThrow();
    const invalid = structuredClone(goals);
    invalid.objectives[0]!.scope = {
      kind: 'question-set',
      sourceQuestionIds: [crypto.randomUUID()],
    };
    expect(() => prepareLiveQuizUpload(document, invalid)).toThrow();
  });

  it('verwendet im V2-Übergabebeispiel die zweite Quell-ID trotz gleichem Wortlaut', () => {
    const copy = store.importQuiz(v2Example).quiz;
    verify(store, copy.id, copy.questions[1]!.id);
    expect(store.getUploadPayload(copy.id).questions.map((q) => q.sourceQuestionId)).toEqual(
      copy.questions.map((q) => q.id),
    );
  });

  it('liest V1 ohne Zuordnungen und bildet dieselbe V2 zweimal sowie ein Duplikat unabhängig ab', () => {
    const library = TestBed.inject(LocalQuizWorkspaceFacade).library;
    const legacy = library.importQuiz(source.v1).quiz;
    expect(store.getLearningObjectiveBundle(legacy.id).objectives).toEqual([]);
    const copies = [
      library.importQuiz(source.v2).quiz,
      library.importQuiz(source.v2).quiz,
      library.duplicateQuiz(source.id),
    ];
    const identities = [store.getQuizById(source.id)!, legacy, ...copies].flatMap((d) =>
      ids(store, d),
    );
    expect(new Set(identities).size).toBe(identities.length);
    for (const copy of copies) {
      store.reorderQuestions(copy.id, 1, 0);
      verify(store, copy.id, copy.questions[1]!.id);
    }
    const reopened = openStore();
    for (const copy of copies) {
      verify(reopened, copy.id, copy.questions[1]!.id);
      expect(reopened.getQuizById(copy.id)?.questions[0]?.id).toBe(copy.questions[1]!.id);
    }
    expect(
      [source.id, legacy.id, ...copies.map((c) => c.id)].flatMap((id) =>
        ids(reopened, reopened.getQuizById(id)!),
      ),
    ).toEqual(identities);
  });

  it.each(['doppelte Frage', 'fremdes Quiz', 'verwaistes Ziel', 'doppeltes Ziel', 'Zukunft'])(
    'weist %s vor jeder Änderung ab',
    (kind) => {
      const file = structuredClone(source.v2);
      const goals = file.quiz.learningObjectives;
      const scope = goals.objectives[0]!.scope;
      if (kind === 'doppelte Frage')
        file.quiz.questions[0]!.sourceQuestionId = file.quiz.questions[1]!.sourceQuestionId;
      if (kind === 'fremdes Quiz') goals.quizId = crypto.randomUUID();
      if (kind === 'verwaistes Ziel' && scope.kind === 'question-set')
        scope.sourceQuestionIds = [crypto.randomUUID()];
      if (kind === 'doppeltes Ziel') goals.objectives.push(goals.objectives[0]!);
      const before = JSON.stringify(localStorage);
      expect(() =>
        store.importQuiz(
          kind === 'Zukunft'
            ? { ...file, exportVersion: 3, questionList: [], name: 'Fremd' }
            : file,
        ),
      ).toThrow();
      expect(JSON.stringify(localStorage)).toBe(before);
      expect(own(store)).toEqual([source.id]);
    },
  );

  it('übernimmt die private Kennung nur für das unveränderte ursprüngliche Serverpaar', async () => {
    const id = source.id;
    const quizId = crypto.randomUUID();
    const accessProof = crypto.randomUUID();
    store.setLastServerUploadAccess(id, quizId, id);
    bind.mockRejectedValueOnce(new Error('offline'));
    await expect(store.upgradeHistoryScope(id)).rejects.toThrow('offline');
    expect(store.getQuizById(id)?.lastServerQuizAccessProof).toBe(id);
    bind.mockResolvedValueOnce({ accessProof });
    expect(await store.upgradeHistoryScope(id)).toBe(accessProof);
    expect(bind).toHaveBeenLastCalledWith(expect.objectContaining({ quizId, accessProof: id }));
    expect(store.getUploadPayload(id).historyScopeId).toBe(accessProof);
    expect(await openStore().upgradeHistoryScope(id)).toBe(accessProof);
    expect(bind).toHaveBeenCalledTimes(2);
  });

  it('stellt dieselbe Sicherung nach Abbruch vor dem Commit genau einmal wieder her', () => {
    const backup = store.backupCollection();
    localStorage.clear();
    const target = openStore();
    target.restoreCollection(backup);
    const key = COPY_KEY + target.syncRoomId() + ':' + source.id;
    localStorage.setItem(key, '0' + localStorage.getItem(key)!.slice(1));
    const reboot = openStore();
    expect(own(reboot)).toEqual([]);
    expect(reboot.restoreCollection(backup)).toBe(1);
    expect(own(openStore())).toEqual([source.id]);
    expect(() => reboot.restoreCollection(backup)).toThrow();
  });

  it('sichert eine eigene Sammlung ohne Editor und stellt sie ohne alte Rechte in leerem Speicher wieder her', async () => {
    const copy = store.duplicateQuiz(source.id);
    const privateScope = store.getUploadPayload(source.id).historyScopeId!;
    expect(privateScope).not.toBe(source.id);
    expect(store.getUploadPayload(source.id).historyScopeId).toBe(privateScope);
    store.setLastServerUploadAccess(source.id, crypto.randomUUID(), privateScope);
    store.setLastServerUploadAccess(copy.id, crypto.randomUUID(), copy.id);
    const expected = [...ids(store, copy), ...ids(store, store.getQuizById(source.id)!)].sort();
    const reader = openStore(true);
    await vi.waitFor(() => expect(reader.localExportState()).not.toBe('loading'));
    const backup = JSON.parse(JSON.stringify(reader.backupCollection()));
    expect(backup.copies).toHaveLength(2);
    expect(JSON.stringify(backup)).not.toContain(privateScope);
    for (const entry of backup.copies) {
      expect(entry.document.lastServerQuizAccessProof).toBeNull();
      expect(entry.document.lastServerQuizId).toBeNull();
    }
    localStorage.clear();
    const target = openStore();
    const broken = structuredClone(backup);
    broken.copies[1].document.questions[0].answers[0].id =
      broken.copies[1].document.questions[0].answers[1].id;
    expect(() => target.restoreCollection(broken)).toThrow();
    expect(own(target)).toEqual([]);
    expect(target.restoreCollection(backup)).toBe(2);
    expect(() => target.restoreCollection(backup)).toThrow();
    const reopened = openStore();
    expect(
      own(reopened)
        .flatMap((id) => ids(reopened, reopened.getQuizById(id)!))
        .sort(),
    ).toEqual(expected);
    for (const id of own(reopened)) {
      const doc = reopened.getQuizById(id)!;
      verify(reopened, id, doc.questions[1]!.id);
      expect(doc.lastServerQuizAccessProof).toBeNull();
      const upload = reopened.getUploadPayload(id);
      expect(upload.historyScopeId).toBeTruthy();
      expect(upload.historyScopeId).not.toBe(privateScope);
      expect(upload.historyScopeId).not.toBe(id);
      expect(upload.sourceQuizId).toBe(id);
      expect(upload.skipLegacyHistory).toBe(true);
      expect(reopened.getUploadPayload(id).historyScopeId).toBe(upload.historyScopeId);
    }
  });

  it.each(['Zielspiegel', 'Quizspiegel', 'Legacy', 'Commit', 'Yjs'])(
    'bricht bei Fehler im Schritt %s ohne Teilkopie oder verwaiste Operation ab',
    (step) => {
      const y = attach(store);
      y.sync();
      const room = store.syncRoomId();
      const before = JSON.stringify(localStorage);
      const previous = y.root.get('quizzes');
      const write = Storage.prototype.setItem;
      const spy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (
        this: Storage,
        key: string,
        value: string,
      ) {
        if (
          (step === 'Zielspiegel' && key === 'quiz-learning-objectives-v1:' + room) ||
          (step === 'Quizspiegel' && key === QUIZ_STORAGE_KEY + ':' + room) ||
          (step === 'Legacy' && key === QUIZ_STORAGE_KEY) ||
          (step === 'Commit' && key.startsWith(COPY_KEY) && value.startsWith('1'))
        )
          throw new DOMException('voll', 'QuotaExceededError');
        write.call(this, key, value);
      });
      if (step === 'Yjs')
        vi.spyOn(y.objectives, 'set').mockImplementationOnce(() => {
          throw new Error('abgebrochen');
        });
      expect(() => store.importQuiz(source.v2)).toThrow();
      spy.mockRestore();
      expect(JSON.stringify(localStorage)).toBe(before);
      expect(y.root.get('quizzes')).toBe(previous);
      expect(
        Array.from(y.objectives.keys()).filter((id) => id !== source.id && id !== DEMO_QUIZ_ID),
      ).toEqual([]);
      for (const [key] of y.doc.share)
        if (
          key.startsWith('quiz-learning-objectives-v1-oplog:') &&
          !key.endsWith(source.id) &&
          !key.endsWith(DEMO_QUIZ_ID)
        )
          expect(y.doc.getMap(key).size).toBe(0);
      const reloaded = openStore();
      expect(own(reloaded)).toEqual([source.id]);
      const retry = reloaded.importQuiz(source.v2).quiz;
      const after = openStore();
      const resumed = attach(after);
      resumed.sync();
      resumed.sync();
      expect(own(after)).toEqual([source.id, retry.id].sort());
      verify(after, retry.id, retry.questions[1]!.id);
      verify(after, source.id, after.getQuizById(source.id)!.questions[1]!.id);
      expect(resumed.doc.getMap('quiz-learning-objectives-v1-oplog:' + retry.id).size).toBe(1);
    },
  );

  it('T115 bewahrt eine Löschung vor dem Eintreffen der IndexedDB auch nach einem weiteren Neustart', () => {
    const first = attach(store);
    first.sync();
    const x = store.importQuiz(source.v2).quiz;
    const before = Y.encodeStateAsUpdate(first.doc);
    const tab = openStore();
    tab.deleteQuiz(x.id);
    expect(tab.getQuizById(x.id)).toBeNull();
    const reopened = openStore();
    const doc = new Y.Doc();
    Y.applyUpdate(doc, before);
    const peer = attach(reopened, doc);
    peer.sync();
    expect(reopened.getQuizById(x.id)).toBeNull();
    expect(peer.root.get(DELETED_COPY + x.id)).toBe('1');
    expect(peer.objectives.has(x.id)).toBe(false);
    expect(reopened.getLearningObjectiveBundle(x.id).objectives).toEqual([]);
  });

  it.each([true, false])(
    'T116 erhält Änderungen an zwei unterschiedlichen Kopien, Altclient %s',
    (legacy) => {
      const first = attach(store);
      first.doc.clientID = 21;
      first.sync();
      const x = store.importQuiz(source.v2).quiz;
      const y = store.importQuiz(source.v2).quiz;
      const tab = TestBed.runInInjectionContext(() => new QuizStoreService());
      const other = attach(tab);
      other.doc.clientID = 42;
      Y.applyUpdate(other.doc, Y.encodeStateAsUpdate(first.doc));
      store.updateQuizMetadata(x.id, { name: 'In A geändert', motifImageUrl: media });
      if (legacy) {
        const current: QuizDocument[] = JSON.parse(other.root.get('quizzes')!);
        other.root.set(
          'quizzes',
          JSON.stringify(
            current.map((doc) =>
              doc.id === y.id
                ? {
                    ...doc,
                    name: 'In B geändert',
                    updatedAt: new Date(Date.parse(doc.updatedAt) + 1000).toISOString(),
                  }
                : doc,
            ),
          ),
        );
      } else tab.updateQuizMetadata(y.id, { name: 'In B geändert', motifImageUrl: media });
      Y.applyUpdate(first.doc, Y.encodeStateAsUpdate(other.doc));
      Y.applyUpdate(other.doc, Y.encodeStateAsUpdate(first.doc));
      for (const owner of [store, tab]) {
        expect(owner.getQuizById(x.id)?.name).toBe('In A geändert');
        expect(owner.getQuizById(y.id)?.name).toBe('In B geändert');
        verify(owner, x.id, x.questions[1]!.id);
        verify(owner, y.id, y.questions[1]!.id);
      }
      store.updateQuizMetadata(source.id, { name: 'Dritte Änderung' });
      expect(JSON.parse(first.root.get(COPY_KEY + x.id)!).name).toBe('In A geändert');
      tab.ngOnDestroy();
    },
  );

  it('verwirft vorbereitete Spiegel nach harter Unterbrechung und erlaubt genau eine Wiederaufnahme', () => {
    const draft = store.importQuiz(source.v2).quiz;
    const key = COPY_KEY + store.syncRoomId() + ':' + draft.id;
    const record = localStorage.getItem(key)!;
    localStorage.setItem(key, '0' + record.slice(1));
    const reboot = openStore();
    expect(own(reboot)).toEqual([source.id]);
    expect(reboot.getLearningObjectiveBundle(draft.id).objectives).toEqual([]);
    const recovered = reboot.importQuiz(source.v2).quiz;
    const next = openStore();
    const replica = attach(next);
    replica.sync();
    expect(own(next)).toEqual([source.id, recovered.id].sort());
    expect(replica.objectives.has(draft.id)).toBe(false);
    verify(next, recovered.id, recovered.questions[1]!.id);
  });

  it.each([true, false])(
    'führt konkurrierende Kopien mit Altclient zusammen, A zuerst %s',
    (firstWins) => {
      const tab = TestBed.runInInjectionContext(() => new QuizStoreService());
      const a = attach(store),
        b = attach(tab);
      a.doc.clientID = firstWins ? 42 : 21;
      b.doc.clientID = firstWins ? 21 : 42;
      a.sync();
      Y.applyUpdate(b.doc, Y.encodeStateAsUpdate(a.doc));
      const first = store.importQuiz(source.v2).quiz;
      const second = tab.importQuiz(source.v2).quiz;
      Y.applyUpdate(a.doc, Y.encodeStateAsUpdate(b.doc));
      Y.applyUpdate(b.doc, Y.encodeStateAsUpdate(a.doc));
      const legacy = new Y.Doc();
      Y.applyUpdate(legacy, Y.encodeStateAsUpdate(a.doc));
      legacy
        .getMap<string>('quiz-library')
        .set('quizzes', JSON.stringify([store.getQuizById(source.id)]));
      for (const [current, peer] of [
        [store, a],
        [tab, b],
      ] as const) {
        Y.applyUpdate(peer.doc, Y.encodeStateAsUpdate(legacy));
        expect(own(current)).toEqual([first.id, second.id, source.id].sort());
        for (const doc of [first, second]) verify(current, doc.id, doc.questions[1]!.id);
      }
      store.deleteQuiz(first.id);
      expect(a.root.get(DELETED_COPY + first.id)).toBe('1');
      b.root.set(COPY_KEY + first.id, JSON.stringify(first));
      Y.applyUpdate(b.doc, Y.encodeStateAsUpdate(a.doc));
      expect(b.root.get(DELETED_COPY + first.id)).toBe('1');
      expect(tab.getQuizById(first.id)).toBeNull();
      verify(tab, second.id, second.questions[1]!.id);
      tab.ngOnDestroy();
      legacy.destroy();
    },
  );
});
