import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { gzipSync } from 'node:zlib';
import test from 'node:test';

const repoRoot = fileURLToPath(new URL('../..', import.meta.url));

function writeMeta(dir, meta) {
  writeFileSync(join(dir, 'arsnova-eu-production.meta.json'), `${JSON.stringify(meta, null, 2)}\n`);
}

function runLoad(dir, sha) {
  return spawnSync(
    'bash',
    [join(repoRoot, 'scripts/ci/load-production-image.sh'), dir, sha, 'linux/arm64'],
    { encoding: 'utf8' },
  );
}

const validImageId = 'sha256:0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';

test('load-production-image rejects missing archive', () => {
  const dir = mkdtempSync(join(tmpdir(), 'arsnova-image-meta-'));
  writeMeta(dir, {
    githubSha: 'abc123',
    localTag: 'arsnova-eu:production',
    imageId: validImageId,
    archiveFile: 'arsnova-eu-production.tar.gz',
    archiveSha256: '0'.repeat(64),
  });

  const result = runLoad(dir, 'abc123');
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /Archiv fehlt/);
});

test('load-production-image rejects archive sha mismatch', () => {
  const dir = mkdtempSync(join(tmpdir(), 'arsnova-image-meta-'));
  writeFileSync(join(dir, 'arsnova-eu-production.tar.gz'), 'not-a-real-image');
  writeMeta(dir, {
    githubSha: 'abc123',
    localTag: 'arsnova-eu:production',
    imageId: validImageId,
    archiveFile: 'arsnova-eu-production.tar.gz',
    archiveSha256: 'f'.repeat(64),
  });

  const result = runLoad(dir, 'abc123');
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /Archiv-SHA-256 stimmt nicht/);
});

test('load-production-image rejects unexpected github sha', () => {
  const dir = mkdtempSync(join(tmpdir(), 'arsnova-image-meta-'));
  writeMeta(dir, {
    githubSha: 'expected-sha',
    localTag: 'arsnova-eu:production',
    imageId: validImageId,
    archiveFile: 'arsnova-eu-production.tar.gz',
    archiveSha256: '0'.repeat(64),
  });

  const result = runLoad(dir, 'other-sha');
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /githubSha stimmt nicht/);
});

test('archive sha256 helper length is 64 hex chars', () => {
  const digest = createHash('sha256').update('arsnova-ci-image-fixture').digest('hex');
  assert.equal(digest.length, 64);
  assert.match(digest, /^[0-9a-f]{64}$/);
});

const ghcrRepository = 'ghcr.io/kqc-real/arsnova.eu';
const releaseSha = 'c'.repeat(40);
const appTag = 'arsnova-eu:production';
const spacyTag = 'arsnova-spacy:3.8.15-pos1';
const encoderTag = 'arsnova-wordcloud-encoder:e5-small';

function fixtureArchive(dir, image) {
  mkdirSync(dir, { recursive: true });
  const archive = gzipSync(JSON.stringify(image));
  const archiveName = 'arsnova-eu-production.tar.gz';
  writeFileSync(join(dir, archiveName), archive);
  writeMeta(dir, {
    githubSha: releaseSha,
    localTag: image.tag,
    imageId: image.id,
    archiveFile: archiveName,
    archiveSha256: createHash('sha256').update(archive).digest('hex'),
  });
}

function runPublishFixture(t, { wrongPlatform = false } = {}) {
  const root = mkdtempSync(join(tmpdir(), 'arsnova-publish-'));
  t.after(() => rmSync(root, { force: true, recursive: true }));
  const bin = join(root, 'bin');
  mkdirSync(bin);
  for (const [arch, appId, spacyId, encoderId] of [
    ['arm64', '1', '2', '3'],
    ['amd64', '4', '5', '6'],
  ]) {
    const dir = join(root, `production-image-${releaseSha}-${arch}`);
    fixtureArchive(dir, {
      tag: appTag,
      id: `sha256:${appId.repeat(64)}`,
      platform: `linux/${arch}`,
    });
    fixtureArchive(join(dir, 'spacy'), {
      tag: spacyTag,
      id: `sha256:${spacyId.repeat(64)}`,
      platform: `linux/${arch}`,
    });
    fixtureArchive(join(dir, 'encoder'), {
      tag: encoderTag,
      id: `sha256:${encoderId.repeat(64)}`,
      platform: wrongPlatform && arch === 'amd64' ? 'linux/arm64' : `linux/${arch}`,
    });
  }
  writeFileSync(
    join(bin, 'docker'),
    `#!${process.execPath}
const fs = require('node:fs');
const statePath = process.env.TEST_DOCKER_STATE;
const state = JSON.parse(fs.readFileSync(statePath, 'utf8'));
const [command, subcommand, flag, template, ref] = process.argv.slice(2);
switch (command) {
  case 'load': {
    const image = JSON.parse(fs.readFileSync(0, 'utf8'));
    state[image.tag] = image;
    break;
  }
  case 'image': {
    if (subcommand !== 'inspect' || flag !== '--format') process.exit(1);
    const image = state[ref];
    if (!image) process.exit(1);
    if (template === '{{.Id}}') console.log(image.id);
    else if (template === '{{.Os}}/{{.Architecture}}') console.log(image.platform);
    else process.exit(1);
    break;
  }
  case 'tag':
    state[flag] = state[subcommand];
    break;
  case 'push':
    console.log('digest:', state[subcommand].id);
    fs.appendFileSync(process.env.TEST_PUSH_LOG, subcommand + ' ' + state[subcommand].platform + '\\n');
    break;
  default:
    process.exit(1);
}
fs.writeFileSync(statePath, JSON.stringify(state));
`,
    { mode: 0o755 },
  );
  const outputs = join(root, 'output');
  const log = join(root, 'push-log');
  const state = join(root, 'images.json');
  writeFileSync(state, '{}');
  writeFileSync(log, '');
  writeFileSync(outputs, '');
  const result = spawnSync('bash', [join(repoRoot, 'scripts/ci/publish-production-images.sh')], {
    encoding: 'utf8',
    env: {
      ...process.env,
      PATH: `${bin}:${process.env.PATH}`,
      ARTIFACT_DIR: root,
      IMAGE_NAME: ghcrRepository,
      GITHUB_SHA: releaseSha,
      GITHUB_OUTPUT: outputs,
      TEST_DOCKER_STATE: state,
      TEST_PUSH_LOG: log,
    },
  });
  return {
    result,
    pushes: readFileSync(log, 'utf8').trim().split('\n'),
    outputs: readFileSync(outputs, 'utf8'),
  };
}

