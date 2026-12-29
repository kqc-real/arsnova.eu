import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import { z } from 'zod';

// Nur offline. Kein Zugriff auf Ziele oder Nachweise mit personenbezogenen Daten.
const seconds = z.number().nonnegative().nullable();
const pilot = z.strictObject({
  tasks: z.literal(5),
  editors: z.int().min(3).max(5),
  dataErrors: z.int().nonnegative(),
  rightsErrors: z.int().nonnegative(),
  firstAttempts: z
    .array(
      z.strictObject({
        adjustmentSeconds: seconds,
        reportSeconds: seconds,
        assistedReport: z.boolean(),
      }),
    )
    .min(5)
    .max(8),
});

export function evaluatePilot(data) {
  const { firstAttempts, dataErrors, rightsErrors } = pilot.parse(data);
  const teachers = firstAttempts.length;
  const count = (predicate) => firstAttempts.filter(predicate).length;
  const adjustments = count((a) => a.adjustmentSeconds !== null && a.adjustmentSeconds < 120);
  const reports = count(
    (a) => !a.assistedReport && a.reportSeconds !== null && a.reportSeconds < 86400,
  );
  return {
    teachers,
    dataErrors,
    rightsErrors,
    adjustments,
    reports,
    adjustmentAborts: count((a) => a.adjustmentSeconds === null),
    reportAborts: count((a) => a.reportSeconds === null),
    passed:
      dataErrors === 0 &&
      rightsErrors === 0 &&
      adjustments * 10 >= teachers * 8 &&
      reports * 10 >= teachers * 9,
  };
}

const image = z.string().regex(/^ghcr\.io\/kqc-real\/arsnova\.eu@sha256:[a-f0-9]{64}$/);
const positive = z.int().positive();
const release = (arch, domain) =>
  z
    .strictObject({
      arch: z.literal(arch),
      domain: z.literal(domain),
      commit: z.string().regex(/^[a-f0-9]{40}$/),
      run: positive,
      attempt: positive,
      expected: image,
      running: image,
      // Ein ausdrücklich bestätigter allgemeiner Betrieb kann ohne Profil laufen.
      profile: positive.nullable(),
    })
    .refine((value) => value.expected === value.running);
const observation = z.strictObject({
  arm64: release('arm64', 'arsnova.eu'),
  amd64: release('amd64', 'arsnova.click'),
  armSessionsUnchanged: z.literal(true),
});
const candidate = z.strictObject({
  profile: positive,
  reviewed: z.string().regex(/^[a-f0-9]{40}$/),
  head: z.string().regex(/^[a-f0-9]{40}$/),
  run: positive,
  attempt: positive,
  arm64: image,
  amd64: image,
  ciPassed: z.literal(true),
  codeqlPassed: z.literal(true),
  migrationChecked: z.literal(true),
  rollbackCompatible: z.literal(true),
  bothProfilesChecked: z.literal(true),
});
const proof = z.strictObject({
  candidate,
  separateDatabase: z.literal(true),
  separateRedis: z.literal(true),
  separateCredentials: z.literal(true),
  initial: observation,
  updateTargets: z.literal('amd64'),
  rollbackTargets: z.literal('amd64'),
  duringUpdate: observation.refine((x) => x.amd64.profile !== null),
  duringRollback: observation,
  final: observation,
  selectionRestored: z.literal(true),
  referenceChecks: z.strictObject({
    domain: z.literal('arsnova.click'),
    testProfile: z.literal(true),
    syntheticAccounts: z.literal(8),
    allRoles: z.literal(true),
    locales: z.literal(true),
    testLabel: z.literal(true),
    importAndEdit: z.literal(true),
    printedQr: z.literal(true),
    independentRevisions: z.literal(true),
    rightsRevoked: z.literal(true),
    resultVisibility: z.literal(true),
    csvAndPdf: z.literal(true),
    retentionVariants: z.literal(true),
    redirectsRejected: z.literal(true),
    branding: z.literal(true),
    creationRights: z.literal(true),
    qr: z.literal(true),
    start: z.literal(true),
    export: z.literal(true),
  }),
});
export function evaluateRelease(data) {
  const { initial, duringUpdate, duringRollback, final, candidate: rc } = proof.parse(data);
  const { arm64, amd64 } = initial;
  const commonBuild =
    arm64.running !== amd64.running &&
    ['commit', 'run', 'attempt'].every((k) => arm64[k] === amd64[k]);
  const armStable = [duringUpdate, duringRollback, final].every((x) =>
    isDeepStrictEqual(x.arm64, arm64),
  );
  const updated = duringUpdate.amd64;
  const verifiedCandidate =
    rc.head === rc.reviewed &&
    updated.commit === rc.reviewed &&
    updated.run === rc.run &&
    rc.attempt === 1 &&
    updated.attempt === rc.attempt &&
    updated.profile === rc.profile &&
    updated.profile !== amd64.profile &&
    updated.running === rc.amd64 &&
    rc.arm64 !== rc.amd64 &&
    rc.arm64 !== amd64.running &&
    rc.amd64 !== arm64.running &&
    rc.run !== amd64.run;
  const amdChanged =
    updated.running !== amd64.running &&
    [amd64, updated].some((state) => isDeepStrictEqual(state, duringRollback.amd64));
  const restored = isDeepStrictEqual(initial, final);
  return {
    commonBuild,
    verifiedCandidate,
    armStable,
    amdChanged,
    restored,
    passed: commonBuild && verifiedCandidate && armStable && amdChanged && restored,
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const mode = z.enum(['pilot', 'release']).parse(process.argv[2]);
    const input = JSON.parse(readFileSync(0, 'utf8'));
    const result = mode === 'pilot' ? evaluatePilot(input) : evaluateRelease(input);
    console.log(JSON.stringify(result));
    if (!result.passed) process.exitCode = 1;
  } catch {
    // Weder Eingaben noch Details über unbekannte Felder ausgeben.
    console.error('Ungültiger Beleg. Aufruf und Felder im Prüfprotokoll prüfen.');
    process.exitCode = 2;
  }
}
