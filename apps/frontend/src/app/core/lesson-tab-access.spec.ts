import { afterEach, describe, expect, it } from 'vitest';
import { discardCopiedLessonAccess } from './lesson-tab-access';
import { storeParticipantCapability, participantStorage } from './participant-session-access';
import { persistInitialHostRecovery } from './host-recovery-access';

describe('Unterrichtszugänge bei einem neuen Dokument', () => {
  afterEach(() => {
    sessionStorage.clear();
    localStorage.clear();
  });
  const copied = [
    'arsnova-host-browser-capability-ABC123',
    'arsnova-host-token:ABC123',
    'arsnova-host-role:ABC123',
    'arsnova-participant-capability-XYZ456',
    'arsnova-participant-XYZ456',
    'arsnova-nickname-XYZ456',
    'arsnova-join-arrival:XYZ456',
    'arsnova-team-confirmation:XYZ456',
    'arsnova-join-attempt-ABC123',
    'arsnova-book-attempt-lesson',
  ];
  it.each(['back_forward', 'navigate', undefined] as const)(
    'verwirft nur kopierbare Nachweise bei %s',
    async (type) => {
      await persistInitialHostRecovery({
        code: 'ABC123',
        browserCapability: 'tab',
        resumeAfterClose: false,
      });
      storeParticipantCapability('XYZ456', 'tab', false);
      participantStorage('XYZ456').setItem('arsnova-participant-XYZ456', 'pupil');
      for (const key of copied)
        if (!sessionStorage.getItem(key)) sessionStorage.setItem(key, 'value');
      storeParticipantCapability('ABC123', 'persistent', true);
      persistInitialHostRecovery({ code: 'XYZ456', browserCapability: 'persistent' });
      sessionStorage.setItem('arsnova-host-token:XYZ456', 'regular');
      sessionStorage.setItem('arsnova-host-token:FREE01', 'free');
      sessionStorage.setItem('other', 'untouched');
      discardCopiedLessonAccess(type);
      for (const key of copied) expect(sessionStorage.getItem(key)).toBeNull();
      expect(sessionStorage.getItem('arsnova-host-token:XYZ456')).toBe('regular');
      expect(sessionStorage.getItem('arsnova-host-token:FREE01')).toBe('free');
      expect(sessionStorage.getItem('other')).toBe('untouched');
      expect(localStorage.getItem('arsnova-host-browser-capability-XYZ456')).toBe('persistent');
      expect(localStorage.getItem('arsnova-participant-capability-ABC123')).toBe('persistent');
    },
  );
  it('erhält Neuladen und Wiederholung nach Antwortverlust', () => {
    for (const key of copied) sessionStorage.setItem(key, 'pending');
    discardCopiedLessonAccess('reload');
    for (const key of copied) expect(sessionStorage.getItem(key)).toBe('pending');
  });
});