test('veröffentlicht für beide Plattformen die geladenen App-, spaCy- und E5-Digests mit eindeutigen Tags', (t) => {
  const { result, pushes, outputs } = runPublishFixture(t);
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.deepEqual(pushes, [
    `${ghcrRepository}:${releaseSha} linux/arm64`,
    `${ghcrRepository}:spacy-3.8.15-pos1-${releaseSha} linux/arm64`,
    `${ghcrRepository}:e5-small-${releaseSha} linux/arm64`,
    `${ghcrRepository}:${releaseSha}-amd64 linux/amd64`,
    `${ghcrRepository}:spacy-3.8.15-pos1-${releaseSha}-amd64 linux/amd64`,
    `${ghcrRepository}:e5-small-${releaseSha}-amd64 linux/amd64`,
  ]);
  assert.equal(
    outputs,
    [
      'image_ref_arm64',
      'spacy_image_ref_arm64',
      'encoder_image_ref_arm64',
      'image_ref_amd64',
      'spacy_image_ref_amd64',
      'encoder_image_ref_amd64',
    ]
      .map((key, index) => `${key}=${ghcrRepository}@sha256:${String(index + 1).repeat(64)}\n`)
      .join(''),
  );
});

test('veröffentlichte ARM64-Artefakte können nicht dem amd64-Release beigemischt werden', (t) => {
  const { result, pushes, outputs } = runPublishFixture(t, { wrongPlatform: true });
  assert.equal(result.status, 1, result.stdout + result.stderr);
  assert.match(result.stderr, /erwartet linux\/amd64, gefunden linux\/arm64/);
  assert.equal(pushes.length, 3);
  assert.doesNotMatch(outputs, /_amd64=/);
});

const selectionScript = fileURLToPath(new URL('./resolve-deploy-targets.sh', import.meta.url));
const arm64 = {
  arch: 'arm64',
  environment: 'production',
  secret_suffix: '',
  smoke_host: 'arsnova.eu',
  disable_private_llm: false,
};
const amd64 = {
  arch: 'amd64',
  environment: 'production-amd64',
  secret_suffix: '_AMD64',
  smoke_host: 'arsnova.click',
  disable_private_llm: false,
};

for (const [value, expected] of [
  ['', [arm64]],
  ['arm64', [arm64]],
  ['amd64', [amd64]],
  ['arm64,amd64', [arm64, amd64]],
  ['amd64,arm64', [arm64, amd64]],
]) {
  test(`Deploy-Matrix für ${value || 'Standard'}`, () => {
    const result = spawnSync('bash', [selectionScript], {
      env: { ...process.env, DEPLOY_TARGETS: value, DEPLOY_LLM_DISABLED_TARGETS: '' },
      encoding: 'utf8',
    });
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.stdout, `targets=${JSON.stringify(expected)}\n`);
  });
}

test('ungültige oder mehrfache Ziele erzeugen keine Deploy-Matrix', () => {
  for (const value of ['all', 'arm64,arm64', 'arm64,amd64,', 'arm64\namd64']) {
    const result = spawnSync('bash', [selectionScript], {
      env: { ...process.env, DEPLOY_TARGETS: value, DEPLOY_LLM_DISABLED_TARGETS: '' },
      encoding: 'utf8',
    });
    assert.equal(result.status, 1, result.stdout);
    assert.equal(result.stdout, '');
    assert.match(result.stderr, /DEPLOY_TARGETS/);
  }
});

test('CI schaltet den privaten LLM-Zugriff nur für die gewählten Zielarchitekturen ab', () => {
  for (const [disabled, expected] of [
    ['arm64', [true, false]],
    ['amd64', [false, true]],
    ['arm64,amd64', [true, true]],
  ]) {
    const result = spawnSync('bash', [selectionScript], {
      env: { ...process.env, DEPLOY_TARGETS: 'arm64,amd64', DEPLOY_LLM_DISABLED_TARGETS: disabled },
      encoding: 'utf8',
    });
    assert.equal(result.status, 0, result.stderr);
    const targets = JSON.parse(result.stdout.slice('targets='.length));
    assert.deepEqual(
      targets.map((target) => target.disable_private_llm),
      expected,
    );
  }

  const invalid = spawnSync('bash', [selectionScript], {
    env: { ...process.env, DEPLOY_TARGETS: 'amd64', DEPLOY_LLM_DISABLED_TARGETS: 'all' },
    encoding: 'utf8',
  });
  assert.equal(invalid.status, 1);
  assert.match(invalid.stderr, /DEPLOY_LLM_DISABLED_TARGETS/);
  assert.equal(invalid.stdout, '');
});
