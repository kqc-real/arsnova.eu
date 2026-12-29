import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { evaluatePilot, evaluateRelease } from './evidence.mjs';

const pilot = (count = 5) => ({
  tasks: 5,
  editors: 3,
  dataErrors: 0,
  rightsErrors: 0,
  firstAttempts: Array.from({ length: count }, () => ({
    adjustmentSeconds: 119.99,
    reportSeconds: 86399.99,
    assistedReport: false,
  })),
});
test('T104 zählt pro Aufgabe alle Erstversuche mit strenger Zeitgrenze', () => {
  for (const n of [5, 6, 7, 8]) {
    const p = pilot(n);
    p.firstAttempts[0].adjustmentSeconds = null;
    assert.deepEqual(evaluatePilot(p), {
      teachers: n,
      dataErrors: 0,
      rightsErrors: 0,
      adjustments: n - 1,
      reports: n,
      adjustmentAborts: 1,
      reportAborts: 0,
      passed: true,
    });
    p.firstAttempts[1].adjustmentSeconds = 120;
    assert.equal(evaluatePilot(p).passed, false);
    for (const failure of [
      { reportSeconds: null },
      { reportSeconds: 86400 },
      { assistedReport: true },
    ]) {
      const late = pilot(n);
      Object.assign(late.firstAttempts[0], failure);
      assert.equal(evaluatePilot(late).passed, false);
    }
  }
});
test('Pilot mit Fehler, falscher Besetzung oder Zusatzdaten liefert kein positives Ergebnis', () => {
  for (const key of ['dataErrors', 'rightsErrors'])
    assert.equal(evaluatePilot({ ...pilot(), [key]: 1 }).passed, false);
  for (const bad of [
    pilot(0),
    pilot(4),
    pilot(9),
    { ...pilot(), editors: 6 },
    { ...pilot(), tasks: 4 },
  ])
    assert.throws(() => evaluatePilot(bad));
  const result = spawnSync(
    process.execPath,
    [fileURLToPath(new URL('./evidence.mjs', import.meta.url)), 'pilot'],
    {
      input: JSON.stringify({ ...pilot(), name: 'Privat' }),
      encoding: 'utf8',
    },
  );
  assert.equal(result.status, 2);
  assert.doesNotMatch(result.stdout + result.stderr, /Privat/);
});

function release(arch, id, run = 1) {
  const image = 'ghcr.io/kqc-real/arsnova.eu@sha256:' + id.repeat(64);
  return {
    arch,
    domain: arch === 'arm64' ? 'arsnova.eu' : 'arsnova.click',
    commit: String(run).repeat(40),
    run,
    attempt: 1,
    profile: 1,
    expected: image,
    running: image,
  };
}
function example() {
  const initial = {
    arm64: release('arm64', 'a'),
    amd64: release('amd64', 'b'),
    armSessionsUnchanged: true,
  };
  const update = { ...initial, amd64: { ...release('amd64', 'c', 2), profile: 2 } };
  return {
    initial,
    candidate: {
      profile: 2,
      reviewed: update.amd64.commit,
      head: update.amd64.commit,
      run: 2,
      attempt: 1,
      arm64: release('arm64', 'd', 2).running,
      amd64: update.amd64.running,
      ciPassed: true,
      codeqlPassed: true,
      migrationChecked: true,
      rollbackCompatible: true,
      bothProfilesChecked: true,
    },
    updateTargets: 'amd64',
    rollbackTargets: 'amd64',
    selectionRestored: true,
    separateDatabase: true,
    separateRedis: true,
    separateCredentials: true,
    duringUpdate: structuredClone(update),
    duringRollback: structuredClone(update),
    final: structuredClone(initial),
    referenceChecks: {
      domain: 'arsnova.click',
      testProfile: true,
      syntheticAccounts: 8,
      allRoles: true,
      locales: true,
      testLabel: true,
      importAndEdit: true,
      printedQr: true,
      independentRevisions: true,
      rightsRevoked: true,
      resultVisibility: true,
      csvAndPdf: true,
      retentionVariants: true,
      redirectsRejected: true,
      branding: true,
      creationRights: true,
      qr: true,
      start: true,
      export: true,
    },
  };
}

