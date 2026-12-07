import type { IncomingMessage } from 'node:http';
import { qaQuestionTextVersion } from '@arsnova/shared-types';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { trpcDodIt } from './test-utils/trpc-dod-evidence';

const {
  findFirst,
  findQuestion,
  findSession,
  updateMany,
  updateSession,
  updateSessions,
  findLabelSettings,
  executeRaw,
  transaction,
  capability,
  infer,
  validToken,
} = vi.hoisted(() => ({
  findFirst: vi.fn(),
  findQuestion: vi.fn(),
  findSession: vi.fn(),
  updateMany: vi.fn(),
  updateSession: vi.fn(),
  updateSessions: vi.fn(),
  findLabelSettings: vi.fn(),
  executeRaw: vi.fn(),
  transaction: vi.fn(),
  capability: vi.fn(),
  infer: vi.fn(),
  validToken: vi.fn(),
}));
vi.mock('../db', () => ({
  prisma: {
    qaQuestion: { findFirst, findUnique: findQuestion },
    session: {
      findUnique: findSession,
      findUniqueOrThrow: findLabelSettings,
      update: updateSession,
      updateMany: updateSessions,
    },
    $transaction: transaction,
  },
}));
vi.mock('../lib/participantAuth', () => ({ assertParticipantCapability: capability }));
vi.mock('../lib/openWeightLlmClient', () => ({ runOpenWeightLlm: infer }));
vi.mock('../lib/hostAuth', async () => {
  const { buildHostAuthTestMock } = await import('./lib/hostAuth-vitest-mock');
  return buildHostAuthTestMock({
    extractHostToken: vi.fn((request: IncomingMessage) => request.headers['x-host-token'] ?? null),
    extractHostTokenFromConnectionParams: vi.fn(() => null),
    isHostSessionTokenValid: validToken,
  });
});

import { qaRouter } from '../routers/qa';

const code = 'ABC123';
const text =
  'Welchen Datensatz brauchen wir? Ohne Zugriff auf den Ordner können wir nicht beginnen.';
const questionId = '44444444-4444-4444-8444-444444444444';
const input = { code, questionId, expectedTextVersion: qaQuestionTextVersion(text) };
const hints = { aufgabenklaerung: true, bearbeitungszeit: false, teilnahme_blockiert: true };
const panelInput = { ...input, profile: 'panel' as const };
const panelAnalysis = {
  profile: 'panel',
  hints: { nachfrage: false, belegfrage: true, gegenposition: true, praxisfrage: false },
};
const host = qaRouter.createCaller({
  req: { headers: { 'x-host-token': 'host-token' } } as unknown as IncomingMessage,
});
const guest = qaRouter.createCaller({ req: { headers: {} } as unknown as IncomingMessage });

