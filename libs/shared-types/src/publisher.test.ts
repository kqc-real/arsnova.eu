import { describe, expect, it } from 'vitest';
import {
  PublisherActionSchema,
  PublisherOperationSchema,
  PublisherGrantSchema,
  PublisherProfileSchema,
  PublisherRightsSchema,
  PublisherLoginSchema,
  PublisherChangePasswordSchema,
  publisherActions,
} from './publisher';

const profile = {
  schemaVersion: 1,
  version: 1,
  domain: 'a.example.test',
  branding: { name: 'A', logoKey: 'a', primaryColor: '#2255aa' },
  locales: ['de'],
  creation: 'EDITORIAL',
  modes: ['LIVE'],
  startProtection: 'PASSWORD',
  reveal: 'HOST',
  features: { editorialAccess: true, peerInstruction: true },
  results: { retention: 'NONE', laterExport: false },
  resumeAfterClose: { teacher: false, participant: false },
  templateExport: 'ACCOUNT',
  integrations: {},
};

describe('Publisher Edition V1', () => {
  it('trennt persönlichen Passwortwechsel und Zurücksetzen im Betrieb', () => {
    const currentPassword = ' bisheriges Passwort ';
    const change = { currentPassword, newPassword: 'a'.repeat(15) };
    const reset = { operation: 'resetPassword', username: 'User-1', newPassword: 'b'.repeat(256) };
    expect(PublisherChangePasswordSchema.parse(change)).toEqual(change);
    expect(PublisherOperationSchema.parse(reset)).toEqual({ ...reset, username: 'user-1' });
    for (const newPassword of ['a'.repeat(14), 'a'.repeat(257)]) {
      expect(PublisherChangePasswordSchema.safeParse({ ...change, newPassword }).success).toBe(
        false,
      );
      expect(PublisherOperationSchema.safeParse({ ...reset, newPassword }).success).toBe(false);
    }
    for (const extra of [
      { username: 'other' },
      { accountId: 'other' },
      { newPassword: currentPassword },
      { currentPassword: '' },
    ]) {
      expect(PublisherChangePasswordSchema.safeParse({ ...change, ...extra }).success).toBe(false);
    }
    expect(PublisherOperationSchema.safeParse({ ...reset, currentPassword }).success).toBe(false);
    expect(PublisherOperationSchema.safeParse({ ...reset, username: '' }).success).toBe(false);
  });
  it('trennt reine Vorschau, Ersteinrichtung und Bestätigung der aktiven Revision', () => {
    const preview = { operation: 'preview', profile };
    expect(PublisherOperationSchema.parse(preview)).toEqual(preview);
    expect(PublisherOperationSchema.safeParse({ ...preview, password: 'secret' }).success).toBe(
      false,
    );
    const activation = { operation: 'activate', profile };
    expect(PublisherOperationSchema.parse(activation)).toEqual(activation);
    expect(PublisherOperationSchema.parse({ operation: 'status' })).toEqual({
      operation: 'status',
    });
    for (const expectedActiveVersion of [null, undefined, 0, '1'])
      expect(
        PublisherOperationSchema.safeParse({ operation: 'deactivate', expectedActiveVersion })
          .success,
      ).toBe(false);
    for (const expectedActiveVersion of [null, 1]) {
      const confirmed = { ...activation, expectedActiveVersion };
      expect(PublisherOperationSchema.parse(confirmed)).toEqual(confirmed);
    }
    for (const expectedActiveVersion of [0, -1, 1.5, '1']) {
      expect(
        PublisherOperationSchema.safeParse({ ...activation, expectedActiveVersion }).success,
      ).toBe(false);
    }
    expect(
      PublisherOperationSchema.safeParse({
        ...preview,
        profile: { ...profile, reveal: 'IMMEDIATE' },
      }).success,
    ).toBe(false);
  });

  it('trennt Profilversion und Format sowie die Einstellungen der Testverlage', () => {
    expect(PublisherProfileSchema.parse(profile)).toEqual(profile);
    expect(
      PublisherProfileSchema.parse({
        ...profile,
        version: 2,
        domain: 'b.example.test',
        locales: ['fr'],
        results: { retention: '24H', laterExport: true },
        startProtection: 'OPEN',
        templateExport: 'WORKSPACE',
        resumeAfterClose: { teacher: true, participant: true },
      }).version,
    ).toBe(2);
  });
  it('erlaubt getrennte JSON-Aliase und lokale Logos ohne externe Ressourcen', () => {
    const integrations = { importFields: { name: 'x-titel', description: 'x-inhalt' } };
    const branding = { ...profile.branding, logoPath: '/publisher-assets/abc.webp' };
    expect(PublisherProfileSchema.parse({ ...profile, branding, integrations })).toMatchObject({
      branding,
      integrations,
    });
    for (const logoPath of [
      '//example.org/logo.png',
      '/publisher-assets/../x.png',
      '/publisher-assets/a.svg',
    ])
      expect(
        PublisherProfileSchema.safeParse({ ...profile, branding: { ...branding, logoPath } })
          .success,
      ).toBe(false);
  });
  it.each([
    { schemaVersion: 2 },
    { version: 0 },
    { domain: 'https://a.example.test' },
    { integrations: { secret: 'invalid' } },
    { integrations: { importFields: { name: 'questions' } } },
    { integrations: { importFields: { name: 'x-a', description: 'x-a' } } },
    { creation: 'PUBLIC' },
    { modes: ['SELF_PACED'] },
    { reveal: 'IMMEDIATE' },
    { locales: [] },
    { locales: ['de', 'de'] },
    { locales: ['ru'] },
    { results: { retention: 'NONE', laterExport: true } },
    { password: 'invalid' },
  ])('weist unbekannte oder unzulässige Varianten ab (%j)', (patch) => {
    expect(PublisherProfileSchema.safeParse({ ...profile, ...patch }).success).toBe(false);
  });
  it('normalisiert nur die Kennung und akzeptiert keine mitgegebenen Rechte', () => {
    const login = { username: ' Redaktion.A ', password: '  x ' };
    expect(PublisherLoginSchema.parse(login)).toEqual({ ...login, username: 'redaktion.a' });
    expect(PublisherLoginSchema.safeParse({ ...login, role: 'ADMIN' }).success).toBe(false);
  });
  it('T76 prüft jede Aktion einzeln je Rolle und Zusatzrecht', () => {
    const optional = [
      'PUBLISH',
      'REPUBLISH',
      'CHANGE_PROTECTION',
      'MANAGE_LINK',
      'ARCHIVE',
      'EXPORT_QUIZ',
      'EXPORT_WORKSPACE',
    ];
    expect(PublisherGrantSchema.options).toEqual(optional);
    expect(PublisherActionSchema.options).toEqual([
      'VIEW',
      'EDIT',
      ...optional,
      'DELETE',
      'MANAGE_MEMBERS',
    ]);
    for (const role of ['ADMIN', 'EDITOR', 'READER'] as const) {
      for (const action of PublisherActionSchema.options) {
        expect(publisherActions({ role, grants: [] }).includes(action)).toBe(
          role === 'ADMIN' || action === 'VIEW' || (role === 'EDITOR' && action === 'EDIT'),
        );
        for (const grant of PublisherGrantSchema.options) {
          const rights = PublisherRightsSchema.safeParse({ role, grants: [grant] });
          expect(rights.success).toBe(role === 'EDITOR');
          if (rights.success)
            expect(publisherActions(rights.data).includes(action)).toBe(
              action === 'VIEW' || action === 'EDIT' || action === grant,
            );
        }
      }
    }
    for (const grants of [['DELETE'], ['MANAGE_MEMBERS'], ['PUBLISH', 'PUBLISH']]) {
      expect(PublisherRightsSchema.safeParse({ role: 'EDITOR', grants }).success).toBe(false);
    }
  });
});