test('Stufe 2 vergleicht architektureigene Referenzen und erkennt Drift zwischen den Endpunkten', () => {
  assert.equal(evaluateRelease(example()).passed, true);
  const general = example();
  for (const key of ['initial', 'duringUpdate', 'duringRollback', 'final'])
    general[key].arm64.profile = null;
  assert.equal(evaluateRelease(general).passed, true);
  general.initial.amd64.profile = general.final.amd64.profile = null;
  assert.equal(evaluateRelease(general).passed, true);
  general.final.amd64.profile = 1;
  assert.equal(evaluateRelease(general).passed, false);
  for (const change of [
    (x) => x.initial.amd64.attempt++,
    (x) => (x.candidate.head = x.initial.arm64.commit),
    (x) => x.candidate.attempt++,
    (x) => x.candidate.run++,
    (x) => (x.candidate.arm64 = x.candidate.amd64),
    (x) => (x.candidate.amd64 = x.initial.amd64.expected),
    (x) => {
      x.initial.amd64.expected = x.initial.amd64.running = x.initial.arm64.running;
    },
    (x) => x.duringRollback.arm64.profile++,
    (x) => x.duringUpdate.arm64.run++,
    (x) => (x.duringUpdate.amd64 = x.initial.amd64),
    (x) => (x.final.amd64 = x.duringUpdate.amd64),
  ]) {
    const sample = example();
    change(sample);
    assert.equal(evaluateRelease(sample).passed, false);
  }
  for (const change of [
    (x) => (x.initial.amd64.running = x.initial.arm64.expected),
    (x) => (x.initial.amd64.arch = 'arm64'),
    (x) => (x.duringRollback.arm64.domain = 'arsnova.click'),
    (x) => (x.updateTargets = 'arm64,amd64'),
    (x) => (x.rollbackTargets = 'arm64'),
    (x) => (x.referenceChecks.export = false),
    (x) => (x.referenceChecks.printedQr = false),
    (x) => delete x.referenceChecks.printedQr,
    (x) => (x.referenceChecks.syntheticAccounts = 7),
    (x) => (x.referenceChecks.independentRevisions = false),
    (x) => (x.referenceChecks.redirectsRejected = false),
    (x) => (x.candidate.rollbackCompatible = false),
    (x) => (x.candidate.ciPassed = false),
    (x) => (x.candidate.migrationChecked = false),
    (x) => (x.candidate.bothProfilesChecked = false),
    (x) => (x.candidate.codeqlPassed = false),
    (x) => (x.duringUpdate.amd64.profile = null),
    (x) => (x.duringRollback.armSessionsUnchanged = false),
    (x) => (x.separateRedis = false),
    (x) => (x.selectionRestored = false),
  ]) {
    const sample = example();
    change(sample);
    assert.throws(() => evaluateRelease(sample));
  }
});
test('RC braucht Versuch 1 und eine eigene, freigegebene Profilrevision', () => {
  for (const start of [1, null]) {
    const sample = example();
    for (const state of [sample.initial, sample.final]) {
      state.amd64.profile = start;
      state.arm64.attempt = state.amd64.attempt = 3;
    }
    sample.duringUpdate.arm64.attempt = sample.duringRollback.arm64.attempt = 3;
    assert.equal(evaluateRelease(sample).passed, true);
    const retry = structuredClone(sample);
    retry.candidate.attempt =
      retry.duringUpdate.amd64.attempt =
      retry.duringRollback.amd64.attempt =
        2;
    assert.equal(evaluateRelease(retry).passed, false);
    const wrong = structuredClone(sample);
    wrong.duringUpdate.amd64.profile = wrong.duringRollback.amd64.profile = 3;
    assert.equal(evaluateRelease(wrong).passed, false);
    if (start !== null) {
      sample.candidate.profile =
        sample.duringUpdate.amd64.profile =
        sample.duringRollback.amd64.profile =
          start;
      assert.equal(evaluateRelease(sample).passed, false);
    }
  }
});

test('Stufe 2 lehnt einen Ausgangsdigest als Kandidaten der jeweils anderen Architektur ab', () => {
  for (const [candidate, other] of [
    ['arm64', 'amd64'],
    ['amd64', 'arm64'],
  ]) {
    const sample = example();
    const wrong = sample.initial[other].running;
    sample.candidate[candidate] = wrong;
    // Alle Beobachtungen in sich konsistent halten, damit nur die Architekturprüfung greift.
    if (candidate === 'amd64') {
      for (const state of [sample.duringUpdate, sample.duringRollback]) {
        state.amd64.expected = state.amd64.running = wrong;
      }
    }
    const result = evaluateRelease(sample);
    assert.equal(result.verifiedCandidate, false, candidate);
    assert.equal(result.passed, false, candidate);
  }
});

test('CI löst AMD64 für die Einzelprobe ausschließlich nach arsnova.click auf', () => {
  const resolve = (targets) =>
    JSON.parse(
      execFileSync(
        'bash',
        [fileURLToPath(new URL('../ci/resolve-deploy-targets.sh', import.meta.url))],
        {
          env: { ...process.env, DEPLOY_TARGETS: targets, DEPLOY_LLM_DISABLED_TARGETS: '' },
          encoding: 'utf8',
        },
      )
        .trim()
        .replace(/^targets=/, ''),
    );
  const amd = {
    arch: 'amd64',
    environment: 'production-amd64',
    secret_suffix: '_AMD64',
    smoke_host: 'arsnova.click',
    disable_private_llm: false,
  };
  const arm = {
    arch: 'arm64',
    environment: 'production',
    secret_suffix: '',
    smoke_host: 'arsnova.eu',
    disable_private_llm: false,
  };
  assert.deepEqual(resolve('amd64'), [amd]);
  assert.deepEqual(resolve('arm64,amd64'), [arm, amd]);
  assert.deepEqual(resolve(''), [arm]);
});