describe('Q&A Moderationshinweise', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubEnv('QA_WORKSHOP_HINTS_ENABLED', 'true');
    vi.stubEnv('OPEN_WEIGHT_LLM_ENABLED', 'true');
    transaction.mockImplementation((fn) =>
      fn({
        $executeRaw: executeRaw,
        qaQuestion: { findUnique: findQuestion, updateMany },
        session: {
          findUniqueOrThrow: findLabelSettings,
          update: updateSession,
          updateMany: updateSessions,
        },
      }),
    );
    validToken.mockImplementation(
      async (sessionCode, token) => sessionCode === code && token === 'host-token',
    );
    findFirst.mockResolvedValue({
      text,
      session: { status: 'ACTIVE', endedAt: null, expiresAt: new Date(Date.now() + 60_000) },
    });
    infer.mockResolvedValue({
      status: 'completed',
      output: { taskType: 'moderation_hints', analysis: { profile: 'workshop', hints } },
    });
  });

  afterEach(() => vi.unstubAllEnvs());

  trpcDodIt(
    {
      procedure: 'qa.workshopHintsAvailability',
      case: 'happy',
      mode: 'direct',
      title: 'meldet dem Host die Verfügbarkeit des Piloten',
    },
    async () => {
      await expect(host.workshopHintsAvailability({ code })).resolves.toEqual({ enabled: true });
      vi.stubEnv('QA_WORKSHOP_HINTS_ENABLED', 'false');
      await expect(host.workshopHintsAvailability({ code })).resolves.toEqual({ enabled: false });
    },
  );

  trpcDodIt(
    {
      procedure: 'qa.workshopHintsAvailability',
      case: 'error',
      mode: 'direct',
      contract: 'UNAUTHORIZED',
      title: 'lehnt die Verfügbarkeitsabfrage ohne Host-Token ab',
    },
    async () => {
      await expect(guest.workshopHintsAvailability({ code })).rejects.toMatchObject({
        code: 'UNAUTHORIZED',
      });
    },
  );

  trpcDodIt(
    {
      procedure: 'qa.analyzeWorkshopHints',
      case: 'happy',
      mode: 'direct',
      title: 'liefert mehrere Hinweise für genau die angeforderte Textversion',
    },
    async () => {
      await expect(host.analyzeWorkshopHints(input)).resolves.toEqual({ status: 'ready', hints });
      expect(findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: questionId, status: { not: 'DELETED' }, session: { code } },
        }),
      );
      expect(infer).toHaveBeenCalledWith(
        { schemaVersion: 1, taskType: 'moderation_hints', profile: 'workshop', text },
        expect.anything(),
      );
    },
  );

  trpcDodIt(
    {
      procedure: 'qa.analyzeWorkshopHints',
      case: 'error',
      mode: 'direct',
      contract: 'UNAUTHORIZED',
      title: 'autorisiert die Analyse nur für den Host der zugehörigen Session',
    },
    async () => {
      await expect(guest.analyzeWorkshopHints(input)).rejects.toMatchObject({
        code: 'UNAUTHORIZED',
      });
      await expect(host.analyzeWorkshopHints({ ...input, code: 'XYZ123' })).rejects.toMatchObject({
        code: 'UNAUTHORIZED',
      });
      expect(infer).not.toHaveBeenCalled();
    },
  );

  it('verwirft Ergebnisse, wenn der Beitrag während der Analyse geschwärzt wurde', async () => {
    findFirst.mockResolvedValueOnce({
      text,
      session: { status: 'ACTIVE', endedAt: null, expiresAt: new Date(Date.now() + 60_000) },
    });
    findFirst.mockResolvedValueOnce({
      text: '[geschwärzt]',
      session: { status: 'ACTIVE', endedAt: null, expiresAt: new Date(Date.now() + 60_000) },
    });
    await expect(host.analyzeWorkshopHints(input)).resolves.toEqual({ status: 'stale' });
  });

  it('startet bei einer bereits veralteten Textversion keine Inferenz', async () => {
    await expect(
      host.analyzeWorkshopHints({ ...input, expectedTextVersion: 'old' }),
    ).resolves.toEqual({ status: 'stale' });
    expect(infer).not.toHaveBeenCalled();
  });

  trpcDodIt(
    {
      procedure: 'qa.moderationHintsAvailability',
      case: 'happy',
      mode: 'direct',
      title: 'meldet die Verfügbarkeit mit Vorrang für die neue Konfiguration',
    },
    async () => {
      await expect(host.moderationHintsAvailability({ code })).resolves.toEqual({ enabled: true });
      vi.stubEnv('QA_MODERATION_HINTS_ENABLED', 'false');
      await expect(host.moderationHintsAvailability({ code })).resolves.toEqual({ enabled: false });
    },
  );

  trpcDodIt(
    {
      procedure: 'qa.moderationHintsAvailability',
      case: 'error',
      mode: 'direct',
      contract: 'UNAUTHORIZED',
      title: 'lehnt Teilnehmerzugriff auf die Profilverfügbarkeit ab',
    },
    async () => {
      await expect(guest.moderationHintsAvailability({ code })).rejects.toMatchObject({
        code: 'UNAUTHORIZED',
      });
    },
  );

  trpcDodIt(
    {
      procedure: 'qa.analyzeModerationHints',
      case: 'happy',
      mode: 'direct',
      title: 'liefert die Mehrfachhinweise für das ausgewählte Panel-Profil',
    },
    async () => {
      infer.mockResolvedValue({
        status: 'completed',
        output: { taskType: 'moderation_hints', analysis: panelAnalysis },
      });
      await expect(host.analyzeModerationHints(panelInput)).resolves.toEqual({
        status: 'ready',
        analysis: panelAnalysis,
      });
      expect(infer).toHaveBeenCalledWith(
        { schemaVersion: 1, taskType: 'moderation_hints', profile: 'panel', text },
        expect.anything(),
      );
    },
  );

  trpcDodIt(
    {
      procedure: 'qa.analyzeModerationHints',
      case: 'error',
      mode: 'direct',
      contract: 'UNAUTHORIZED',
      title: 'schützt beide Profile mit dem Host-Token',
    },
    async () => {
      await expect(guest.analyzeModerationHints(panelInput)).rejects.toMatchObject({
        code: 'UNAUTHORIZED',
      });
      expect(infer).not.toHaveBeenCalled();
    },
  );

  it('erlaubt nach einem fehlgeschlagenen Auto-Label den manuellen Wiederholungsversuch', async () => {
    findFirst.mockResolvedValue({
      text,
      moderationLabelProfile: 'panel',
      moderationLabelState: 'FAILED',
      session: { status: 'ACTIVE', endedAt: null, expiresAt: new Date(Date.now() + 60_000) },
    });
    infer.mockResolvedValueOnce({ status: 'preempted' }).mockResolvedValueOnce({
      status: 'completed',
      output: { taskType: 'moderation_hints', analysis: panelAnalysis },
    });
    await expect(host.analyzeModerationHints(panelInput)).resolves.toEqual({ status: 'busy' });
    await expect(host.analyzeModerationHints(panelInput)).resolves.toEqual({
      status: 'ready',
      analysis: panelAnalysis,
    });
  });

  it.each([
    ['ARSNOVA_QA_CLOSED', 'FORBIDDEN'],
    ['ARSNOVA_SESSION_ENDED', 'BAD_REQUEST'],
  ])(
    'weist beide Einstellungen an der transaktionalen Lifecycle-Grenze %s ab',
    async (reason, errorCode) => {
      findSession.mockResolvedValue({ id: 'session', type: 'Q_AND_A', status: 'ACTIVE' });
      executeRaw.mockRejectedValue(new Error(reason));
      await expect(host.setAutoLabelProfile({ code, profile: 'panel' })).rejects.toMatchObject({
        code: errorCode,
      });
      await expect(host.setLabelCatalogProfile({ code, profile: 'none' })).rejects.toMatchObject({
        code: errorCode,
      });
      expect(updateSession).not.toHaveBeenCalled();
      expect(updateSessions).not.toHaveBeenCalled();
    },
  );

  it('nimmt ein Ergebnis aus dem falschen Profil nicht an', async () => {
    await expect(host.analyzeModerationHints(panelInput)).resolves.toEqual({
      status: 'unavailable',
    });
  });

  trpcDodIt(
    {
      procedure: 'qa.setAutoLabelProfile',
      case: 'happy',
      mode: 'direct',
      title: 'speichert das automatische Labelprofil für die Host-Session',
    },
    async () => {
      findSession.mockResolvedValue({ id: 'session', type: 'Q_AND_A', status: 'ACTIVE' });
      updateSession.mockResolvedValue({ qaLabelCatalogProfile: 'panel' });
      await expect(host.setAutoLabelProfile({ code, profile: 'panel' })).resolves.toEqual({
        enabled: true,
        autoLabelProfile: 'panel',
        labelCatalogProfile: 'panel',
      });
      expect(updateSession).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'session' },
          data: expect.objectContaining({ qaAutoLabelProfile: 'panel' }),
        }),
      );
    },
  );

  trpcDodIt(
    {
      procedure: 'qa.setLabelCatalogProfile',
      case: 'happy',
      mode: 'direct',
      title: 'speichert den Autorenkatalog unabhängig von der Text-KI',
    },
    async () => {
      vi.stubEnv('OPEN_WEIGHT_LLM_ENABLED', 'false');
      findSession.mockResolvedValue({ id: 'session', type: 'Q_AND_A', status: 'ACTIVE' });
      findLabelSettings.mockResolvedValue({
        qaLabelCatalogProfile: 'teaching',
        qaAutoLabelProfile: null,
      });
      updateSessions.mockResolvedValue({ count: 1 });
      await expect(host.setLabelCatalogProfile({ code, profile: 'teaching' })).resolves.toEqual({
        enabled: false,
        autoLabelProfile: null,
        labelCatalogProfile: 'teaching',
      });
      expect(updateSessions).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            qaLabelCatalogProfile: 'teaching',
            qaAutoLabelProfile: null,
          }),
        }),
      );
      expect(infer).not.toHaveBeenCalled();
    },
  );

  trpcDodIt(
    {
      procedure: 'qa.setLabelCatalogProfile',
      case: 'error',
      mode: 'direct',
      contract: 'UNAUTHORIZED',
      title: 'schützt den Autorenkatalog mit Host-Zugriff',
    },
    async () => {
      await expect(
        guest.setLabelCatalogProfile({ code, profile: 'seminar' }),
      ).rejects.toMatchObject({
        code: 'UNAUTHORIZED',
      });
      expect(updateSessions).not.toHaveBeenCalled();
    },
  );

  trpcDodIt(
    {
      procedure: 'qa.setAutoLabelProfile',
      case: 'error',
      mode: 'direct',
      contract: 'UNAUTHORIZED',
      title: 'verlangt Host-Zugriff zum Ändern des Profils',
    },
    async () => {
      await expect(guest.setAutoLabelProfile({ code, profile: 'panel' })).rejects.toMatchObject({
        code: 'UNAUTHORIZED',
      });
      expect(updateSession).not.toHaveBeenCalled();
    },
  );

  const participantId = '55555555-5555-4555-8555-555555555555';
  const authorInput = { questionId, participantId, label: null };

  function mockLabelWrite(
    profile: string | null,
    catalog = 'panel',
    source?: 'ai' | 'manual' | 'pending' | 'removed',
  ) {
    findSession.mockResolvedValue({ id: 'session', type: 'Q_AND_A', status: 'ACTIVE' });
    findQuestion.mockResolvedValue({
      participantId,
      sessionId: 'session',
      status: 'ACTIVE',
      moderationLabelProfile: profile,
      moderationLabel: source === 'ai' || source === 'manual' ? 'belegfrage' : null,
      moderationLabelState: source === 'pending' ? 'PENDING' : 'READY',
      moderationLabelByAuthor: source === 'manual' || source === 'removed',
      session: {
        qaLabelCatalogProfile: catalog,
        qaCustomLabels: ['Nachbereitung'],
        qaManualLabelsDisabled: source !== undefined,
      },
    });
    updateMany.mockResolvedValue({ count: 1 });
  }

  it('blendet mit Ohne Label den Katalog aus und lässt das KI-Profil aktiv', async () => {
    findSession.mockResolvedValue({ id: 'session', type: 'Q_AND_A', status: 'ACTIVE' });
    updateSessions.mockResolvedValue({ count: 1 });
    findLabelSettings.mockResolvedValue({
      qaLabelCatalogProfile: 'panel',
      qaAutoLabelProfile: 'panel',
      qaManualLabelsDisabled: true,
    });
    await expect(host.setLabelCatalogProfile({ code, profile: 'none' })).resolves.toMatchObject({
      labelCatalogProfile: 'panel',
      autoLabelProfile: 'panel',
      manualLabelsDisabled: true,
    });
    expect(updateSessions).toHaveBeenCalledWith({
      where: { id: 'session', qaManualLabelsDisabled: false },
      data: { qaManualLabelsDisabled: true, qaLabelRevision: { increment: 1 } },
    });
    updateSessions.mockResolvedValueOnce({ count: 0 });
    findLabelSettings.mockResolvedValue({
      qaLabelCatalogProfile: 'panel',
      qaAutoLabelProfile: 'panel',
    });
    await expect(host.setLabelCatalogProfile({ code, profile: 'panel' })).resolves.toEqual({
      enabled: true,
      labelCatalogProfile: 'panel',
      autoLabelProfile: 'panel',
    });
    expect(updateSessions).toHaveBeenLastCalledWith({
      where: { id: 'session', qaLabelCatalogProfile: 'panel', qaManualLabelsDisabled: true },
      data: { qaManualLabelsDisabled: false, qaLabelRevision: { increment: 1 } },
    });
  });

  it('erlaubt bei verborgenem Katalog nur die Entfernung eines KI-Labels', async () => {
    mockLabelWrite('panel', 'panel', 'ai');
    await expect(guest.setOwnLabel({ ...authorInput, label: 'perspektive' })).rejects.toMatchObject(
      { code: 'FORBIDDEN' },
    );
    await expect(
      host.setHostLabel({ code, questionId, label: null, customLabel: 'Nachbereitung' }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(updateMany).not.toHaveBeenCalled();
    await expect(guest.setOwnLabel(authorInput)).resolves.toMatchObject({ label: null });
    expect(updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ moderationLabel: null, moderationLabelByAuthor: true }),
      }),
    );
    await expect(host.setHostLabel({ code, questionId, label: null })).resolves.toMatchObject({
      label: null,
    });
    updateMany.mockClear();
    for (const source of ['manual', 'pending'] as const) {
      mockLabelWrite('panel', 'panel', source);
      await expect(guest.setOwnLabel(authorInput)).rejects.toMatchObject({ code: 'FORBIDDEN' });
    }
    mockLabelWrite('panel', 'panel', 'removed');
    await expect(guest.setOwnLabel(authorInput)).resolves.toMatchObject({ label: null });
    expect(updateMany).not.toHaveBeenCalled();
  });

  trpcDodIt(
    {
      procedure: 'qa.addCustomLabel',
      case: 'happy',
      mode: 'direct',
      title: 'speichert Host-Labels auch bei wiederholter Anfrage genau einmal',
    },
    async () => {
      mockLabelWrite('panel');
      findLabelSettings
        .mockResolvedValueOnce({ qaCustomLabels: [] })
        .mockResolvedValueOnce({ qaCustomLabels: ['Nachbereitung'] });
      updateSession.mockResolvedValue({ qaCustomLabels: ['Nachbereitung'] });
      const expected = { customLabels: ['Nachbereitung'] };
      await expect(host.addCustomLabel({ code, name: ' Nachbereitung ' })).resolves.toEqual(
        expected,
      );
      await expect(host.addCustomLabel({ code, name: 'NACHBEREITUNG' })).resolves.toEqual(expected);
      expect(updateSession).toHaveBeenCalledOnce();
    },
  );

  trpcDodIt(
    {
      procedure: 'qa.addCustomLabel',
      case: 'error',
      mode: 'direct',
      contract: 'UNAUTHORIZED',
      title: 'verweigert das Anlegen eines Labels ohne Host-Zugang',
    },
    async () => {
      await expect(guest.addCustomLabel({ code, name: 'Nachbereitung' })).rejects.toMatchObject({
        code: 'UNAUTHORIZED',
      });
      expect(transaction).not.toHaveBeenCalled();
    },
  );

  const hostChoice = { code, questionId, label: null, customLabel: 'Nachbereitung' };

  trpcDodIt(
    {
      procedure: 'qa.setHostLabel',
      case: 'happy',
      mode: 'direct',
      title: 'speichert ein eigenes Label an einem Beitrag der Host-Session',
    },
    async () => {
      mockLabelWrite('panel');
      await expect(host.setHostLabel(hostChoice)).resolves.toMatchObject({
        customLabel: 'Nachbereitung',
        label: null,
        state: 'READY',
      });
      expect(findQuestion).toHaveBeenCalledWith(
        expect.objectContaining({ where: { id: questionId, sessionId: 'session' } }),
      );
      expect(updateMany).toHaveBeenCalledOnce();
    },
  );

  trpcDodIt(
    {
      procedure: 'qa.setHostLabel',
      case: 'error',
      mode: 'direct',
      contract: 'UNAUTHORIZED',
      title: 'verweigert das Zuweisen ohne Host-Zugang und prüft beim Host den Sitzungsbezug',
    },
    async () => {
      await expect(guest.setHostLabel(hostChoice)).rejects.toMatchObject({ code: 'UNAUTHORIZED' });
      mockLabelWrite('panel');
      await expect(
        host.setHostLabel({ ...hostChoice, customLabel: 'Fremder Katalog' }),
      ).rejects.toMatchObject({ code: 'BAD_REQUEST' });
      findQuestion.mockResolvedValueOnce(null);
      await expect(host.setHostLabel(hostChoice)).rejects.toMatchObject({ code: 'NOT_FOUND' });
      expect(updateMany).not.toHaveBeenCalled();
    },
  );

  it('erlaubt dem Autor ein Host-Label auszuwählen und wieder zu entfernen', async () => {
    mockLabelWrite(null, 'webinar');
    await expect(
      guest.setOwnLabel({ ...authorInput, customLabel: 'Nachbereitung' }),
    ).resolves.toMatchObject({ customLabel: 'Nachbereitung' });
    expect(updateMany).toHaveBeenLastCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          moderationCustomLabel: 'Nachbereitung',
          moderationLabelByAuthor: true,
        }),
      }),
    );
    await guest.setOwnLabel(authorInput);
    expect(updateMany).toHaveBeenLastCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ moderationCustomLabel: null }) }),
    );
  });

  trpcDodIt(
    {
      procedure: 'qa.setOwnLabel',
      case: 'happy',
      mode: 'direct',
      title: 'speichert Auswahl und Entfernung durch den Beitragsautor',
    },
    async () => {
      mockLabelWrite('panel', 'teaching');
      const selected = await guest.setOwnLabel({ ...authorInput, label: 'praxisfrage' });
      expect(selected.label).toBe('praxisfrage');
      await expect(guest.setOwnLabel(authorInput)).resolves.toEqual({
        profile: 'panel',
        state: 'READY',
        label: null,
      });
      expect(updateMany).toHaveBeenLastCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            moderationLabelByAuthor: true,
            moderationLabelClaim: null,
            moderationLabel: null,
          }),
        }),
      );
    },
  );

  trpcDodIt(
    {
      procedure: 'qa.setOwnLabel',
      case: 'error',
      mode: 'direct',
      contract: 'FORBIDDEN',
      title: 'verweigert das Entfernen eines fremden Labels trotz gültiger Teilnahme',
    },
    async () => {
      findQuestion.mockResolvedValue({
        participantId: 'someone-else',
        sessionId: 'session',
        status: 'ACTIVE',
        moderationLabelProfile: 'panel',
      });
      await expect(guest.setOwnLabel(authorInput)).rejects.toMatchObject({ code: 'FORBIDDEN' });
      expect(capability).toHaveBeenCalledWith(
        expect.objectContaining({ participantId, sessionId: 'session' }),
      );
      expect(transaction).not.toHaveBeenCalled();
    },
  );

  it('akzeptiert ausschließlich den Labelkatalog des Beitragsprofils', async () => {
    mockLabelWrite('panel', 'workshop');
    await expect(
      guest.setOwnLabel({ ...authorInput, label: 'bearbeitungszeit' }),
    ).rejects.toMatchObject({ code: 'BAD_REQUEST' });
    expect(updateMany).not.toHaveBeenCalled();
  });

  it('erlaubt die erste Autorenwahl auf einem Altbeitrag ohne KI-Label', async () => {
    vi.stubEnv('OPEN_WEIGHT_LLM_ENABLED', 'false');
    mockLabelWrite(null, 'webinar');
    await expect(guest.setOwnLabel({ ...authorInput, label: 'aufzeichnung' })).resolves.toEqual({
      profile: 'webinar',
      state: 'READY',
      label: 'aufzeichnung',
    });
    expect(updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          moderationLabelProfile: 'webinar',
          moderationLabelByAuthor: true,
        }),
      }),
    );
    expect(infer).not.toHaveBeenCalled();
  });

  it('gibt ein gespeichertes, vom Autor entferntes Label auch bei manueller Analyse leer zurück', async () => {
    findFirst.mockResolvedValue({
      text,
      moderationLabelProfile: 'panel',
      moderationLabelState: 'READY',
      moderationLabel: null,
      session: { status: 'ACTIVE', endedAt: null, expiresAt: new Date(Date.now() + 60_000) },
    });
    await expect(host.analyzeModerationHints(panelInput)).resolves.toEqual({
      status: 'ready',
      analysis: {
        profile: 'panel',
        hints: { nachfrage: false, belegfrage: false, gegenposition: false, praxisfrage: false },
      },
    });
    expect(infer).not.toHaveBeenCalled();
  });
});
