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
  publisherLiveChannels,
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

it('beschränkt SIMPLE auf kontobezogene Verlagsquizze und hält alte Profile unverändert', () => {
  const raw = {
    ...profile,
    schemaVersion: 2,
    editorialMode: 'SIMPLE',
    startProtection: { allowed: ['PASSWORD'], default: 'PASSWORD' },
  };
  const simple = PublisherProfileSchema.parse(raw);
  for (const change of [
    { templateExport: 'WORKSPACE' },
    { creation: 'LOCAL_AND_EDITORIAL' },
    { editorialMode: 'OTHER' },
  ]) {
    expect(PublisherProfileSchema.safeParse({ ...raw, ...change }).success).toBe(false);
  }
  for (const role of ['EDITOR', 'ADMIN'] as const) {
    expect(publisherActions({ role, grants: [] }, simple)).toEqual([
      'VIEW',
      'EDIT',
      'EXPORT_QUIZ',
      'EXPORT_WORKSPACE',
    ]);
  }
  expect(publisherActions({ role: 'READER', grants: [] }, simple)).toEqual([]);
  expect(
    publisherActions(
      { role: 'ADMIN', grants: [] },
      PublisherProfileSchema.parse({ ...raw, editorialMode: 'ADVANCED' }),
    ),
  ).toEqual(PublisherActionSchema.options);
});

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

  it.each(['activateIfLinksUnchanged', 'activateIfEnabledLinksUnchanged'])(
    '%s verlangt ein V2-Profil und die aktive Revision',
    (operation) => {
      const request = {
        operation,
        expectedActiveVersion: 1,
        profile: {
          ...profile,
          schemaVersion: 2,
          version: 2,
          startProtection: { default: 'PASSWORD', allowed: ['PASSWORD'] },
        },
      };
      expect(PublisherOperationSchema.parse(request)).toEqual(request);
      for (const expectedActiveVersion of [null, undefined, 0, '1']) {
        expect(
          PublisherOperationSchema.safeParse({ ...request, expectedActiveVersion }).success,
        ).toBe(false);
      }
      expect(PublisherOperationSchema.safeParse({ ...request, profile }).success).toBe(false);
    },
  );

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
  it('0c.0 · prüft erlaubte Schutzarten, Vorgabe, Quizregeln und lokale Betreibertexte', () => {
    const v2 = { ...profile, schemaVersion: 2 };
    for (const allowed of [
      ['OPEN'],
      ['PASSWORD'],
      ['TOKEN'],
      ['PASSWORD', 'OPEN'],
      ['TOKEN', 'PASSWORD', 'OPEN'],
    ]) {
      const current = { ...v2, startProtection: { allowed, default: allowed[0] } };
      expect(PublisherProfileSchema.parse(current)).toEqual(current);
    }
    const startProtection = { allowed: ['PASSWORD', 'OPEN'], default: 'PASSWORD' };
    const valid = {
      ...v2,
      startProtection,
      quizRules: { switches: { showLeaderboard: { state: 'DEFAULT', value: false } } },
    };
    expect(PublisherProfileSchema.parse(valid)).toEqual(valid);
    const de = {
      operator: 'Team',
      support: 'Schulservice',
      legal: 'https://example.test/legal',
      privacy: 'https://example.test/privacy',
      terms: 'https://example.test/terms',
    };
    const translated = { ...valid, operatorTexts: { de } };
    expect(PublisherProfileSchema.parse(translated)).toEqual(translated);
    expect(PublisherProfileSchema.safeParse({ ...translated, locales: ['de', 'fr'] }).success).toBe(
      false,
    );
    expect(
      PublisherProfileSchema.safeParse({
        ...translated,
        operatorTexts: { de: { ...de, legal: 'http://example.test' } },
      }).success,
    ).toBe(false);
    for (const patch of [
      { schemaVersion: 1 },
      { startProtection: { allowed: [], default: 'OPEN' } },
      { startProtection: { ...startProtection, default: 'TOKEN' } },
      { startProtection: { ...startProtection, allowed: ['PASSWORD', 'PASSWORD'] } },
      { quizRules: { switches: { anonymousMode: { state: 'BLOCKED', value: true } } } },
      { quizRules: { questionTypes: ['FAKE'] } },
      { operatorTexts: {} },
      { appearance: 'UNKNOWN' },
    ])
      expect(PublisherProfileSchema.safeParse({ ...valid, ...patch }).success).toBe(false);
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

it('begrenzt Erscheinungsbilder auf vollständige lokale, typisierte Angaben in V2', () => {
  const make = (design: unknown) => ({
    ...profile,
    schemaVersion: 2,
    startProtection: { allowed: ['PASSWORD'], default: 'PASSWORD' },
    branding: { ...profile.branding, design },
  });
  const texts = { de: { title: 'Schule', subtitle: 'Mitmachen' } };
  expect(PublisherProfileSchema.safeParse(make({ texts })).success).toBe(true);
  expect(
    PublisherProfileSchema.safeParse({ ...profile, branding: make({ texts }).branding }).success,
  ).toBe(false);
  const copy = { title: ' Klassenquiz ', description: 'Live in der Schule' };
  const seo = { de: copy, en: copy, fr: copy, es: copy, it: copy };
  const parsed = PublisherProfileSchema.parse(make({ seo }));
  if (parsed.schemaVersion !== 2) throw new Error('V2 erwartet');
  expect(parsed.branding.design?.seo?.de.title).toBe('Klassenquiz');
  expect(
    PublisherProfileSchema.safeParse(make({ seo: { ...seo, de: { title: 'Quiz' } } })).success,
  ).toBe(true);
  const homeBrand = { light: '/publisher-assets/day.png', dark: '/publisher-assets/night.webp' };
  expect(
    PublisherProfileSchema.safeParse(make({ homeBrand, poweredByArsnova: true })).success,
  ).toBe(true);
  expect(PublisherProfileSchema.safeParse(make({ poweredByArsnova: false })).success).toBe(true);
  expect(PublisherProfileSchema.safeParse(make({ poweredByArsnova: 'true' })).success).toBe(false);
  const report = { showLogo: true, accent: '#007289', logoPath: '/publisher-assets/report.png' };
  expect(PublisherProfileSchema.safeParse(make({ report })).success).toBe(true);
  for (const design of [
    { report: { ...report, logoPath: 'https://example.test/report.png' } },
    { report: { ...report, logoPath: '/publisher-assets/../report.png' } },
    { shareImagePath: 'https://example.test/brand.png' },
    { seo: { de: copy } },
    { seo: { ...seo, nl: copy } },
    { seo: { ...seo, en: { title: '  ' } } },
    { seo: { ...seo, it: { title: 'x'.repeat(121) } } },
    { seo: { ...seo, es: { title: 'Quiz', description: ' ' } } },
    { homeBrand: { light: homeBrand.light } },
    { homeBrand: { ...homeBrand, dark: 'https://example.test/night.png' } },
    { homeBrand: { ...homeBrand, light: '/publisher-assets/../day.png' } },
    { favicon: 'https://example.test/x.png' },
    { logoDarkPath: '/publisher-assets/night.webp' },
    { background: '/publisher-assets/../file.png' },
    { typography: { body: { family: 'url(file)' } } },
    { texts: {} },
    { css: 'url(file)' },
    { texts: { de: { ...texts.de, links: [{ label: 'X', url: 'javascript:alert(1)' }] } } },
    { report: { showLogo: true, accent: '#eeeeee' } },
    {
      texts: {
        de: {
          ...texts.de,
          learner: { joinTitle: 'A', codePrompt: 'B', teacherTitle: 'C', teacherHint: 'D' },
        },
      },
    },
  ])
    expect(PublisherProfileSchema.safeParse(make(design)).success).toBe(false);
});

it('trennt die beiden Live-Kanäle von der Menüauswahl und erlaubt sie einzeln im Schulbuch', () => {
  const v2 = {
    ...profile,
    schemaVersion: 2,
    startProtection: { allowed: ['PASSWORD'], default: 'PASSWORD' },
  };
  expect(publisherLiveChannels(null)).toEqual({ qa: true, quickFeedback: true });
  for (const old of [profile, v2]) {
    expect(publisherLiveChannels(PublisherProfileSchema.parse(old))).toEqual({
      qa: true,
      quickFeedback: true,
    });
  }
  const navigation = {
    channels: ['CLASSROOM', 'EVENT', 'QUICK'],
    productInfo: false,
    feedback: false,
    announcements: false,
  };
  for (const flags of [
    { presetSwitcher: false },
    { themeSwitcher: false },
    { presetSwitcher: false, themeSwitcher: true },
  ]) {
    const menu = { ...navigation, ...flags };
    const parsed = PublisherProfileSchema.parse({
      ...v2,
      branding: { ...profile.branding, design: { navigation: menu } },
    });
    expect(parsed.schemaVersion === 2 && parsed.branding.design?.navigation).toEqual(menu);
  }
  expect(
    PublisherProfileSchema.safeParse({
      ...v2,
      branding: {
        ...profile.branding,
        design: { navigation: { ...navigation, themeSwitcher: 'false' } },
      },
    }).success,
  ).toBe(false);
  const learner = { joinTitle: 'A', codePrompt: 'B', teacherTitle: 'C', teacherHint: 'D' };
  const texts = { de: { title: 'Schule', subtitle: 'Mitmachen', learner } };
  for (const qa of [false, true])
    for (const quickFeedback of [false, true]) {
      const features = { ...profile.features, qa, quickFeedback };
      const parsed = PublisherProfileSchema.parse({
        ...v2,
        features,
        branding: { ...profile.branding, design: { navigation, texts } },
      });
      expect(publisherLiveChannels(parsed)).toEqual({ qa, quickFeedback });
    }
  const features = { ...profile.features, qa: false };
  expect(PublisherProfileSchema.safeParse({ ...profile, features }).success).toBe(false);
  expect(
    PublisherProfileSchema.safeParse({ ...v2, features: { ...features, qa: 'false' } }).success,
  ).toBe(false);
  expect(
    PublisherProfileSchema.safeParse({
      ...v2,
      features,
      branding: {
        ...profile.branding,
        design: { navigation: { ...navigation, channels: ['EVENT'] } },
      },
    }).success,
  ).toBe(false);
});
