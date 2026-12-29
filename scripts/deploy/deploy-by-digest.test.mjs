import assert from 'node:assert/strict';
import {
  mkdtempSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
  appendFileSync,
  copyFileSync,
  chmodSync,
  existsSync,
  unlinkSync,
  readdirSync,
  rmSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import test from 'node:test';

const repoRoot = fileURLToPath(new URL('../..', import.meta.url));
const imageRefLib = join(repoRoot, 'scripts/deploy/lib-image-ref.sh');
const stateLib = join(repoRoot, 'scripts/deploy/lib-deploy-state.sh');
const archLib = join(repoRoot, 'scripts/deploy/lib-arch.sh');
const deployScript = join(repoRoot, 'scripts/deploy.sh');
const composeFile = join(repoRoot, 'docker-compose.prod.yml');
const ciWorkflow = join(repoRoot, '.github/workflows/ci.yml');
const deploymentGuide = join(repoRoot, 'docs/deployment-debian-root-server.md');

const VALID_DIGEST = `ghcr.io/kqc-real/arsnova.eu@sha256:${'ab'.repeat(32)}`;
const VALID_SHA = 'a'.repeat(40);

function bash(script, env = {}) {
  return spawnSync('bash', ['-c', script], {
    encoding: 'utf8',
    env: { ...process.env, ...env },
    cwd: repoRoot,
  });
}

function sourceCheck(expression, env = {}) {
  return bash(
    `set -euo pipefail
     source "${imageRefLib}"
     source "${stateLib}"
     source "${archLib}"
     ${expression}`,
    env,
  );
}

function readSnapshot(path) {
  const text = readFileSync(path, 'utf8');
  const image = text.match(/^IMAGE=(.+)$/m)?.[1] ?? '';
  const sha = text.match(/^SHA=(.+)$/m)?.[1] ?? '';
  return { image, sha };
}

function fileMode(path) {
  const result = spawnSync(
    'bash',
    ['-c', `stat -c '%a' "${path}" 2>/dev/null || stat -f '%Lp' "${path}"`],
    { encoding: 'utf8' },
  );
  return result.stdout.trim();
}

const RUNNER_IMAGE_A = `ghcr.io/kqc-real/arsnova.eu@sha256:${'11'.repeat(32)}`;
const RUNNER_IMAGE_B = `ghcr.io/kqc-real/arsnova.eu@sha256:${'22'.repeat(32)}`;
const RUNNER_IMAGE_C = `ghcr.io/kqc-real/arsnova.eu@sha256:${'33'.repeat(32)}`;
const RUNNER_IMAGE_D = `ghcr.io/kqc-real/arsnova.eu@sha256:${'44'.repeat(32)}`;
const RUNNER_SHA_A = '1'.repeat(40);
const RUNNER_SHA_B = '2'.repeat(40);
const RUNNER_SHA_C = '3'.repeat(40);
const RUNNER_SHA_D = '4'.repeat(40);

function writeRunnerSnapshot(stateDir, name, image, sha, spacy, encoder) {
  const sidecar = spacy ? `SPACY_IMAGE=${spacy}\n` : '';
  writeFileSync(
    join(stateDir, name),
    `IMAGE=${image}\nSHA=${sha}\n${sidecar}` + (encoder ? `ENCODER_IMAGE=${encoder}\n` : ''),
  );
}

function oldCompose(file) {
  const historical = spawnSync(
    'git',
    ['show', `e772d42aa4290549d234d9a42aa1aae10252f232:${file}`],
    { cwd: repoRoot, encoding: 'utf8' },
  );
  if (historical.status === 0) return historical.stdout;
  // Shallow worktrees can use the same pre-override Compose contract.
  return readFileSync(join(repoRoot, file), 'utf8').replace(
    /^\s*WORD_CLOUD_SEMANTIC_ENABLED:.*ARSNOVA_RELEASE_WORD_CLOUD_SEMANTIC_ENABLED.*\n/m,
    '\n',
  );
}

function runRunnerSelectionDeploy({
  mode,
  current,
  previous,
  known,
  candidate,
  activeImage,
  target,
  initialCheckoutSha = target.sha,
  missingVideos = false,
  probeOkImages = [],
  probeErrorImages = [],
  completeDeploy = false,
  failAppStart = false,
  redisMode = 'aof',
  redisPresent = true,
  redisRunning = true,
  redisVolumePresent = false,
  redisProbeValue = '1',
  redisTimeoutSeconds = 3,
  activeReplica = '',
  nlpEnabled = false,
  runningNlpEnabled = nlpEnabled,
  expectedPos = '',
  spacyImage = '',
  runningSpacy = '',
  failSpacyProbe = false,
  encoderEnabled = false,
  runningEncoderEnabled = encoderEnabled,
  encoderImage = '',
  runningEncoder = '',
  encoderUrl = '',
  failEncoderProbe = false,
  legacyE5Checkout = '',
  historyWriter,
  withoutPython = false,
  hostArch = 'arm64',
  requiredArch = '',
  appArch = hostArch,
  spacyArch = appArch,
  encoderArch = appArch,
  deployOverrides = {},
}) {
  const work = mkdtempSync(join(tmpdir(), `arsnova-runner-${mode}-`));
  const bin = join(work, 'mock-bin');
  const stateDir = join(work, '.deploy-state');
  const mockLog = join(work, 'mock-commands.log');
  const mockRedisAofState = join(work, '.mock-redis-aof-enabled');
  mkdirSync(bin, { recursive: true });
  mkdirSync(join(work, 'scripts', 'deploy'), { recursive: true });
  mkdirSync(stateDir, { mode: 0o700 });
  const productionCompose = join(work, 'docker-compose.prod.yml');
  copyFileSync(composeFile, productionCompose);
  writeMinimalProdEnv(work);
  if (historyWriter) {
    const dir = join(work, 'prisma/migrations/20261227090000_private_history_scope');
    mkdirSync(dir, { recursive: true });
    copyFileSync(
      join(repoRoot, 'prisma/migrations/20261227090000_private_history_scope/migration.sql'),
      join(dir, 'migration.sql'),
    );
  }
  if (legacyE5Checkout) {
    copyFileSync(productionCompose, join(work, 'modern-compose.yml'));
    writeFileSync(join(work, 'legacy-compose.yml'), oldCompose('docker-compose.prod.yml'));
    writeFileSync(
      join(work, 'docker-compose.prod.replicas.yml'),
      oldCompose('docker-compose.prod.replicas.yml'),
    );
    appendFileSync(
      join(work, '.env.production'),
      `WORD_CLOUD_SEMANTIC_ENABLED=${encoderEnabled}\nWORD_CLOUD_ENCODER_URL=${encoderUrl}\n`,
    );
  }
  if (withoutPython) {
    writeFileSync(
      join(work, 'without-python.sh'),
      `command() {
      if [[ "$*" == "-v python3" ]]; then return 1; fi
      builtin command "$@"
    }
`,
    );
  }
  if (expectedPos || encoderImage) {
    mkdirSync(join(work, 'deploy'));
    if (expectedPos) writeFileSync(join(work, 'deploy/spacy-it-model-id'), expectedPos + '\n');
    copyFileSync(
      join(repoRoot, 'deploy/text-analysis-readiness.mjs'),
      join(work, 'deploy/text-analysis-readiness.mjs'),
    );
  }
  const spacyState = join(work, 'spacy-image-id');
  if (runningSpacy) writeFileSync(spacyState, runningSpacy + '\n');
  const encoderState = join(work, 'encoder-image-id');
  if (runningEncoder) writeFileSync(encoderState, runningEncoder + '\n');
  if (current) {
    writeFileSync(join(work, '.env.arsnova-image'), `ARSNOVA_IMAGE=${current.image}\n`);
  }

  for (const name of [
    'lib-image-ref.sh',
    'lib-deploy-state.sh',
    'lib-arch.sh',
    'lib-operation-lock.sh',
    'lib-llm-policy.sh',
  ]) {
    copyFileSync(join(repoRoot, 'scripts', 'deploy', name), join(work, 'scripts', 'deploy', name));
  }
  copyFileSync(deployScript, join(work, 'scripts', 'deploy.sh'));
  if (missingVideos) {
    for (const script of ['videos.py', 'video_archive.py']) {
      copyFileSync(join(repoRoot, 'scripts', script), join(work, 'scripts', script));
    }
  }
  chmodSync(join(work, 'scripts', 'deploy.sh'), 0o755);

  if (current) {
    writeRunnerSnapshot(
      stateDir,
      'current.state',
      current.image,
      current.sha,
      current.spacy,
      current.encoder,
    );
  }
  if (previous) {
    writeRunnerSnapshot(
      stateDir,
      'previous.state',
      previous.image,
      previous.sha,
      previous.spacy,
      previous.encoder,
    );
  }
  if (known) {
    writeRunnerSnapshot(stateDir, 'wordcloud-purge-runner.state', known.image, known.sha);
  }
  if (candidate) {
    writeRunnerSnapshot(
      stateDir,
      'wordcloud-purge-runner-candidate.state',
      candidate.image,
      candidate.sha,
    );
  }

  writeFileSync(
    join(bin, 'git'),
    `#!/usr/bin/env bash
set -euo pipefail
printf 'GIT %s\\n' "$*" >>"$MOCK_LOG"
case "$1" in
  cat-file)
    if [[ "$3" == "$MOCK_HISTORY_LEGACY_SHA:prisma/migrations/20261227090000_private_history_scope/migration.sql" ]]; then
      exit 1
    fi
    exit 0
    ;;
  fetch) exit 0 ;;
  checkout)
    printf '%s\\n' "\${4:?checkout sha missing}" >"$MOCK_CHECKOUT_MARKER"
    if [[ -n "$MOCK_LEGACY_E5_CHECKOUT" ]]; then
      if [[ "$4" == "$MOCK_LEGACY_E5_CHECKOUT" ]]; then
        cp legacy-compose.yml docker-compose.prod.yml
      else
        cp modern-compose.yml docker-compose.prod.yml
      fi
    fi
    exit 0
    ;;
  rev-parse)
    if [[ -e "$MOCK_CHECKOUT_MARKER" ]]; then
      cat "$MOCK_CHECKOUT_MARKER"
    else
      printf '%s\\n' "$MOCK_INITIAL_CHECKOUT_SHA"
    fi
    ;;
  log) printf 'deadbeef runner selection test\\n' ;;
  *) exit 0 ;;
esac
`,
  );
  writeFileSync(
    join(bin, 'curl'),
    `#!/usr/bin/env bash
set -euo pipefail
printf 'CURL %s\\n' "$*" >>"$MOCK_LOG"
printf '<app-root></app-root>\\n'
`,
  );
  writeFileSync(
    join(bin, 'docker'),
    `#!/usr/bin/env bash
set -euo pipefail

contains_image() {
  local list="\${1:-}"
  local image="\${2:-}"
  [[ ",\${list}," == *",\${image},"* ]]
}

if [[ "$1" == "info" ]]; then
  printf '%s\\n' "$MOCK_HOST_ARCH"
  exit 0
fi

encoder_ref() {
  [[ -n "$1" && ( "$1" == "$MOCK_ENCODER_IMAGE" || "$1" == "$MOCK_PREVIOUS_ENCODER" ) ]]
}

if [[ "$1" == "pull" ]]; then
  kind=SPACY
  if encoder_ref "$2"; then kind=E5; fi
  printf '%s PULL %s\\n' "$kind" "$2" >>"$MOCK_LOG"
  exit 0
fi

if [[ "$1" == "create" ]]; then
  kind=SPACY
  if [[ "$*" == *arsnova-v3-release-wordcloud-encoder-* ]]; then kind=E5; fi
  printf '%s PIN %s\\n' "$kind" "\${!#}" >>"$MOCK_LOG"
  exit 0
fi

if [[ "$1" == "image" && "$2" == "inspect" ]]; then
  if [[ "$*" == *"{{.Architecture}}"* ]]; then
    if [[ "\${!#}" == "$MOCK_SPACY_IMAGE" || "\${!#}" == "$MOCK_PREVIOUS_SPACY" ]]; then
      printf '%s\\n' "$MOCK_SPACY_ARCH"
    elif encoder_ref "\${!#}"; then
      printf '%s\\n' "$MOCK_ENCODER_ARCH"
    else
      printf '%s\\n' "$MOCK_APP_ARCH"
    fi
    exit 0
  fi
  if [[ "$*" == *"{{.Id}}"* ]]; then
    ref="\${!#}"
    if [[ "$ref" == sha256:* ]]; then printf '%s\\n' "$ref"
    elif [[ "$ref" == "$MOCK_SPACY_IMAGE" || "$ref" == "$MOCK_PREVIOUS_SPACY" ]] || encoder_ref "$ref"; then
      printf '%s\\n' "\${ref##*@}"
    else printf 'sha256:runner-selection-test\\n'; fi
    exit 0
  fi
  if [[ "$*" == *"{{json .RepoDigests}}"* ]]; then
    printf '["%s"]\\n' "\${!#}"
    exit 0
  fi
  exit 1
fi

if [[ "$1" == "ps" ]]; then
  if [[ -n "$MOCK_ACTIVE_REPLICA" ]]; then
    printf '%s running\n' "$MOCK_ACTIVE_REPLICA"
  fi
  exit 0
fi

if [[ "$1" == "inspect" ]]; then
  if [[ "\${!#}" == arsnova-v3-spacy ]]; then
    [[ -f "$MOCK_SPACY_STATE" ]] || exit 1
    cat "$MOCK_SPACY_STATE"
    exit 0
  fi
  if [[ "\${!#}" == arsnova-v3-wordcloud-encoder ]]; then
    [[ -f "$MOCK_ENCODER_STATE" ]] || exit 1
    cat "$MOCK_ENCODER_STATE"
    exit 0
  fi
  if [[ "\${!#}" == arsnova-v3-release-* ]]; then exit 1; fi
  if [[ "\${!#}" == "arsnova-v3-redis" && "$*" == *"{{.State.Running}}"* ]]; then
    if [[ "\${MOCK_REDIS_PRESENT:-0}" != "1" ]]; then
      exit 1
    fi
    printf '%s\\n' "$MOCK_REDIS_RUNNING"
    exit 0
  fi
  if [[ "$*" == *".Config.Env"* ]]; then
    if [[ "$*" == *WORD_CLOUD_SEMANTIC_ENABLED* ]]; then
      if [[ "$MOCK_RUNNING_ENCODER_ENABLED" == true ]]; then printf true; fi
    elif [[ "$MOCK_RUNNING_NLP_ENABLED" == true ]]; then
      printf true
    fi
    exit 0
  fi
  if [[ "$*" == *"{{.Config.Image}}"* ]]; then
    printf '%s\\n' "$MOCK_ACTIVE_IMAGE"
    exit 0
  fi
  if [[ "$*" == *"{{.State.Running}}"* ]]; then
    printf 'false\\n'
    exit 0
  fi
  if [[ "$*" == *"{{.Image}}"* ]]; then
    printf 'sha256:runner-selection-test\\n'
    exit 0
  fi
  exit 1
fi

if [[ "$1" == "start" && "$2" == "arsnova-v3-redis" ]]; then
  printf 'REDIS START\\n' >>"$MOCK_LOG"
  exit 0
fi

if [[ "$1" == "volume" && "$2" == "ls" ]]; then
  printf 'REDIS VOLUME_LS\\n' >>"$MOCK_LOG"
  if [[ "\${MOCK_REDIS_VOLUME_PRESENT:-0}" == "1" ]]; then
    printf 'arsnovaeu_redis_data\\n'
  fi
  exit 0
fi

if [[ "$1" == "exec" ]]; then
  shift
  interactive=0
  if [[ "\${1:-}" == "-i" ]]; then
    interactive=1
    shift
  fi
  container="\${1:-}"
  shift || true
  if [[ "$container" == arsnova-v3-app && "$*" == *"--encoder-release "* ]]; then
    printf 'E5 LIVE PROBE %s\\n' "\${!#}" >>"$MOCK_LOG"
    exit 0
  fi
  if [[ "$container" == arsnova-v3-app && "\${!#}" == --spacy-de-single-word ]]; then
    printf 'SPACY SINGLE WORD\\n' >>"$MOCK_LOG"
    exit "\${MOCK_FAIL_SINGLE_WORD_PROBE:-0}"
  fi
  if [[ "$container" != "arsnova-v3-redis" || "\${1:-}" != "redis-cli" ]]; then
    exit 1
  fi
  shift
  if [[ "\${1:-}" == "--raw" ]]; then
    shift
  fi
  if [[ "$interactive" == "1" ]]; then
    cat >/dev/null
    printf 'REDIS AOF_PROBE\\n' >>"$MOCK_LOG"
    printf 'OK\\n1\\n0\\n'
    exit 0
  fi
  command="\${1:-}"
  case "$command" in
    PING)
      printf 'PONG\\n'
      ;;
    INFO)
      printf 'REDIS INFO\\n' >>"$MOCK_LOG"
      if [[ "$MOCK_REDIS_MODE" == "stuck" ]]; then
        aof_enabled=1
        aof_in_progress=1
        aof_scheduled=0
      elif [[ "$MOCK_REDIS_MODE" == "rdb" || "$MOCK_REDIS_MODE" == "config-fail" ]] &&
        [[ ! -e "$MOCK_REDIS_AOF_STATE" ]]; then
        aof_enabled=0
        aof_in_progress=0
        aof_scheduled=0
      else
        aof_enabled=1
        aof_in_progress=0
        aof_scheduled=0
      fi
      printf 'rdb_bgsave_in_progress:0\\r\\n'
      printf 'rdb_last_bgsave_status:ok\\r\\n'
      printf 'aof_enabled:%s\\r\\n' "$aof_enabled"
      printf 'aof_rewrite_in_progress:%s\\r\\n' "$aof_in_progress"
      printf 'aof_rewrite_scheduled:%s\\r\\n' "$aof_scheduled"
      printf 'aof_last_bgrewrite_status:ok\\r\\n'
      printf 'aof_last_write_status:ok\\r\\n'
      ;;
    BGSAVE)
      printf 'REDIS BGSAVE\\n' >>"$MOCK_LOG"
      printf 'Background saving started\\n'
      ;;
    CONFIG)
      printf 'REDIS CONFIG %s %s\\n' "\${3:-}" "\${4:-}" >>"$MOCK_LOG"
      if [[ "$MOCK_REDIS_MODE" == "config-fail" && "\${3:-}" == "appendonly" ]]; then
        exit 1
      fi
      if [[ "\${3:-}" == "appendonly" && "\${4:-}" == "yes" ]]; then
        : >"$MOCK_REDIS_AOF_STATE"
      fi
      printf 'OK\\n'
      ;;
    DBSIZE)
      printf '42\\n'
      ;;
    GET)
      printf '%s\\n' "$MOCK_REDIS_PROBE_VALUE"
      ;;
    *)
      exit 1
      ;;
  esac
  exit 0
fi

if [[ "$1" == "compose" ]]; then
  args="$*"
  if [[ "\${ARSNOVA_PILOT_OFFLINE:-false}" == true ]]; then
    [[ "$args" != *" pull "* ]] || exit 91
    if [[ "$args" == *" up "* || "$args" == *" run "* ]]; then
      [[ "$args" == *" --pull never "* ]] || exit 92
      args="\${args/ up --pull never / up }"
    fi
  fi
  if [[ -n "$MOCK_LEGACY_E5_CHECKOUT" && " $args " == *" config "* ]]; then
    exec "$MOCK_REAL_DOCKER" "$@"
  fi
  if [[ "$args" == *"config --format json"* ]]; then
    printf '{"services":{"app":{"image":"%s","environment":{"NLP_ENABLED":"%s","WORD_CLOUD_SEMANTIC_ENABLED":"%s","WORD_CLOUD_ENCODER_URL":"%s"}},"pdf-worker":{"image":"%s"}}}\\n' \
      "$ARSNOVA_IMAGE" "\${ARSNOVA_RELEASE_NLP_ENABLED:-$MOCK_NLP_ENABLED}" \
      "\${ARSNOVA_RELEASE_WORD_CLOUD_SEMANTIC_ENABLED:-$MOCK_ENCODER_ENABLED}" "$MOCK_ENCODER_URL" "$ARSNOVA_IMAGE"
    exit 0
  fi
  if [[ "$args" == *"config --quiet"* || "$args" == *" pull app pdf-worker"* ]]; then
    exit 0
  fi
  if [[ "$args" == *"prisma migrate deploy"* ]]; then
    printf 'MIGRATE %s\\n' "$ARSNOVA_IMAGE" >>"$MOCK_LOG"
    exit 0
  fi
  if [[ "$args" == *"app node /app/apps/backend/dist/runWordCloudCacheMigration.js"* ]]; then
    printf 'RUN %s\\n' "$ARSNOVA_IMAGE" >>"$MOCK_LOG"
    exit 0
  fi
  if [[ "$args" == *"app sh -eu -c"* && "$args" == *"runWordCloudCacheMigration.js"* ]]; then
    printf 'PROBE %s\\n' "$ARSNOVA_IMAGE" >>"$MOCK_LOG"
    if contains_image "\${MOCK_PROBE_ERROR_IMAGES:-}" "$ARSNOVA_IMAGE"; then
      exit 71
    fi
    if contains_image "\${MOCK_PROBE_OK_IMAGES:-}" "$ARSNOVA_IMAGE"; then
      exit 0
    fi
    exit 42
  fi
  if [[ "$args" == *" stop app"* ]]; then
    printf 'STOP %s\\n' "$ARSNOVA_IMAGE" >>"$MOCK_LOG"
    exit 0
  fi
  if [[ "$args" == *"runRetentionCleanup.js"* ]]; then
    printf 'RETENTION %s\\n' "$ARSNOVA_IMAGE" >>"$MOCK_LOG"
    if [[ "\${MOCK_COMPLETE_DEPLOY:-0}" == "1" ]]; then
      exit 0
    fi
    exit 73
  fi
  if [[ "$args" == *" up -d --wait postgres redis"* ]]; then
    printf 'INFRA %s\\n' "$ARSNOVA_IMAGE" >>"$MOCK_LOG"
    exit 0
  fi
  if [[ "$args" == *" stop spacy" ]]; then
    printf 'SPACY STOP\\n' >>"$MOCK_LOG"
    rm -f "$MOCK_SPACY_STATE"
    exit 0
  fi
  if [[ "$args" == *"--wait-timeout 180 spacy" ]]; then
    [[ "$args" == *"--no-deps --pull never --wait"* ]] || exit 2
    printf 'SPACY START %s\\n' "$SPACY_IMAGE" >>"$MOCK_LOG"
    printf '%s\\n' "\${SPACY_IMAGE##*@}" >"$MOCK_SPACY_STATE"
    exit 0
  fi
  if [[ "$args" == *"--spacy-it-pos "* ]]; then
    printf 'SPACY PROBE %s\\n' "\${!#}" >>"$MOCK_LOG"
    [[ "$MOCK_FAIL_SPACY_PROBE" != 1 ]]
    exit
  fi
  if [[ "$args" == *" stop wordcloud-encoder" ]]; then
    printf 'E5 STOP\\n' >>"$MOCK_LOG"
    rm -f "$MOCK_ENCODER_STATE"
    exit 0
  fi
  if [[ "$args" == *"--wait-timeout 180 wordcloud-encoder" ]]; then
    [[ "$args" == *"--no-deps --pull never --wait"* ]] || exit 2
    printf 'E5 START %s\\n' "$WORD_CLOUD_ENCODER_IMAGE" >>"$MOCK_LOG"
    printf '%s\\n' "\${WORD_CLOUD_ENCODER_IMAGE##*@}" >"$MOCK_ENCODER_STATE"
    exit 0
  fi
  if [[ "$args" == *"--encoder-release "* ]]; then
    printf 'E5 STARTUP PROBE %s\\n' "\${!#}" >>"$MOCK_LOG"
    [[ "$MOCK_FAIL_ENCODER_PROBE" != 1 ]]
    exit
  fi
  if [[ "$args" == *" up -d pdf-worker app"* ]]; then
    printf 'START %s\\n' "$ARSNOVA_IMAGE" >>"$MOCK_LOG"
    if [[ "\${MOCK_FAIL_APP_START:-0}" == "1" ]]; then
      exit 74
    fi
    exit 0
  fi
  if [[ "$args" == *" ps app --format json"* ]]; then
    printf '{"Health":"healthy"}\\n'
    exit 0
  fi
  exit 0
fi

exit 1
`,
  );
  for (const name of ['git', 'curl', 'docker']) {
    chmodSync(join(bin, name), 0o755);
  }

  const baseEnv = {
    ...process.env,
    PATH: `${bin}:${process.env.PATH}`,
    DEPLOY_DIR: work,
    DEPLOY_BRANCH: 'main',
    DEPLOY_IMAGE: mode === 'normal' ? target.image : '',
    DEPLOY_SHA: mode === 'normal' ? target.sha : '',
    DEPLOY_SPACY_IMAGE: spacyImage,
    DEPLOY_ENCODER_IMAGE: encoderImage,
    ARSNOVA_REQUIRED_DEPLOY_ARCH: requiredArch,
    MOCK_HOST_ARCH: hostArch,
    MOCK_APP_ARCH: appArch,
    MOCK_SPACY_ARCH: spacyArch,
    MOCK_ENCODER_ARCH: encoderArch,
    MOCK_NLP_ENABLED: String(nlpEnabled),
    MOCK_RUNNING_NLP_ENABLED: String(runningNlpEnabled),
    MOCK_SPACY_IMAGE: spacyImage,
    MOCK_PREVIOUS_SPACY: previous?.spacy ?? current?.spacy ?? '',
    MOCK_SPACY_STATE: spacyState,
    MOCK_FAIL_SPACY_PROBE: failSpacyProbe ? '1' : '0',
    MOCK_ENCODER_ENABLED: String(encoderEnabled),
    MOCK_RUNNING_ENCODER_ENABLED: String(runningEncoderEnabled),
    MOCK_ENCODER_URL: encoderUrl,
    MOCK_LEGACY_E5_CHECKOUT: legacyE5Checkout,
    MOCK_HISTORY_LEGACY_SHA: historyWriter === 'legacy' ? current.sha : '',
    MOCK_REAL_DOCKER: spawnSync('sh', ['-c', 'command -v docker'], {
      encoding: 'utf8',
    }).stdout.trim(),
    ...(withoutPython && { BASH_ENV: join(work, 'without-python.sh') }),
    MOCK_ENCODER_IMAGE: encoderImage,
    MOCK_PREVIOUS_ENCODER: previous?.encoder ?? current?.encoder ?? '',
    MOCK_ENCODER_STATE: encoderState,
    MOCK_FAIL_ENCODER_PROBE: failEncoderProbe ? '1' : '0',
    MOCK_ACTIVE_IMAGE: activeImage ?? '',
    MOCK_ACTIVE_REPLICA: activeReplica,
    MOCK_INITIAL_CHECKOUT_SHA: initialCheckoutSha,
    MOCK_CHECKOUT_MARKER: join(work, '.mock-checkout-complete'),
    MOCK_LOG: mockLog,
    MOCK_PROBE_OK_IMAGES: probeOkImages.join(','),
    MOCK_PROBE_ERROR_IMAGES: probeErrorImages.join(','),
    MOCK_COMPLETE_DEPLOY: completeDeploy ? '1' : '0',
    MOCK_FAIL_APP_START: failAppStart ? '1' : '0',
    MOCK_REDIS_MODE: redisMode,
    MOCK_REDIS_PRESENT: redisPresent ? '1' : '0',
    MOCK_REDIS_RUNNING: redisRunning ? 'true' : 'false',
    MOCK_REDIS_VOLUME_PRESENT: redisVolumePresent ? '1' : '0',
    MOCK_REDIS_PROBE_VALUE: redisProbeValue,
    MOCK_REDIS_AOF_STATE: mockRedisAofState,
    REDIS_AOF_MIGRATION_TIMEOUT_SECONDS: String(redisTimeoutSeconds),
  };
  const runDeploy = (nextMode = mode, envOverrides = {}) => {
    const args = [join(work, 'scripts', 'deploy.sh')];
    if (nextMode !== 'normal') args.push(`--${nextMode}`);
    return spawnSync('bash', args, {
      encoding: 'utf8',
      cwd: work,
      env: { ...baseEnv, ...envOverrides },
    });
  };
  const result = runDeploy(mode, deployOverrides);

  return {
    result,
    log: existsSync(mockLog) ? readFileSync(mockLog, 'utf8') : '',
    mockLog,
    runDeploy,
    stateDir,
    work,
  };
}

test('accepts canonical digest deploy image ref', () => {
  const result = sourceCheck(
    `require_canonical_deploy_image "${VALID_DIGEST}" || exit 1
     is_canonical_deploy_image "${VALID_DIGEST}" || exit 1`,
  );
  assert.equal(result.status, 0, result.stderr);
});

test('rejects invalid digest deploy image refs', () => {
  const cases = [
    '',
    'arsnova-eu:production',
    'ghcr.io/kqc-real/arsnova.eu:latest',
    'ghcr.io/kqc-real/arsnova.eu@sha256:deadbeef',
    `ghcr.io/other/arsnova.eu@sha256:${'ab'.repeat(32)}`,
    `ghcr.io/kqc-real/arsnova.eu@sha256:${'AB'.repeat(32)}`,
  ];

  for (const value of cases) {
    const result = sourceCheck(
      `require_canonical_deploy_image ${JSON.stringify(value)} "DEPLOY_IMAGE"`,
    );
    assert.notEqual(result.status, 0, `expected reject for ${value}`);
    assert.match(result.stderr, /DEPLOY_IMAGE|fehlt|ungültig/i);
  }
});

test('rejects invalid DEPLOY_SHA values', () => {
  const result = sourceCheck(`require_valid_deploy_sha "not-a-sha"`);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /DEPLOY_SHA|ungültig/i);
});

test('deploy.sh and helpers contain no build commands', () => {
  const files = [
    deployScript,
    imageRefLib,
    stateLib,
    archLib,
    join(repoRoot, 'scripts/prod-compose.sh'),
    join(repoRoot, 'scripts/deploy/checkout-deploy-sha.sh'),
  ];
  const forbidden = /\b(docker\s+build|docker\s+compose\s+build|compose\s+build)\b/;

  for (const file of files) {
    const executableLines = readFileSync(file, 'utf8')
      .split('\n')
      .filter((line) => {
        const trimmed = line.trim();
        return trimmed && !trimmed.startsWith('#');
      })
      .join('\n');
    assert.doesNotMatch(executableLines, forbidden, `${file} must not contain build commands`);
  }

  assert.match(readFileSync(deployScript, 'utf8'), /compose pull app pdf-worker/);
  assert.match(readFileSync(deployScript, 'utf8'), /--rollback/);
  assert.match(readFileSync(deployScript, 'utf8'), /--recover/);
});

test('normalize_docker_arch maps aarch64/x86_64 aliases', () => {
  const result = sourceCheck(`
    test "$(normalize_docker_arch aarch64)" = arm64
    test "$(normalize_docker_arch ARM64)" = arm64
    test "$(normalize_docker_arch x86_64)" = amd64
    test "$(normalize_docker_arch amd64)" = amd64
  `);
  assert.equal(result.status, 0, result.stderr);
});

test('architecture preflight accepts arm64 host + arm64 image', () => {
  const result = sourceCheck(`
    docker_host_architecture() { printf 'arm64\\n'; }
    image_architecture() { printf 'arm64\\n'; }
    require_image_compatible_with_host "${VALID_DIGEST}"
  `);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /Architektur-Preflight OK/);
});

function assertArchDiag(stderr, host, image, required = 'arm64') {
  assert.match(stderr, new RegExp(`Hostarchitektur:\\s*${host}`));
  assert.match(stderr, new RegExp(`Imagearchitektur:\\s*${image}`));
  assert.match(stderr, new RegExp(`erforderlich:\\s*${required}`));
  assert.match(stderr, /Abbruch vor Migration/);
}

test('architecture preflight rejects amd64 image on arm64 host (incident #229)', () => {
  const result = sourceCheck(`
    docker_host_architecture() { printf 'arm64\\n'; }
    image_architecture() { printf 'amd64\\n'; }
    require_image_compatible_with_host "${VALID_DIGEST}"
  `);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /Image-Architektur amd64/);
  assertArchDiag(result.stderr, 'arm64', 'amd64', 'arm64');
});

test('architecture preflight rejects empty or unknown architectures with full diag', () => {
  let result = sourceCheck(`
    docker_host_architecture() { printf '\\n'; }
    image_architecture() { printf 'arm64\\n'; }
    require_image_compatible_with_host "${VALID_DIGEST}"
  `);
  assert.notEqual(result.status, 0);
  assertArchDiag(result.stderr, '<leer>', 'arm64', '<leer>');

  result = sourceCheck(`
    docker_host_architecture() { printf 'arm64\\n'; }
    image_architecture() { printf '\\n'; }
    require_image_compatible_with_host "${VALID_DIGEST}"
  `);
  assert.notEqual(result.status, 0);
  assertArchDiag(result.stderr, 'arm64', '<leer>', 'arm64');

  result = sourceCheck(`
    docker_host_architecture() { printf 'arm64\\n'; }
    image_architecture() { printf 'riscv64\\n'; }
    require_image_compatible_with_host "${VALID_DIGEST}"
  `);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /unbekannt/i);
  assertArchDiag(result.stderr, 'arm64', 'riscv64', 'arm64');
});

test('architecture preflight accepts aarch64 host alias with arm64 image', () => {
  const result = sourceCheck(`
    docker_host_architecture() { printf 'aarch64\\n'; }
    image_architecture() { printf 'arm64\\n'; }
    require_image_compatible_with_host "${VALID_DIGEST}"
  `);
  assert.equal(result.status, 0, result.stderr);
});

test('deploy.sh runs arch preflight after pull and before compose up/run', () => {
  const text = readFileSync(deployScript, 'utf8');
  const pullIdx = text.indexOf('compose pull app pdf-worker');
  const archIdx = text.indexOf('require_image_compatible_with_host');
  const upIdx = text.indexOf('compose up -d --wait postgres redis');
  const migrateIdx = text.indexOf('compose run --rm --no-deps --entrypoint "" app');
  const rotateIdx = text.indexOf('rotate_deploy_state');
  const envIdx = text.indexOf('write_operator_image_env');

  assert.ok(pullIdx >= 0 && archIdx > pullIdx, 'preflight after pull');
  assert.ok(upIdx > archIdx, 'preflight before compose up');
  assert.ok(migrateIdx > upIdx, 'infra wait before migrate');
  assert.ok(migrateIdx > archIdx, 'preflight before migrate');
  assert.ok(rotateIdx > migrateIdx, 'state rotation after migrate');
  assert.ok(envIdx > archIdx, 'env write after preflight success path');
});

test('prisma migrate uses --no-deps so pdf-worker is not started as dependency', () => {
  const text = readFileSync(deployScript, 'utf8');
  const migrateLine = text.split('\n').find((line) => line.includes('prisma migrate deploy'));
  assert.ok(migrateLine, 'migrate command missing');
  assert.match(migrateLine, /compose run --rm --no-deps --entrypoint ""/);
  assert.doesNotMatch(
    migrateLine,
    /compose run --rm --entrypoint/,
    'migrate without --no-deps would start depends_on services',
  );

  // Compose-Vertrag: app depends_on pdf-worker — ohne --no-deps würde migrate ihn starten.
  const composeText = readFileSync(composeFile, 'utf8');
  assert.match(composeText, /pdf-worker:\s*\n\s*condition:\s*service_healthy/);
});

test('writer drain and all-cache purge gate retention and app startup', () => {
  const text = readFileSync(deployScript, 'utf8');
  const migrateIdx = text.indexOf('prisma migrate deploy');
  const stopIdx = text.indexOf('compose stop app');
  const cachePurgeIdx = text.indexOf(
    'app node /app/apps/backend/dist/runWordCloudCacheMigration.js',
  );
  const retentionIdx = text.indexOf('node /app/apps/backend/dist/runRetentionCleanup.js');
  const appStartIdx = text.indexOf('compose up -d pdf-worker app');

  assert.ok(stopIdx > migrateIdx, 'old writer must drain after compatible migrations');
  assert.ok(cachePurgeIdx > stopIdx, 'all-cache purge must run after writer drain');
  assert.ok(retentionIdx > cachePurgeIdx, 'retention must run after the all-cache purge');
  assert.ok(retentionIdx > migrateIdx, 'retention gate must run after migrations');
  assert.ok(appStartIdx > retentionIdx, 'traffic-capable app must start after retention gate');
  assert.match(text, /ACTIVE_APP_IMAGE=.*docker inspect/);
  assert.match(text, /PURGE_RUNNER_STATE_FILE/);
  assert.match(text, /WORD_CLOUD_PURGE_REQUIRE_DURABILITY=1/);
  assert.doesNotMatch(
    text,
    /npm run cleanup:retention/,
    'hardened production image has no npm; deploy must invoke node directly',
  );
});

function runnerEvents(log) {
  return log.split('\n').filter((line) => /^(MIGRATE|PROBE|STOP|RUN|RETENTION|START) /.test(line));
}

test('Deploy verlangt Topologie-Rollback vor Migration und Writer-Drain', () => {
  for (const activeReplica of ['arsnova-v3-app-b', 'arsnova-v3-app-c', 'arsnova-v3-yjs-relay']) {
    const scenario = runRunnerSelectionDeploy({
      mode: 'normal',
      target: { image: RUNNER_IMAGE_C, sha: RUNNER_SHA_C },
      activeReplica,
    });
    assert.equal(scenario.result.status, 1);
    assert.match(scenario.result.stderr, /scripts\/prod-replicas\.sh rollback/);
    assert.doesNotMatch(scenario.log, /^(?:INFRA|MIGRATE|STOP|RUN|RETENTION|START) /m);
  }
});

test('Produktionsprofile begrenzen den gemeinsamen Pool und verwenden denselben Digest', () => {
  const projectDir = mkdtempSync(join(tmpdir(), 'arsnova-prod-replica-contract-'));
  writeMinimalProdEnv(projectDir);
  for (const file of ['docker-compose.prod.yml', 'docker-compose.prod.replicas.yml']) {
    copyFileSync(join(repoRoot, file), join(projectDir, file));
  }
  const resolveServices = (files, profiles, pool) => {
    const result = spawnSync(
      'docker',
      [
        'compose',
        ...files.flatMap((file) => ['-f', file]),
        ...profiles.flatMap((profile) => ['--profile', profile]),
        'config',
        '--format',
        'json',
      ],
      {
        cwd: projectDir,
        env: {
          ...process.env,
          ARSNOVA_IMAGE: VALID_DIGEST,
          ARSNOVA_REPLICA_POOL_MAX: pool,
          COMPOSE_PROFILES: '',
        },
        encoding: 'utf8',
      },
    );
    assert.equal(result.status, 0, result.stderr);
    return JSON.parse(result.stdout).services;
  };
  const base = ['docker-compose.prod.yml'];
  const overlay = [...base, 'docker-compose.prod.replicas.yml'];
  const single = resolveServices(base, [], '30');
  assert.equal(single['app-b'], undefined);
  assert.equal(single['app-c'], undefined);
  assert.equal(single['yjs-relay'], undefined);
  assert.equal(single.app.entrypoint ?? undefined, undefined);
  assert.equal(single.app.environment.CONTACT_SMTP_PASSWORD, undefined);

  // App-only contact configuration is optional and not exposed to infrastructure services.
  writeFileSync(join(projectDir, '.env.contact.local'), 'CONTACT_SMTP_PASSWORD=test-only\n');

  for (const [profiles, pool, services] of [
    [['app-replicas'], '30', ['app', 'app-b']],
    [['app-replicas', 'app-third'], '20', ['app', 'app-b', 'app-c']],
  ]) {
    const cfg = resolveServices(overlay, profiles, pool);
    if (services.length === 2) assert.equal(cfg['app-c'], undefined);
    assert.equal(cfg['yjs-relay'].image, VALID_DIGEST);
    for (const name of ['postgres', 'redis', 'pdf-worker', 'yjs-relay']) {
      assert.equal(cfg[name].environment?.CONTACT_SMTP_PASSWORD, undefined);
    }
    for (const name of services) {
      const app = cfg[name];
      assert.equal(app.environment.CONTACT_SMTP_PASSWORD, 'test-only');
      assert.equal(app.image, VALID_DIGEST);
      assert.equal(app.environment.DATABASE_POOL_MAX, pool);
      assert.equal(app.environment.SESSION_STATUS_PUBSUB_ENABLED, 'true');
      assert.equal(app.environment.TRPC_WS_SHARED_LIMITS_ENABLED, 'true');
      assert.equal(app.environment.YJS_RELAY_MODE, 'external');
      assert.deepEqual(app.entrypoint, ['node', 'apps/backend/dist/index.js']);
      assert.ok(app.ports.every((port) => port.host_ip === '127.0.0.1'));
    }
    assert.equal(cfg['app-b'].restart, 'unless-stopped');
    assert.equal(cfg['yjs-relay'].restart, 'unless-stopped');
  }
});

test('Nginx-Pool-Renderer ordnet HTTP, tRPC-WebSocket und Yjs pro Modus zu', () => {
  for (const [mode, ports] of [
    ['single', [3000, 3001, 3002]],
    ['primary', [3000, 3001, 13202]],
    ['dual', [3000, 13100, 3001, 13101, 13202]],
    ['triple', [3000, 13100, 13300, 3001, 13101, 13301, 13202]],
  ]) {
    const result = spawnSync('bash', ['scripts/prod-replicas.sh', 'render', mode], {
      cwd: repoRoot,
      encoding: 'utf8',
    });
    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(
      [...result.stdout.matchAll(/server 127\.0\.0\.1:(\d+)/g)].map(([, port]) => Number(port)),
      ports,
    );
    assert.ok(result.stdout.includes(`return 200 "${mode}\\n"`));
  }
});

test('already-enabled Redis AOF is verified before infrastructure recreation', () => {
  const scenario = runRunnerSelectionDeploy({
    mode: 'normal',
    current: { image: RUNNER_IMAGE_A, sha: RUNNER_SHA_A },
    activeImage: RUNNER_IMAGE_A,
    target: { image: RUNNER_IMAGE_C, sha: RUNNER_SHA_C },
    probeOkImages: [RUNNER_IMAGE_C],
  });

  assert.equal(scenario.result.status, 73, scenario.result.stdout + scenario.result.stderr);
  const probeIdx = scenario.log.indexOf('REDIS AOF_PROBE');
  const infraIdx = scenario.log.indexOf(`INFRA ${RUNNER_IMAGE_C}`);
  assert.ok(probeIdx >= 0, 'durable restart probe missing');
  assert.ok(infraIdx > probeIdx, 'Redis must be AOF-verified before compose can recreate it');
  assert.doesNotMatch(scenario.log, /^REDIS BGSAVE$/m);
  assert.doesNotMatch(scenario.log, /^REDIS CONFIG appendonly yes$/m);
});

test('stopped existing Redis is started and verified before infrastructure recreation', () => {
  const scenario = runRunnerSelectionDeploy({
    mode: 'normal',
    current: { image: RUNNER_IMAGE_A, sha: RUNNER_SHA_A },
    activeImage: RUNNER_IMAGE_A,
    target: { image: RUNNER_IMAGE_C, sha: RUNNER_SHA_C },
    probeOkImages: [RUNNER_IMAGE_C],
    redisRunning: false,
  });

  assert.equal(scenario.result.status, 73, scenario.result.stdout + scenario.result.stderr);
  const startIdx = scenario.log.indexOf('REDIS START');
  const probeIdx = scenario.log.indexOf('REDIS AOF_PROBE');
  const infraIdx = scenario.log.indexOf(`INFRA ${RUNNER_IMAGE_C}`);
  assert.ok(startIdx >= 0, 'stopped Redis must be started with its existing configuration');
  assert.ok(probeIdx > startIdx, 'AOF verification must follow the existing container start');
  assert.ok(infraIdx > probeIdx, 'Compose recreation must follow the verified restart probe');
});

test('RDB-only Redis is snapshotted and converted live before infrastructure recreation', () => {
  const scenario = runRunnerSelectionDeploy({
    mode: 'normal',
    current: { image: RUNNER_IMAGE_A, sha: RUNNER_SHA_A },
    activeImage: RUNNER_IMAGE_A,
    target: { image: RUNNER_IMAGE_C, sha: RUNNER_SHA_C },
    probeOkImages: [RUNNER_IMAGE_C],
    redisMode: 'rdb',
  });

  assert.equal(scenario.result.status, 73, scenario.result.stdout + scenario.result.stderr);
  const backupIdx = scenario.log.indexOf('REDIS BGSAVE');
  const fsyncIdx = scenario.log.indexOf('REDIS CONFIG appendfsync everysec');
  const enableIdx = scenario.log.indexOf('REDIS CONFIG appendonly yes');
  const probeIdx = scenario.log.indexOf('REDIS AOF_PROBE');
  const infraIdx = scenario.log.indexOf(`INFRA ${RUNNER_IMAGE_C}`);
  assert.ok(backupIdx >= 0, 'fresh RDB backup missing');
  assert.ok(fsyncIdx > backupIdx, 'appendfsync must follow the completed RDB backup');
  assert.ok(enableIdx > fsyncIdx, 'live appendonly enable must follow appendfsync');
  assert.ok(probeIdx > enableIdx, 'AOF durability probe must follow the completed rewrite');
  assert.ok(infraIdx > probeIdx, 'container recreation must follow live AOF conversion');
  assert.match(scenario.result.stdout, /Redis-RDB→AOF-Live-Konvertierung erfolgreich/);
  assert.match(scenario.result.stdout, /DBSIZE vorher: 42, nachher: 42/);
});

test('Redis AOF conversion failure aborts before infrastructure recreation', () => {
  const scenario = runRunnerSelectionDeploy({
    mode: 'normal',
    current: { image: RUNNER_IMAGE_A, sha: RUNNER_SHA_A },
    activeImage: RUNNER_IMAGE_A,
    target: { image: RUNNER_IMAGE_C, sha: RUNNER_SHA_C },
    probeOkImages: [RUNNER_IMAGE_C],
    redisMode: 'config-fail',
  });

  assert.equal(scenario.result.status, 1, scenario.result.stdout + scenario.result.stderr);
  assert.match(scenario.result.stderr, /Redis-AOF konnte nicht live aktiviert werden/);
  assert.match(scenario.log, /^REDIS BGSAVE$/m);
  assert.doesNotMatch(scenario.log, /^(?:INFRA|MIGRATE|STOP|RUN|RETENTION|START) /m);
});

test('unfinished Redis AOF rewrite times out before infrastructure recreation', () => {
  const scenario = runRunnerSelectionDeploy({
    mode: 'normal',
    current: { image: RUNNER_IMAGE_A, sha: RUNNER_SHA_A },
    activeImage: RUNNER_IMAGE_A,
    target: { image: RUNNER_IMAGE_C, sha: RUNNER_SHA_C },
    probeOkImages: [RUNNER_IMAGE_C],
    redisMode: 'stuck',
    redisTimeoutSeconds: 1,
  });

  assert.equal(scenario.result.status, 1, scenario.result.stdout + scenario.result.stderr);
  assert.match(scenario.result.stderr, /Timeout beim Warten auf die Redis-AOF-Aktivierung/);
  assert.doesNotMatch(scenario.log, /^(?:INFRA|MIGRATE|STOP|RUN|RETENTION|START) /m);
});

test('missing Redis AOF restart probe aborts after infrastructure and before migration', () => {
  const scenario = runRunnerSelectionDeploy({
    mode: 'normal',
    current: { image: RUNNER_IMAGE_A, sha: RUNNER_SHA_A },
    activeImage: RUNNER_IMAGE_A,
    target: { image: RUNNER_IMAGE_C, sha: RUNNER_SHA_C },
    probeOkImages: [RUNNER_IMAGE_C],
    redisProbeValue: '',
  });

  assert.equal(scenario.result.status, 1, scenario.result.stdout + scenario.result.stderr);
  assert.match(scenario.result.stderr, /Redis-AOF-Neustartprobe fehlt/);
  assert.match(scenario.log, /^INFRA /m);
  assert.doesNotMatch(scenario.log, /^(?:MIGRATE|STOP|RUN|RETENTION|START) /m);
});

test('existing deploy without inspectable Redis fails closed before recreation', () => {
  const scenario = runRunnerSelectionDeploy({
    mode: 'normal',
    current: { image: RUNNER_IMAGE_A, sha: RUNNER_SHA_A },
    activeImage: RUNNER_IMAGE_A,
    target: { image: RUNNER_IMAGE_C, sha: RUNNER_SHA_C },
    probeOkImages: [RUNNER_IMAGE_C],
    redisPresent: false,
  });

  assert.equal(scenario.result.status, 1, scenario.result.stdout + scenario.result.stderr);
  assert.match(scenario.result.stderr, /Bestehendes Deployment ohne prüfbaren Redis-Container/);
  assert.doesNotMatch(scenario.log, /^(?:INFRA|MIGRATE|STOP|RUN|RETENTION|START) /m);
});

test('retained Compose Redis volume without a container fails closed instead of fresh-starting AOF', () => {
  const scenario = runRunnerSelectionDeploy({
    mode: 'normal',
    current: undefined,
    activeImage: undefined,
    target: { image: RUNNER_IMAGE_C, sha: RUNNER_SHA_C },
    probeOkImages: [RUNNER_IMAGE_C],
    redisPresent: false,
    redisVolumePresent: true,
  });

  assert.equal(scenario.result.status, 1, scenario.result.stdout + scenario.result.stderr);
  assert.match(scenario.result.stderr, /Compose-Redis-Datenvolume ist vorhanden/);
  assert.match(scenario.log, /^REDIS VOLUME_LS$/m);
  assert.doesNotMatch(scenario.log, /^(?:INFRA|MIGRATE|STOP|RUN|RETENTION|START) /m);
});

test('fresh install without Redis state, containers, or volumes may initialize AOF', () => {
  const scenario = runRunnerSelectionDeploy({
    mode: 'normal',
    current: undefined,
    activeImage: undefined,
    target: { image: RUNNER_IMAGE_C, sha: RUNNER_SHA_C },
    probeOkImages: [RUNNER_IMAGE_C],
    redisPresent: false,
  });

  assert.equal(scenario.result.status, 73, scenario.result.stdout + scenario.result.stderr);
  assert.match(scenario.result.stdout, /AOF startet als Fresh-Install/);
  assert.match(scenario.log, /^REDIS VOLUME_LS$/m);
  assert.match(scenario.log, new RegExp(`^INFRA ${RUNNER_IMAGE_C}$`, 'm'));
});

const POS_MODEL = 'it_arsnova_pos@1.0.0';
const SPACY_RELEASE = `ghcr.io/kqc-real/arsnova.eu@sha256:${'b'.repeat(64)}`;
const LEGACY_SPACY_ID = `sha256:${'a'.repeat(64)}`;

function runSpacyDeploy(overrides = {}) {
  return runRunnerSelectionDeploy({
    mode: 'normal',
    current: { image: RUNNER_IMAGE_A, sha: RUNNER_SHA_A },
    activeImage: RUNNER_IMAGE_A,
    target: { image: RUNNER_IMAGE_C, sha: RUNNER_SHA_C },
    probeOkImages: [RUNNER_IMAGE_A, RUNNER_IMAGE_C],
    completeDeploy: true,
    nlpEnabled: true,
    expectedPos: POS_MODEL,
    spacyImage: SPACY_RELEASE,
    runningSpacy: LEGACY_SPACY_ID,
    ...overrides,
  });
}

for (const arch of ['arm64', 'amd64']) {
  test(`Deploy, Rollback und Recover verwenden das passende Image-Paar auf ${arch}`, (t) => {
    const { result, log, mockLog, runDeploy, stateDir, work } = runSpacyDeploy({
      hostArch: arch,
      requiredArch: arch,
      current: { image: RUNNER_IMAGE_A, sha: RUNNER_SHA_A, spacy: RUNNER_IMAGE_D },
    });
    t.after(() => rmSync(work, { recursive: true, force: true }));
    assert.equal(result.status, 0, result.stdout + result.stderr);
    assert.ok(log.indexOf(`SPACY PULL ${SPACY_RELEASE}`) < log.indexOf('STOP '));
    assert.match(log, /^SPACY PROBE .*\nSTART /m);
    assert.deepEqual(readSnapshot(join(stateDir, 'current.state')), {
      image: RUNNER_IMAGE_C,
      sha: RUNNER_SHA_C,
    });
    assert.ok(
      readFileSync(join(stateDir, 'current.state'), 'utf8').includes(
        `SPACY_IMAGE=${SPACY_RELEASE}`,
      ),
    );
    assert.ok(
      readFileSync(join(stateDir, 'previous.state'), 'utf8').includes(
        `SPACY_IMAGE=${RUNNER_IMAGE_D}`,
      ),
    );

    const recover = runDeploy('recover', { ARSNOVA_REQUIRED_DEPLOY_ARCH: '' });
    assert.equal(recover.status, 0, recover.stdout + recover.stderr);
    assert.ok(
      readFileSync(join(stateDir, 'current.state'), 'utf8').includes(
        `SPACY_IMAGE=${SPACY_RELEASE}`,
      ),
    );

    const rollback = runDeploy('rollback');
    assert.equal(rollback.status, 0, rollback.stdout + rollback.stderr);
    assert.ok(readFileSync(mockLog, 'utf8').includes(`SPACY START ${RUNNER_IMAGE_D}`));
    assert.deepEqual(readSnapshot(join(stateDir, 'current.state')), {
      image: RUNNER_IMAGE_A,
      sha: RUNNER_SHA_A,
    });
    assert.ok(
      readFileSync(join(stateDir, 'current.state'), 'utf8').includes(
        `SPACY_IMAGE=${RUNNER_IMAGE_D}`,
      ),
    );
  });
}

test('erster NLP-Rollout übernimmt und hält die laufende Legacy-spaCy-ID', () => {
  const { result, log, stateDir } = runSpacyDeploy();
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.ok(log.includes(`SPACY PIN ${LEGACY_SPACY_ID}`));
  assert.ok(
    readFileSync(join(stateDir, 'previous.state'), 'utf8').includes(
      `SPACY_IMAGE=${LEGACY_SPACY_ID}`,
    ),
  );
});

test('amd64-Host lehnt ARM64-Images und eine falsch adressierte CI-Auswahl ab', () => {
  for (const overrides of [
    { appArch: 'arm64' },
    { spacyArch: 'arm64' },
    { requiredArch: 'arm64' },
  ]) {
    const { result, log, stateDir } = runSpacyDeploy({
      hostArch: 'amd64',
      requiredArch: 'amd64',
      ...overrides,
    });
    assert.equal(result.status, 1, result.stdout + result.stderr);
    assert.match(result.stderr, /Abbruch vor Migration/);
    assert.doesNotMatch(log, /^(INFRA|MIGRATE|STOP|START|SPACY START) /m);
    assert.deepEqual(readSnapshot(join(stateDir, 'current.state')), {
      image: RUNNER_IMAGE_A,
      sha: RUNNER_SHA_A,
    });
  }
});

test('NLP deploy fails before mutation if the spaCy digest is missing', () => {
  const { result, log } = runSpacyDeploy({ spacyImage: '' });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /DEPLOY_SPACY_IMAGE fehlt/);
  assert.doesNotMatch(log, /^(INFRA|MIGRATE|STOP|START) /m);
});

test('a failed model probe blocks app startup and keeps the legacy spaCy snapshot', () => {
  const { result, log, stateDir } = runSpacyDeploy({ failSpacyProbe: true });
  assert.equal(result.status, 1, result.stdout + result.stderr);
  assert.match(log, /^SPACY PROBE /m);
  assert.doesNotMatch(log, /^START /m);
  assert.ok(
    readFileSync(join(stateDir, 'current.state'), 'utf8').includes(
      `SPACY_IMAGE=${LEGACY_SPACY_ID}`,
    ),
  );
});

test('rollback restores the recorded legacy spaCy digest before restarting the prior app', () => {
  const { result, log, stateDir } = runSpacyDeploy({
    mode: 'rollback',
    previous: { image: RUNNER_IMAGE_A, sha: RUNNER_SHA_A, spacy: LEGACY_SPACY_ID },
    current: { image: RUNNER_IMAGE_C, sha: RUNNER_SHA_C, spacy: SPACY_RELEASE },
    activeImage: RUNNER_IMAGE_C,
  });
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.match(
    log,
    new RegExp(`SPACY START ${LEGACY_SPACY_ID}\nSPACY PROBE .*\nSTART ${RUNNER_IMAGE_A}`),
  );
  assert.match(log, /^SPACY PROBE /m);
  assert.ok(
    readFileSync(join(stateDir, 'current.state'), 'utf8').includes(
      `SPACY_IMAGE=${LEGACY_SPACY_ID}`,
    ),
  );
});

test('Legacy-Snapshot bleibt ohne NLP, wenn die App einen vorhandenen spaCy-Container nicht nutzte', (t) => {
  const { result, log, stateDir, work } = runSpacyDeploy({ runningNlpEnabled: false });
  t.after(() => rmSync(work, { recursive: true, force: true }));
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.doesNotMatch(log, /^SPACY PIN /m);
  assert.match(readFileSync(join(stateDir, 'previous.state'), 'utf8'), /^SPACY_IMAGE=absent$/m);
});

test('manuell deaktiviertes NLP bleibt beim Recover nach einem späteren CI-Rollout deaktiviert', (t) => {
  const { result, log, runDeploy, mockLog, stateDir, work } = runSpacyDeploy({
    current: { image: RUNNER_IMAGE_A, sha: RUNNER_SHA_A, spacy: RUNNER_IMAGE_D },
    nlpEnabled: false,
    runningNlpEnabled: true,
    probeOkImages: [RUNNER_IMAGE_A, RUNNER_IMAGE_B, RUNNER_IMAGE_C],
  });
  t.after(() => rmSync(work, { recursive: true, force: true }));
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.match(log, /^SPACY STOP$/m);
  const currentFile = join(stateDir, 'current.state');
  assert.match(readFileSync(currentFile, 'utf8'), /^SPACY_IMAGE=absent$/m);
  const operatorEnv = join(work, '.env.arsnova-image');
  assert.match(readFileSync(operatorEnv, 'utf8'), /^ARSNOVA_RELEASE_NLP_ENABLED=false$/m);

  writeFileSync(join(work, '.mock-checkout-complete'), RUNNER_SHA_B + '\n');
  const failed = runDeploy('normal', {
    DEPLOY_IMAGE: RUNNER_IMAGE_B,
    DEPLOY_SHA: RUNNER_SHA_B,
    DEPLOY_REQUIRE_SPACY: 'true',
    MOCK_INITIAL_CHECKOUT_SHA: RUNNER_SHA_B,
    MOCK_ACTIVE_IMAGE: RUNNER_IMAGE_C,
    MOCK_RUNNING_NLP_ENABLED: 'false',
    MOCK_FAIL_SINGLE_WORD_PROBE: '1',
  });
  assert.equal(failed.status, 1, failed.stdout + failed.stderr);
  assert.match(readFileSync(mockLog, 'utf8'), /^SPACY SINGLE WORD$/m);

  const preRecoverLog = readFileSync(mockLog, 'utf8');
  const recover = runDeploy('recover', {
    MOCK_ACTIVE_IMAGE: RUNNER_IMAGE_B,
    MOCK_NLP_ENABLED: 'true',
  });
  assert.equal(recover.status, 0, recover.stdout + recover.stderr);
  assert.deepEqual(readSnapshot(currentFile), { image: RUNNER_IMAGE_C, sha: RUNNER_SHA_C });
  assert.match(readFileSync(currentFile, 'utf8'), /^SPACY_IMAGE=absent$/m);
  assert.match(readFileSync(operatorEnv, 'utf8'), /^ARSNOVA_RELEASE_NLP_ENABLED=false$/m);
  const recoveryLog = readFileSync(mockLog, 'utf8').slice(preRecoverLog.length);
  assert.match(recoveryLog, /^SPACY STOP$/m);
});

for (const arch of ['amd64', 'arm64']) {
  test(`CI aktiviert spaCy auf ${arch} bei lokaler Einstellung false und Rollback stellt den Altstand wieder her`, (t) => {
    const {
      result: failed,
      log,
      runDeploy,
      mockLog,
      stateDir,
      work,
    } = runSpacyDeploy({
      hostArch: arch,
      requiredArch: arch,
      nlpEnabled: false,
      runningSpacy: '',
      mode: 'normal',
      deployOverrides: { DEPLOY_REQUIRE_SPACY: 'true', MOCK_FAIL_SINGLE_WORD_PROBE: '1' },
    });
    t.after(() => rmSync(work, { recursive: true, force: true }));
    const currentFile = join(stateDir, 'current.state');
    const operatorEnv = join(work, '.env.arsnova-image');
    assert.equal(failed.status, 1, failed.stdout + failed.stderr);
    assert.match(log, /^SPACY SINGLE WORD$/m);
    assert.deepEqual(readSnapshot(currentFile), { image: RUNNER_IMAGE_A, sha: RUNNER_SHA_A });
    assert.doesNotMatch(readFileSync(operatorEnv, 'utf8'), /ARSNOVA_RELEASE_NLP_ENABLED=/);

    const release = runDeploy('normal', { DEPLOY_REQUIRE_SPACY: 'true' });
    assert.equal(release.status, 0, release.stdout + release.stderr);
    assert.match(readFileSync(mockLog, 'utf8'), /^SPACY SINGLE WORD$/m);
    assert.match(readFileSync(operatorEnv, 'utf8'), /^ARSNOVA_RELEASE_NLP_ENABLED=true$/m);
    assert.match(readFileSync(join(stateDir, 'previous.state'), 'utf8'), /^SPACY_IMAGE=absent$/m);

    const rollback = runDeploy('rollback');
    assert.equal(rollback.status, 0, rollback.stdout + rollback.stderr);
    assert.match(readFileSync(mockLog, 'utf8'), /^SPACY STOP$/m);
    assert.match(readFileSync(operatorEnv, 'utf8'), /^ARSNOVA_RELEASE_NLP_ENABLED=false$/m);
  });
}

const ENCODER_RELEASE = `ghcr.io/kqc-real/arsnova.eu@sha256:${'ee'.repeat(32)}`;
const LEGACY_ENCODER_ID = `sha256:${'ab'.repeat(32)}`;

function assertLegacyEncoderSettings(work, expected) {
  const env = { ...process.env };
  delete env.ARSNOVA_RELEASE_WORD_CLOUD_SEMANTIC_ENABLED;
  delete env.WORD_CLOUD_SEMANTIC_ENABLED;
  const config = spawnSync(
    'docker',
    [
      'compose',
      '--env-file',
      '.env.production',
      '--env-file',
      '.env.arsnova-image',
      '-f',
      'docker-compose.prod.yml',
      '-f',
      'docker-compose.prod.replicas.yml',
      '--profile',
      'app-replicas',
      '--profile',
      'app-third',
      'config',
      '--format',
      'json',
    ],
    { cwd: work, env, encoding: 'utf8' },
  );
  assert.equal(config.status, 0, config.stderr);
  const { services } = JSON.parse(config.stdout);
  for (const app of ['app', 'app-b', 'app-c']) {
    assert.equal(services[app].environment.WORD_CLOUD_SEMANTIC_ENABLED, expected, app);
  }
}

test('lokale AMD64-Rücknahme ohne Git- oder Registry-Zugriff', (t) => {
  const local = {
    ARSNOVA_PILOT_OFFLINE: 'true',
    DEPLOY_TARGETS: 'amd64',
    DEPLOY_HOST: 'arsnova.click',
    DEPLOY_ENVIRONMENT: 'production-amd64',
    DEPLOY_SMOKE_URL: 'https://arsnova.click',
  };
  const { result, log, work, runDeploy } = runSpacyDeploy({
    mode: 'rollback',
    hostArch: 'amd64',
    requiredArch: 'amd64',
    deployOverrides: local,
    previous: {
      image: RUNNER_IMAGE_A,
      sha: RUNNER_SHA_A,
      spacy: SPACY_RELEASE,
      encoder: ENCODER_RELEASE,
    },
    current: {
      image: RUNNER_IMAGE_C,
      sha: RUNNER_SHA_C,
      spacy: SPACY_RELEASE,
      encoder: ENCODER_RELEASE,
    },
    encoderImage: ENCODER_RELEASE,
    encoderEnabled: true,
    runningEncoder: ENCODER_RELEASE,
    activeImage: RUNNER_IMAGE_C,
  });
  t.after(() => rmSync(work, { recursive: true, force: true }));
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.match(log, new RegExp('^START ' + RUNNER_IMAGE_A + '$', 'm'));
  assert.doesNotMatch(log, /^GIT fetch /m);
  assert.doesNotMatch(log, / PULL /);
  assert.notEqual(runDeploy('rollback', { ...local, DEPLOY_TARGETS: 'amd64,arm64' }).status, 0);
});

function runEncoderDeploy(overrides = {}) {
  return runSpacyDeploy({
    nlpEnabled: false,
    encoderImage: ENCODER_RELEASE,
    deployOverrides: { DEPLOY_REQUIRE_ENCODER: 'true' },
    ...overrides,
  });
}

for (const arch of ['amd64', 'arm64']) {
  test(`CI aktiviert den geprüften E5-Digest auf ${arch} und erhält das Rollback-Ziel`, (t) => {
    const disablePrivateLlm = String(arch === 'amd64');
    const { result, log, mockLog, runDeploy, stateDir, work } = runEncoderDeploy({
      hostArch: arch,
      requiredArch: arch,
      encoderEnabled: false,
      runningEncoderEnabled: true,
      runningEncoder: LEGACY_ENCODER_ID,
      legacyE5Checkout: RUNNER_SHA_A,
      deployOverrides: {
        DEPLOY_REQUIRE_ENCODER: 'true',
        DEPLOY_DISABLE_PRIVATE_LLM: disablePrivateLlm,
      },
    });
    t.after(() => rmSync(work, { recursive: true, force: true }));
    assert.equal(result.status, 0, result.stdout + result.stderr);
    assert.ok(log.indexOf(`E5 PULL ${ENCODER_RELEASE}`) < log.indexOf('STOP '));
    assert.ok(log.includes(`E5 PIN ${LEGACY_ENCODER_ID}`));
    assert.ok(log.includes(`E5 STARTUP PROBE ${disablePrivateLlm}\nSTART ${RUNNER_IMAGE_C}`));
    assert.ok(log.includes(`E5 LIVE PROBE ${disablePrivateLlm}`));
    const operatorEnv = join(work, '.env.arsnova-image');
    assert.match(
      readFileSync(operatorEnv, 'utf8'),
      /^ARSNOVA_RELEASE_WORD_CLOUD_SEMANTIC_ENABLED=true$/m,
    );
    assert.ok(
      readFileSync(operatorEnv, 'utf8').includes(`WORD_CLOUD_ENCODER_IMAGE=${ENCODER_RELEASE}`),
    );
    assert.ok(
      readFileSync(join(stateDir, 'previous.state'), 'utf8').includes(
        `ENCODER_IMAGE=${LEGACY_ENCODER_ID}`,
      ),
    );

    const recover = runDeploy('recover');
    assert.equal(recover.status, 0, recover.stdout + recover.stderr);
    assert.ok(
      readFileSync(join(stateDir, 'current.state'), 'utf8').includes(
        `ENCODER_IMAGE=${ENCODER_RELEASE}`,
      ),
    );

    const rollback = runDeploy('rollback');
    assert.equal(rollback.status, 0, rollback.stdout + rollback.stderr);
    assertLegacyEncoderSettings(work, 'true');
    assert.ok(readFileSync(mockLog, 'utf8').includes(`E5 START ${LEGACY_ENCODER_ID}`));
    assert.ok(
      readFileSync(join(stateDir, 'current.state'), 'utf8').includes(
        `ENCODER_IMAGE=${LEGACY_ENCODER_ID}`,
      ),
    );
  });
}

test('Rollback zum Stand ohne E5 stoppt den Encoder und deaktiviert die Gruppierung', (t) => {
  const { result, runDeploy, mockLog, stateDir, work } = runEncoderDeploy({
    encoderEnabled: true,
    runningEncoderEnabled: false,
    legacyE5Checkout: RUNNER_SHA_A,
    withoutPython: true,
  });
  t.after(() => rmSync(work, { recursive: true, force: true }));
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.match(readFileSync(join(stateDir, 'previous.state'), 'utf8'), /^ENCODER_IMAGE=absent$/m);
  const rollback = runDeploy('rollback');
  assert.equal(rollback.status, 0, rollback.stdout + rollback.stderr);
  assertLegacyEncoderSettings(work, 'false');
  assert.match(readFileSync(mockLog, 'utf8'), /^E5 STOP$/m);
  assert.match(
    readFileSync(join(work, '.env.arsnova-image'), 'utf8'),
    /^ARSNOVA_RELEASE_WORD_CLOUD_SEMANTIC_ENABLED=false$/m,
  );
});

test('ungültiger E5-Digest, falsche Architektur und externer Encoder stoppen den Release vor dem Containerwechsel', (t) => {
  for (const [overrides, error] of [
    [{ encoderImage: '' }, /DEPLOY_ENCODER_IMAGE fehlt/],
    [
      { hostArch: 'amd64', encoderArch: 'arm64' },
      /Image-Architektur arm64.*Docker-Hostarchitektur amd64/,
    ],
    [{ encoderUrl: 'http://10.0.0.50:8790/embed' }, /lokalen Socket/],
    [
      {
        encoderUrl: 'http://10.0.0.50:8790/embed',
        legacyE5Checkout: RUNNER_SHA_A,
        withoutPython: true,
      },
      /lokalen Socket/,
    ],
  ]) {
    const { result, log, work } = runEncoderDeploy(overrides);
    t.after(() => rmSync(work, { recursive: true, force: true }));
    assert.equal(result.status, 1, result.stdout + result.stderr);
    assert.match(result.stderr, error);
    assert.doesNotMatch(log, /^(INFRA|MIGRATE|STOP|START|E5 START) /m);
  }
});

test('fehlgeschlagene E5-Socket-Probe hält den neuen App-Writer zurück', (t) => {
  const { result, log, runDeploy, stateDir, work } = runEncoderDeploy({
    failEncoderProbe: true,
    runningEncoderEnabled: true,
    runningEncoder: LEGACY_ENCODER_ID,
    legacyE5Checkout: RUNNER_SHA_A,
  });
  t.after(() => rmSync(work, { recursive: true, force: true }));
  assert.equal(result.status, 1, result.stdout + result.stderr);
  assert.match(log, /^E5 STARTUP PROBE /m);
  assert.doesNotMatch(log, /^START /m);
  assert.equal(readSnapshot(join(stateDir, 'current.state')).image, RUNNER_IMAGE_A);
  const recover = runDeploy('recover', { MOCK_FAIL_ENCODER_PROBE: '0' });
  assert.equal(recover.status, 0, recover.stdout + recover.stderr);
  assertLegacyEncoderSettings(work, 'true');
});

test('CI hands the tested spaCy and E5 artifact digests to the same SSH release as the app', () => {
  const yaml = readFileSync(ciWorkflow, 'utf8');
  const spaCyVersion = readFileSync(join(repoRoot, 'deploy/spacy-it-model-id'), 'utf8').trim();
  assert.match(
    readFileSync(join(repoRoot, 'docker/spacy/server.py'), 'utf8'),
    new RegExp(`"it": "${spaCyVersion}"`),
  );
  assert.match(yaml, /context: docker\/spacy/);
  assert.match(yaml, /context: docker\/wordcloud-encoder/);
  assert.match(yaml, /image-ref: arsnova-spacy:3\.8\.15-pos1/);
  assert.match(yaml, /image-ref: arsnova-wordcloud-encoder:e5-small/);
  for (const arch of ['arm64', 'amd64']) {
    for (const sidecar of ['spacy', 'encoder']) {
      const output = `${sidecar}_image_ref_${arch}`;
      assert.ok(yaml.includes(`${output}: \${{ steps.push_ghcr.outputs.${output} }}`));
    }
  }
  for (const [env, output] of [
    ['DEPLOY_IMAGE', 'image_ref'],
    ['DEPLOY_SPACY_IMAGE', 'spacy_image_ref'],
    ['DEPLOY_ENCODER_IMAGE', 'encoder_image_ref'],
  ]) {
    assert.ok(
      yaml.includes(
        `${env}: \${{ needs.publish-image.outputs[format('${output}_{0}', matrix.target.arch)] }}`,
      ),
    );
  }
  assert.match(
    yaml,
    /envs: DEPLOY_DIR,DEPLOY_BRANCH,DEPLOY_SHA,DEPLOY_IMAGE,DEPLOY_SPACY_IMAGE,DEPLOY_ENCODER_IMAGE,DEPLOY_SMOKE_URL,ARSNOVA_REQUIRED_DEPLOY_ARCH/,
  );
  assert.ok(yaml.includes('ARSNOVA_REQUIRED_DEPLOY_ARCH: ${{ matrix.target.arch }}'));
  assert.ok(yaml.includes('group: deploy-main-${{ matrix.target.arch }}'));
  assert.match(
    readFileSync(join(repoRoot, 'scripts/deploy/release.sh'), 'utf8'),
    /DEPLOY_REQUIRE_SPACY=true DEPLOY_REQUIRE_ENCODER=true bash "\$root\/scripts\/deploy\.sh"/,
  );
});

test('CI zeigt das öffentliche Smoke-Ergebnis nach dem SSH-Release für denselben Versuch', () => {
  const yaml = readFileSync(ciWorkflow, 'utf8');
  const stepIndex = yaml.indexOf('- name: Öffentlicher Smoke-Test');
  assert.ok(stepIndex > yaml.indexOf('bash -c "$release_runner"'));
  const deployStep = yaml.slice(yaml.indexOf('- name: Deploy via SSH'), stepIndex);
  const smokeStep = yaml.slice(stepIndex);
  assert.match(deployStep, /id: release/);
  assert.match(deployStep, /envs: [^\n]+,DEPLOY_RUN_KEY/);
  assert.match(smokeStep, /steps\.release\.outcome == 'success'/);
  assert.match(smokeStep, /!cancelled\(\).*steps\.release\.outcome == 'failure'/);
  assert.match(smokeStep, /envs: DEPLOY_DIR,DEPLOY_SHA,DEPLOY_RUN_KEY/);
  assert.match(smokeStep, /git show "\$DEPLOY_SHA:scripts\/deploy\/report-public-smoke\.sh"/);
  assert.ok(yaml.includes('DEPLOY_RUN_KEY: ${{ github.run_id }}-${{ github.run_attempt }}'));
});

test('Historienrotation wartet auf den Alt-Writer, kompatible Folgeversionen migrieren vor dem Stopp', () => {
  for (const historyWriter of ['legacy', 'compatible']) {
    const scenario = runRunnerSelectionDeploy({
      mode: 'normal',
      historyWriter,
      current: { image: RUNNER_IMAGE_A, sha: RUNNER_SHA_A },
      activeImage: RUNNER_IMAGE_A,
      target: { image: RUNNER_IMAGE_C, sha: RUNNER_SHA_C },
      probeOkImages: [RUNNER_IMAGE_C],
      completeDeploy: true,
    });
    assert.equal(scenario.result.status, 0, scenario.result.stdout + scenario.result.stderr);
    const steps = runnerEvents(scenario.log).map((event) => event.split(' ')[0]);
    assert.deepEqual(steps, [
      'PROBE',
      ...(historyWriter === 'legacy' ? ['PROBE', 'STOP', 'MIGRATE'] : ['MIGRATE', 'PROBE', 'STOP']),
      'RUN',
      'RETENTION',
      'RUN',
      'START',
    ]);
  }
});

test('normal first rollout uses the generation-aware target runner', () => {
  const scenario = runRunnerSelectionDeploy({
    mode: 'normal',
    current: { image: RUNNER_IMAGE_A, sha: RUNNER_SHA_A },
    activeImage: RUNNER_IMAGE_A,
    target: { image: RUNNER_IMAGE_C, sha: RUNNER_SHA_C },
    probeOkImages: [RUNNER_IMAGE_C],
  });

  assert.equal(scenario.result.status, 73, scenario.result.stdout + scenario.result.stderr);
  assert.deepEqual(runnerEvents(scenario.log), [
    `PROBE ${RUNNER_IMAGE_C}`,
    `MIGRATE ${RUNNER_IMAGE_C}`,
    `PROBE ${RUNNER_IMAGE_C}`,
    `STOP ${RUNNER_IMAGE_C}`,
    `RUN ${RUNNER_IMAGE_C}`,
    `RETENTION ${RUNNER_IMAGE_C}`,
  ]);
  assert.deepEqual(readSnapshot(join(scenario.stateDir, 'wordcloud-purge-runner.state')), {
    image: RUNNER_IMAGE_C,
    sha: RUNNER_SHA_C,
  });
  assert.equal(
    existsSync(join(scenario.stateDir, 'wordcloud-purge-runner-candidate.state')),
    false,
    'target must not become a candidate before retention reaches app start',
  );
  assert.match(scenario.log, new RegExp(`GIT checkout --detach --force ${RUNNER_SHA_C}`));
});

test('normal deploy repeats the purge after retention and clears candidate only after commit', () => {
  const scenario = runRunnerSelectionDeploy({
    mode: 'normal',
    current: { image: RUNNER_IMAGE_A, sha: RUNNER_SHA_A },
    activeImage: RUNNER_IMAGE_A,
    target: { image: RUNNER_IMAGE_C, sha: RUNNER_SHA_C },
    probeOkImages: [RUNNER_IMAGE_C],
    completeDeploy: true,
  });

  assert.equal(scenario.result.status, 0, scenario.result.stdout + scenario.result.stderr);
  assert.deepEqual(runnerEvents(scenario.log), [
    `PROBE ${RUNNER_IMAGE_C}`,
    `MIGRATE ${RUNNER_IMAGE_C}`,
    `PROBE ${RUNNER_IMAGE_C}`,
    `STOP ${RUNNER_IMAGE_C}`,
    `RUN ${RUNNER_IMAGE_C}`,
    `RETENTION ${RUNNER_IMAGE_C}`,
    `RUN ${RUNNER_IMAGE_C}`,
    `START ${RUNNER_IMAGE_C}`,
  ]);
  assert.deepEqual(readSnapshot(join(scenario.stateDir, 'current.state')), {
    image: RUNNER_IMAGE_C,
    sha: RUNNER_SHA_C,
  });
  assert.deepEqual(readSnapshot(join(scenario.stateDir, 'previous.state')), {
    image: RUNNER_IMAGE_A,
    sha: RUNNER_SHA_A,
  });
  assert.deepEqual(readSnapshot(join(scenario.stateDir, 'wordcloud-purge-runner.state')), {
    image: RUNNER_IMAGE_C,
    sha: RUNNER_SHA_C,
  });
  assert.equal(
    existsSync(join(scenario.stateDir, 'wordcloud-purge-runner-candidate.state')),
    false,
  );
});

test('forward fix preserves and sweeps the failed candidate before superseding it', () => {
  const scenario = runRunnerSelectionDeploy({
    mode: 'normal',
    current: { image: RUNNER_IMAGE_A, sha: RUNNER_SHA_A },
    candidate: { image: RUNNER_IMAGE_C, sha: RUNNER_SHA_C },
    activeImage: RUNNER_IMAGE_C,
    target: { image: RUNNER_IMAGE_D, sha: RUNNER_SHA_D },
    probeOkImages: [RUNNER_IMAGE_C, RUNNER_IMAGE_D],
    completeDeploy: true,
    failAppStart: true,
  });

  assert.equal(scenario.result.status, 74, scenario.result.stdout + scenario.result.stderr);
  assert.deepEqual(runnerEvents(scenario.log), [
    `PROBE ${RUNNER_IMAGE_D}`,
    `MIGRATE ${RUNNER_IMAGE_D}`,
    `PROBE ${RUNNER_IMAGE_C}`,
    `STOP ${RUNNER_IMAGE_D}`,
    `RUN ${RUNNER_IMAGE_C}`,
    `RETENTION ${RUNNER_IMAGE_D}`,
    `RUN ${RUNNER_IMAGE_C}`,
    `START ${RUNNER_IMAGE_D}`,
  ]);
  assert.deepEqual(
    readSnapshot(join(scenario.stateDir, 'wordcloud-purge-runner-candidate.state')),
    { image: RUNNER_IMAGE_D, sha: RUNNER_SHA_D },
    'new candidate may replace the old one only after both old-generation purges',
  );
  assert.deepEqual(readSnapshot(join(scenario.stateDir, 'current.state')), {
    image: RUNNER_IMAGE_A,
    sha: RUNNER_SHA_A,
  });
});

test('missing video inventory stops deployment before any app change', () => {
  const scenario = runRunnerSelectionDeploy({
    mode: 'normal',
    current: { image: RUNNER_IMAGE_A, sha: RUNNER_SHA_A },
    activeImage: RUNNER_IMAGE_A,
    target: { image: RUNNER_IMAGE_C, sha: RUNNER_SHA_C },
    missingVideos: true,
  });
  assert.equal(scenario.result.status, 1);
  assert.match(scenario.result.stderr, /Videoname oder fehlendes Poster/);
  assert.deepEqual(runnerEvents(scenario.log), []);
});

test('normal deploy rejects an old checkout before fetch, compose, or state mutation', () => {
  const scenario = runRunnerSelectionDeploy({
    mode: 'normal',
    current: { image: RUNNER_IMAGE_A, sha: RUNNER_SHA_A },
    activeImage: RUNNER_IMAGE_A,
    target: { image: RUNNER_IMAGE_C, sha: RUNNER_SHA_C },
    initialCheckoutSha: RUNNER_SHA_A,
    probeOkImages: [RUNNER_IMAGE_C],
  });

  assert.equal(scenario.result.status, 1, scenario.result.stdout + scenario.result.stderr);
  assert.match(scenario.result.stderr, /Normal-Deploy muss bereits am DEPLOY_SHA gestartet werden/);
  assert.deepEqual(runnerEvents(scenario.log), []);
  assert.doesNotMatch(scenario.log, /^GIT fetch /m);
  assert.equal(
    existsSync(join(scenario.stateDir, 'wordcloud-purge-runner-candidate.state')),
    false,
  );
});

test('rollback runs the current active runner before starting the previous target', () => {
  const scenario = runRunnerSelectionDeploy({
    mode: 'rollback',
    current: { image: RUNNER_IMAGE_B, sha: RUNNER_SHA_B },
    previous: { image: RUNNER_IMAGE_A, sha: RUNNER_SHA_A },
    activeImage: RUNNER_IMAGE_B,
    target: { image: RUNNER_IMAGE_A, sha: RUNNER_SHA_A },
    probeOkImages: [RUNNER_IMAGE_A, RUNNER_IMAGE_B],
  });

  assert.equal(scenario.result.status, 73, scenario.result.stdout + scenario.result.stderr);
  assert.deepEqual(runnerEvents(scenario.log), [
    `PROBE ${RUNNER_IMAGE_A}`,
    `MIGRATE ${RUNNER_IMAGE_A}`,
    `PROBE ${RUNNER_IMAGE_B}`,
    `STOP ${RUNNER_IMAGE_A}`,
    `RUN ${RUNNER_IMAGE_B}`,
    `RETENTION ${RUNNER_IMAGE_A}`,
  ]);
  assert.deepEqual(readSnapshot(join(scenario.stateDir, 'wordcloud-purge-runner.state')), {
    image: RUNNER_IMAGE_B,
    sha: RUNNER_SHA_B,
  });
  assert.match(scenario.log, new RegExp(`GIT checkout --detach --force ${RUNNER_SHA_A}`));
});

test('recover requires the pending candidate even while last-known-good is active', () => {
  const scenario = runRunnerSelectionDeploy({
    mode: 'recover',
    current: { image: RUNNER_IMAGE_A, sha: RUNNER_SHA_A },
    known: { image: RUNNER_IMAGE_B, sha: RUNNER_SHA_B },
    candidate: { image: RUNNER_IMAGE_C, sha: RUNNER_SHA_C },
    activeImage: RUNNER_IMAGE_B,
    target: { image: RUNNER_IMAGE_A, sha: RUNNER_SHA_A },
    probeOkImages: [RUNNER_IMAGE_A, RUNNER_IMAGE_B, RUNNER_IMAGE_C],
  });

  assert.equal(scenario.result.status, 73, scenario.result.stdout + scenario.result.stderr);
  assert.deepEqual(runnerEvents(scenario.log), [
    `PROBE ${RUNNER_IMAGE_A}`,
    `MIGRATE ${RUNNER_IMAGE_A}`,
    `PROBE ${RUNNER_IMAGE_C}`,
    `STOP ${RUNNER_IMAGE_A}`,
    `RUN ${RUNNER_IMAGE_C}`,
    `RETENTION ${RUNNER_IMAGE_A}`,
  ]);
  assert.deepEqual(readSnapshot(join(scenario.stateDir, 'wordcloud-purge-runner.state')), {
    image: RUNNER_IMAGE_C,
    sha: RUNNER_SHA_C,
  });
  assert.match(scenario.log, new RegExp(`GIT checkout --detach --force ${RUNNER_SHA_A}`));
});

test('recover fails closed when the pending candidate cannot run its generation-aware purge', () => {
  const scenario = runRunnerSelectionDeploy({
    mode: 'recover',
    current: { image: RUNNER_IMAGE_A, sha: RUNNER_SHA_A },
    known: { image: RUNNER_IMAGE_B, sha: RUNNER_SHA_B },
    candidate: { image: RUNNER_IMAGE_C, sha: RUNNER_SHA_C },
    activeImage: RUNNER_IMAGE_B,
    target: { image: RUNNER_IMAGE_A, sha: RUNNER_SHA_A },
    probeOkImages: [RUNNER_IMAGE_A, RUNNER_IMAGE_B],
    probeErrorImages: [RUNNER_IMAGE_C],
  });

  assert.equal(scenario.result.status, 1, scenario.result.stdout + scenario.result.stderr);
  assert.deepEqual(runnerEvents(scenario.log), [
    `PROBE ${RUNNER_IMAGE_A}`,
    `MIGRATE ${RUNNER_IMAGE_A}`,
    `PROBE ${RUNNER_IMAGE_C}`,
  ]);
  assert.doesNotMatch(scenario.log, /^(?:STOP|RUN|RETENTION) /m);
  assert.match(scenario.result.stderr, /Potenzieller Writer/);
});

test('recover fails closed before writer drain when its started candidate lacks the gate', () => {
  const scenario = runRunnerSelectionDeploy({
    mode: 'recover',
    current: { image: RUNNER_IMAGE_A, sha: RUNNER_SHA_A },
    known: { image: RUNNER_IMAGE_B, sha: RUNNER_SHA_B },
    candidate: { image: RUNNER_IMAGE_C, sha: RUNNER_SHA_C },
    activeImage: RUNNER_IMAGE_C,
    target: { image: RUNNER_IMAGE_A, sha: RUNNER_SHA_A },
    probeOkImages: [RUNNER_IMAGE_A],
  });

  assert.equal(scenario.result.status, 1, scenario.result.stdout + scenario.result.stderr);
  assert.deepEqual(runnerEvents(scenario.log), [
    `PROBE ${RUNNER_IMAGE_A}`,
    `MIGRATE ${RUNNER_IMAGE_A}`,
    `PROBE ${RUNNER_IMAGE_C}`,
  ]);
  assert.doesNotMatch(scenario.log, /^(?:STOP|RUN|RETENTION) /m);
  assert.match(scenario.result.stderr, /Potenzieller Writer/);
  assert.deepEqual(readSnapshot(join(scenario.stateDir, 'wordcloud-purge-runner.state')), {
    image: RUNNER_IMAGE_B,
    sha: RUNNER_SHA_B,
  });
});

test('rollback refuses a legacy target that would recreate unscoped caches', () => {
  const scenario = runRunnerSelectionDeploy({
    mode: 'rollback',
    current: { image: RUNNER_IMAGE_B, sha: RUNNER_SHA_B },
    previous: { image: RUNNER_IMAGE_A, sha: RUNNER_SHA_A },
    known: { image: RUNNER_IMAGE_B, sha: RUNNER_SHA_B },
    activeImage: RUNNER_IMAGE_B,
    target: { image: RUNNER_IMAGE_A, sha: RUNNER_SHA_A },
    probeOkImages: [RUNNER_IMAGE_B],
  });

  assert.equal(scenario.result.status, 1, scenario.result.stdout + scenario.result.stderr);
  assert.deepEqual(runnerEvents(scenario.log), [`PROBE ${RUNNER_IMAGE_A}`]);
  assert.doesNotMatch(scenario.log, /^(?:STOP|RUN|RETENTION) /m);
  assert.doesNotMatch(scenario.log, /^GIT checkout /m);
  assert.match(scenario.result.stderr, /Cache-unsicherer Legacy-Writer/);

  const beforeRecoverLog = scenario.log;
  const recover = scenario.runDeploy('recover');
  const recoverLog = readFileSync(scenario.mockLog, 'utf8').slice(beforeRecoverLog.length);
  assert.equal(recover.status, 73, recover.stdout + recover.stderr);
  assert.deepEqual(runnerEvents(recoverLog), [
    `PROBE ${RUNNER_IMAGE_B}`,
    `MIGRATE ${RUNNER_IMAGE_B}`,
    `PROBE ${RUNNER_IMAGE_B}`,
    `STOP ${RUNNER_IMAGE_B}`,
    `RUN ${RUNNER_IMAGE_B}`,
    `RETENTION ${RUNNER_IMAGE_B}`,
  ]);
  assert.match(recoverLog, new RegExp(`GIT checkout --detach --force ${RUNNER_SHA_B}`));
});

test('real deploy.sh aborts amd64 image before compose up/run and state writes', () => {
  const work = mkdtempSync(join(tmpdir(), 'arsnova-arch-e2e-'));
  const bin = join(work, 'mock-bin');
  const mockLog = join(work, 'mock-commands.log');
  mkdirSync(bin, { recursive: true });
  mkdirSync(join(work, 'scripts', 'deploy'), { recursive: true });
  mkdirSync(join(work, '.deploy-state'), { mode: 0o700 });
  copyFileSync(composeFile, join(work, 'docker-compose.prod.yml'));
  writeFileSync(
    join(work, '.env.production'),
    [
      'POSTGRES_USER=arsnova_user',
      'POSTGRES_PASSWORD=test-password',
      'POSTGRES_DB=arsnova_v3',
      'DATABASE_URL=postgresql://arsnova_user:test-password@postgres:5432/arsnova_v3?schema=public',
      'REDIS_URL=redis://redis:6379',
      'JWT_SECRET=arch-e2e-jwt-secret-00000000000000000001',
      'ADMIN_SECRET=arch-e2e-admin-secret-0000000000000001',
      'ADMIN_DIAGNOSTIC_SECRET=arch-e2e-diagnostic-0000000000001',
      'NODE_ENV=production',
    ].join('\n') + '\n',
  );
  writeFileSync(
    join(work, '.deploy-state', 'current.state'),
    `IMAGE=${VALID_DIGEST}\nSHA=${VALID_SHA}\n`,
  );
  writeFileSync(join(work, '.env.arsnova-image'), `ARSNOVA_IMAGE=${VALID_DIGEST}\n`);
  const beforeState = readFileSync(join(work, '.deploy-state', 'current.state'), 'utf8');
  const beforeEnv = readFileSync(join(work, '.env.arsnova-image'), 'utf8');

  for (const name of [
    'lib-image-ref.sh',
    'lib-deploy-state.sh',
    'lib-arch.sh',
    'lib-operation-lock.sh',
    'lib-llm-policy.sh',
    'checkout-deploy-sha.sh',
  ]) {
    const src = join(repoRoot, 'scripts', 'deploy', name);
    if (existsSync(src)) {
      writeFileSync(join(work, 'scripts', 'deploy', name), readFileSync(src));
    }
  }
  // Echtes produktives Deploy-Skript (nicht Mini-Harness).
  writeFileSync(join(work, 'scripts', 'deploy.sh'), readFileSync(deployScript));
  chmodSync(join(work, 'scripts', 'deploy.sh'), 0o755);

  writeFileSync(
    join(bin, 'git'),
    `#!/usr/bin/env bash
printf 'git %s\\n' "$*" >>"${mockLog}"
case "$1" in
  fetch|cat-file|checkout) exit 0 ;;
  rev-parse) printf '%s\\n' "${VALID_SHA}" ;;
  log) printf 'deadbeef test commit\\n' ;;
  *) exit 0 ;;
esac
`,
  );
  writeFileSync(
    join(bin, 'curl'),
    `#!/usr/bin/env bash
printf 'curl %s\\n' "$*" >>"${mockLog}"
exit 0
`,
  );
  writeFileSync(
    join(bin, 'docker'),
    `#!/usr/bin/env bash
printf 'docker %s\\n' "$*" >>"${mockLog}"
if [[ "$1" == "info" ]]; then
  printf 'arm64\\n'
  exit 0
fi
if [[ "$1" == "image" && "$2" == "inspect" ]]; then
  # Host arm64, Image amd64 → Incident #229
  printf 'amd64\\n'
  exit 0
fi
if [[ "$1" == "compose" ]]; then
  shift
  args="$*"
  if [[ "$args" == *" up "* || "$args" == up* || "$args" == *" run "* || "$args" == run* ]]; then
    echo "UNEXPECTED compose mutation: $args" >&2
    exit 99
  fi
  if [[ "$args" == *config* && "$args" == *json* ]]; then
    printf '%s\\n' "{\\"services\\":{\\"app\\":{\\"image\\":\\"${VALID_DIGEST}\\"},\\"pdf-worker\\":{\\"image\\":\\"${VALID_DIGEST}\\"}}}"
    exit 0
  fi
  if [[ "$args" == *config* || "$args" == *pull* ]]; then
    exit 0
  fi
  exit 0
fi
exit 0
`,
  );
  chmodSync(join(bin, 'git'), 0o755);
  chmodSync(join(bin, 'curl'), 0o755);
  chmodSync(join(bin, 'docker'), 0o755);

  const result = spawnSync('bash', [join(work, 'scripts', 'deploy.sh')], {
    encoding: 'utf8',
    cwd: work,
    env: {
      ...process.env,
      PATH: `${bin}:${process.env.PATH}`,
      DEPLOY_IMAGE: VALID_DIGEST,
      DEPLOY_SHA: VALID_SHA,
      DEPLOY_DIR: work,
      DEPLOY_BRANCH: 'main',
    },
  });

  assert.notEqual(result.status, 0, result.stdout + result.stderr);
  assertArchDiag(`${result.stderr}${result.stdout}`, 'arm64', 'amd64', 'arm64');
  assert.match(`${result.stderr}${result.stdout}`, /nicht kompatibel/);

  const log = existsSync(mockLog) ? readFileSync(mockLog, 'utf8') : '';
  assert.match(log, /docker compose .*pull/);
  assert.doesNotMatch(log, /docker compose .*config/);
  assert.doesNotMatch(log, /docker compose .* up\b/);
  assert.doesNotMatch(log, /docker compose .* run\b/);
  assert.doesNotMatch(log, /docker compose .* stop\b/);
  assert.equal(readFileSync(join(work, '.deploy-state', 'current.state'), 'utf8'), beforeState);
  assert.equal(readFileSync(join(work, '.env.arsnova-image'), 'utf8'), beforeEnv);
  assert.equal(existsSync(join(work, '.deploy-state', 'previous.state')), false);
});

test('Build und Scan prüfen beide Plattformen unter den bestehenden Pflichtchecks', () => {
  const yaml = readFileSync(ciWorkflow, 'utf8');
  assert.match(yaml, /trivy-image:\n {4}name: Trivy Image Scan\n[\s\S]*?needs: trivy-image-scan/);
  assert.match(yaml, /docker:\n {4}name: Docker Build\n[\s\S]*?needs: docker-build/);
  assert.ok(
    yaml.includes("runs-on: ${{ matrix.arch == 'arm64' && 'ubuntu-24.04-arm' || 'ubuntu-24.04' }}"),
  );
  assert.equal(yaml.split('arch: [arm64, amd64]').length - 1, 2);
  assert.equal(yaml.split('TRIVY_PLATFORM: linux/${{ matrix.arch }}').length - 1, 4);
  assert.equal(yaml.split('platforms: linux/${{ matrix.arch }}').length - 1, 3);
  assert.ok(yaml.includes('name: production-image-${{ github.sha }}-${{ matrix.arch }}'));
  assert.ok(yaml.includes('pattern: production-image-${{ github.sha }}-*'));
});

test('atomic snapshot rotation writes current/previous with safe modes', () => {
  const dir = mkdtempSync(join(tmpdir(), 'arsnova-deploy-state-'));
  const stateDir = join(dir, '.deploy-state');
  const firstImage = VALID_DIGEST;
  const secondImage = `ghcr.io/kqc-real/arsnova.eu@sha256:${'cd'.repeat(32)}`;
  const firstSha = VALID_SHA;
  const secondSha = 'b'.repeat(40);

  let result = sourceCheck(`rotate_deploy_state "${stateDir}" "${firstImage}" "${firstSha}"`);
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(readSnapshot(join(stateDir, 'current.state')), {
    image: firstImage,
    sha: firstSha,
  });
  assert.equal(existsSync(join(stateDir, 'previous.state')), false);

  result = sourceCheck(`rotate_deploy_state "${stateDir}" "${secondImage}" "${secondSha}"`);
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(readSnapshot(join(stateDir, 'current.state')), {
    image: secondImage,
    sha: secondSha,
  });
  assert.deepEqual(readSnapshot(join(stateDir, 'previous.state')), {
    image: firstImage,
    sha: firstSha,
  });

  assert.equal(fileMode(stateDir), '700');
  assert.equal(fileMode(join(stateDir, 'current.state')), '600');
});

test('idempotent redeploy of same image+sha does not overwrite previous', () => {
  const dir = mkdtempSync(join(tmpdir(), 'arsnova-deploy-idempotent-'));
  const stateDir = join(dir, '.deploy-state');
  const firstImage = VALID_DIGEST;
  const secondImage = `ghcr.io/kqc-real/arsnova.eu@sha256:${'cd'.repeat(32)}`;
  const firstSha = VALID_SHA;
  const secondSha = 'b'.repeat(40);

  assert.equal(
    sourceCheck(`rotate_deploy_state "${stateDir}" "${firstImage}" "${firstSha}"`).status,
    0,
  );
  assert.equal(
    sourceCheck(`rotate_deploy_state "${stateDir}" "${secondImage}" "${secondSha}"`).status,
    0,
  );

  const previousBefore = readSnapshot(join(stateDir, 'previous.state'));
  const result = sourceCheck(`rotate_deploy_state "${stateDir}" "${secondImage}" "${secondSha}"`);
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(readSnapshot(join(stateDir, 'current.state')), {
    image: secondImage,
    sha: secondSha,
  });
  assert.deepEqual(readSnapshot(join(stateDir, 'previous.state')), previousBefore);
});

test('rollback commit does not promote failed current to previous', () => {
  const dir = mkdtempSync(join(tmpdir(), 'arsnova-deploy-rollback-state-'));
  const stateDir = join(dir, '.deploy-state');
  const goodImage = VALID_DIGEST;
  const badImage = `ghcr.io/kqc-real/arsnova.eu@sha256:${'ef'.repeat(32)}`;
  const goodSha = VALID_SHA;
  const badSha = 'c'.repeat(40);

  assert.equal(
    sourceCheck(`rotate_deploy_state "${stateDir}" "${goodImage}" "${goodSha}"`).status,
    0,
  );
  assert.equal(
    sourceCheck(`rotate_deploy_state "${stateDir}" "${badImage}" "${badSha}"`).status,
    0,
  );

  // Smoke failed after successful deploy: rollback restores previous.
  const result = sourceCheck(
    `commit_rollback_deploy_state "${stateDir}" "${goodImage}" "${goodSha}"`,
  );
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(readSnapshot(join(stateDir, 'current.state')), {
    image: goodImage,
    sha: goodSha,
  });
  // previous stays the good snapshot — failed release must not become next target
  assert.deepEqual(readSnapshot(join(stateDir, 'previous.state')), {
    image: goodImage,
    sha: goodSha,
  });
  assert.notEqual(readSnapshot(join(stateDir, 'previous.state')).image, badImage);
});

test('interrupted rotation never leaves mixed image/sha pair', () => {
  const dir = mkdtempSync(join(tmpdir(), 'arsnova-deploy-abort-'));
  const stateDir = join(dir, '.deploy-state');
  const firstImage = VALID_DIGEST;
  const firstSha = VALID_SHA;
  const secondImage = `ghcr.io/kqc-real/arsnova.eu@sha256:${'cd'.repeat(32)}`;
  const secondSha = 'b'.repeat(40);

  assert.equal(
    sourceCheck(`rotate_deploy_state "${stateDir}" "${firstImage}" "${firstSha}"`).status,
    0,
  );

  // Simulate crash after previous snapshot write, before current rename:
  // new previous written, current still old — both snapshots remain consistent.
  const crash = sourceCheck(`
    ensure_deploy_state_dir "${stateDir}"
    write_atomic_snapshot "${stateDir}/previous.state" "${firstImage}" "${firstSha}"
    # intentional abort before writing current.state with second release
    exit 42
  `);
  assert.equal(crash.status, 42);
  assert.deepEqual(readSnapshot(join(stateDir, 'current.state')), {
    image: firstImage,
    sha: firstSha,
  });
  assert.deepEqual(readSnapshot(join(stateDir, 'previous.state')), {
    image: firstImage,
    sha: firstSha,
  });

  // Resume with full rotation still yields consistent pairs
  assert.equal(
    sourceCheck(`rotate_deploy_state "${stateDir}" "${secondImage}" "${secondSha}"`).status,
    0,
  );
  assert.deepEqual(readSnapshot(join(stateDir, 'current.state')), {
    image: secondImage,
    sha: secondSha,
  });
  assert.deepEqual(readSnapshot(join(stateDir, 'previous.state')), {
    image: firstImage,
    sha: firstSha,
  });
});

test('recover loads current; rollback loads previous', () => {
  const dir = mkdtempSync(join(tmpdir(), 'arsnova-deploy-modes-'));
  const stateDir = join(dir, '.deploy-state');
  const firstImage = VALID_DIGEST;
  const secondImage = `ghcr.io/kqc-real/arsnova.eu@sha256:${'cd'.repeat(32)}`;
  const firstSha = VALID_SHA;
  const secondSha = 'b'.repeat(40);

  assert.equal(
    sourceCheck(`rotate_deploy_state "${stateDir}" "${firstImage}" "${firstSha}"`).status,
    0,
  );
  assert.equal(
    sourceCheck(`rotate_deploy_state "${stateDir}" "${secondImage}" "${secondSha}"`).status,
    0,
  );

  const recover = sourceCheck(`
    load_current_deploy_state "${stateDir}" IMG SHA
    printf '%s|%s\\n' "$IMG" "$SHA"
  `);
  assert.equal(recover.status, 0, recover.stderr);
  assert.equal(recover.stdout.trim(), `${secondImage}|${secondSha}`);

  const rollback = sourceCheck(`
    load_previous_deploy_state "${stateDir}" IMG SHA
    printf '%s|%s\\n' "$IMG" "$SHA"
  `);
  assert.equal(rollback.status, 0, rollback.stderr);
  assert.equal(rollback.stdout.trim(), `${firstImage}|${firstSha}`);
});

test('missing previous deploy state fails with operator guidance', () => {
  const dir = mkdtempSync(join(tmpdir(), 'arsnova-deploy-state-missing-'));
  const stateDir = join(dir, '.deploy-state');
  mkdirSync(stateDir, { mode: 0o700 });

  const result = sourceCheck(`load_previous_deploy_state "${stateDir}" DEPLOY_IMAGE DEPLOY_SHA`);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /Previous-Deploy-State|previous\.state/i);
  assert.match(result.stderr, /--recover/);
  assert.match(result.stderr, /keine Datenbankmigrationen/i);
});

test('write_operator_image_env persists ARSNOVA_IMAGE for compose', () => {
  const dir = mkdtempSync(join(tmpdir(), 'arsnova-operator-env-'));
  const result = sourceCheck(`write_operator_image_env "${dir}" "${VALID_DIGEST}"`);
  assert.equal(result.status, 0, result.stderr);
  const envPath = join(dir, '.env.arsnova-image');
  assert.equal(readFileSync(envPath, 'utf8').trim(), `ARSNOVA_IMAGE=${VALID_DIGEST}`);
  assert.equal(fileMode(envPath), '600');
});

test('compose requires ARSNOVA_IMAGE and binds app/pdf-worker to the same ref', () => {
  const docker = spawnSync('docker', ['compose', 'version'], {
    encoding: 'utf8',
  });
  if (docker.status !== 0) {
    assert.fail('docker compose is required for compose contract tests');
  }

  const projectDir = mkdtempSync(join(tmpdir(), 'arsnova-compose-env-'));
  const projectCompose = join(projectDir, 'docker-compose.prod.yml');
  const envFile = join(projectDir, '.env.production');
  copyFileSync(composeFile, projectCompose);

  const baseEnv = [
    'POSTGRES_USER=arsnova_user',
    'POSTGRES_PASSWORD=test-password',
    'POSTGRES_DB=arsnova_v3',
    'DATABASE_URL=postgresql://arsnova_user:test-password@postgres:5432/arsnova_v3?schema=public',
    'REDIS_URL=redis://redis:6379',
    'JWT_SECRET=compose-contract-jwt-secret-0000000000000001',
    'ADMIN_SECRET=compose-contract-admin-secret-0000000000001',
    'ADMIN_DIAGNOSTIC_SECRET=compose-contract-diagnostic-000000001',
    'NODE_ENV=production',
  ].join('\n');

  writeFileSync(envFile, `${baseEnv}\n`);
  const missing = spawnSync(
    'docker',
    ['compose', '-f', projectCompose, '--env-file', envFile, 'config', '--quiet'],
    {
      encoding: 'utf8',
      env: { ...process.env, ARSNOVA_IMAGE: '' },
      cwd: projectDir,
    },
  );
  assert.notEqual(missing.status, 0, 'missing ARSNOVA_IMAGE must fail compose config');
  assert.match(`${missing.stderr}${missing.stdout}`, /ARSNOVA_IMAGE/);

  const imageEnv = join(projectDir, '.env.arsnova-image');
  writeFileSync(imageEnv, `ARSNOVA_IMAGE=${VALID_DIGEST}\n`);
  const composeEnv = { ...process.env };
  delete composeEnv.ARSNOVA_IMAGE;
  delete composeEnv.ARSNOVA_PDF_WORKER_CPUS;
  const configArgs = [
    'compose',
    '-f',
    projectCompose,
    '--env-file',
    envFile,
    '--env-file',
    imageEnv,
    'config',
    '--format',
    'json',
  ];
  function resolveComposeConfig() {
    const result = spawnSync('docker', configArgs, {
      encoding: 'utf8',
      env: composeEnv,
      cwd: projectDir,
    });
    assert.equal(result.status, 0, result.stderr);
    return JSON.parse(result.stdout);
  }
  const cfg = resolveComposeConfig();
  assert.equal(cfg.services.app.image, VALID_DIGEST);
  assert.equal(cfg.services['pdf-worker'].image, VALID_DIGEST);
  assert.equal(Number(cfg.services['pdf-worker'].cpus), 1);
  assert.equal(cfg.services.app.build, undefined);
  assert.equal(
    cfg.services.spacy,
    undefined,
    'spaCy-Sidecar darf ohne Compose-Profil nlp nicht starten',
  );

  writeFileSync(envFile, `${baseEnv}\nARSNOVA_PDF_WORKER_CPUS=2.0\n`);
  const tunedWorker = resolveComposeConfig().services['pdf-worker'];
  assert.equal(Number(tunedWorker.cpus), 2);
  assert.equal(tunedWorker.mem_limit, cfg.services['pdf-worker'].mem_limit);
  assert.equal(tunedWorker.pids_limit, cfg.services['pdf-worker'].pids_limit);
});

function writeMinimalProdEnv(projectDir) {
  writeFileSync(
    join(projectDir, '.env.production'),
    [
      'POSTGRES_USER=arsnova_user',
      'POSTGRES_PASSWORD=test-password',
      'POSTGRES_DB=arsnova_v3',
      'DATABASE_URL=postgresql://arsnova_user:test-password@postgres:5432/arsnova_v3?schema=public',
      'REDIS_URL=redis://redis:6379',
      'JWT_SECRET=fresh-host-jwt-secret-00000000000000000001',
      'ADMIN_SECRET=fresh-host-admin-secret-0000000000000001',
      'ADMIN_DIAGNOSTIC_SECRET=fresh-host-diagnostic-00000000001',
      'NODE_ENV=production',
    ].join('\n') + '\n',
  );
}

function installProdComposeWrapper(projectDir) {
  copyFileSync(composeFile, join(projectDir, 'docker-compose.prod.yml'));
  writeMinimalProdEnv(projectDir);
  const wrapper = readFileSync(join(repoRoot, 'scripts/prod-compose.sh'), 'utf8').replace(
    'REPO_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"',
    `REPO_ROOT="${projectDir}"`,
  );
  const wrapperPath = join(projectDir, 'prod-compose.sh');
  writeFileSync(wrapperPath, wrapper);
  chmodSync(wrapperPath, 0o755);
  return wrapperPath;
}

test('prod-compose uses the verified spaCy and E5 settings for the app and both replicas', (t) => {
  const projectDir = mkdtempSync(join(tmpdir(), 'arsnova-compose-spacy-'));
  t.after(() => rmSync(projectDir, { recursive: true, force: true }));
  const wrapperPath = installProdComposeWrapper(projectDir);
  const productionEnv = join(projectDir, '.env.production');
  const baseEnv = readFileSync(productionEnv, 'utf8');
  const imageEnv = join(projectDir, '.env.arsnova-image');
  for (const [localValue, releaseValue, expected] of [
    ['false', '', 'false'],
    ['false', 'true', 'true'],
    ['true', 'false', 'false'],
  ]) {
    writeFileSync(
      productionEnv,
      `${baseEnv}NLP_ENABLED=${localValue}\nWORD_CLOUD_SEMANTIC_ENABLED=${localValue}\n`,
    );
    writeFileSync(
      imageEnv,
      `ARSNOVA_IMAGE=${VALID_DIGEST}\nARSNOVA_RELEASE_NLP_ENABLED=${releaseValue}\nARSNOVA_RELEASE_WORD_CLOUD_SEMANTIC_ENABLED=${releaseValue}\nWORD_CLOUD_ENCODER_IMAGE=${ENCODER_RELEASE}\n`,
    );
    const env = { ...process.env };
    delete env.ARSNOVA_RELEASE_NLP_ENABLED;
    delete env.NLP_ENABLED;
    delete env.ARSNOVA_RELEASE_WORD_CLOUD_SEMANTIC_ENABLED;
    delete env.WORD_CLOUD_SEMANTIC_ENABLED;
    delete env.WORD_CLOUD_ENCODER_IMAGE;
    const result = spawnSync(
      'bash',
      [
        wrapperPath,
        '--profile',
        'app-replicas',
        '--profile',
        'app-third',
        '--profile',
        'encoder',
        'config',
        '--format',
        'json',
      ],
      { cwd: projectDir, encoding: 'utf8', env },
    );
    assert.equal(result.status, 0, result.stderr);
    const { services } = JSON.parse(result.stdout);
    assert.equal(services['wordcloud-encoder'].image, ENCODER_RELEASE);
    for (const name of ['app', 'app-b', 'app-c']) {
      assert.equal(services[name].environment.NLP_ENABLED, expected, name);
      assert.equal(services[name].environment.WORD_CLOUD_SEMANTIC_ENABLED, expected, name);
    }
  }
});

test('fresh-host prod-compose parses postgres without .env.arsnova-image', () => {
  const docker = spawnSync('docker', ['compose', 'version'], {
    encoding: 'utf8',
  });
  if (docker.status !== 0) {
    assert.fail('docker compose is required for fresh-host compose tests');
  }

  const projectDir = mkdtempSync(join(tmpdir(), 'arsnova-fresh-host-'));
  const wrapperPath = installProdComposeWrapper(projectDir);

  const result = spawnSync('bash', [wrapperPath, 'config', '--format', 'json'], {
    encoding: 'utf8',
    cwd: projectDir,
    env: { ...process.env, ARSNOVA_IMAGE: '' },
  });
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stderr, /Infra-Placeholder|Placeholder/i);
  const cfg = JSON.parse(result.stdout);
  assert.ok(cfg.services.postgres, 'postgres service must parse on fresh host');
  assert.match(
    cfg.services.app.image,
    /@sha256:0{64}$/,
    'fresh host must use infra placeholder, not a real deploy digest',
  );
  assert.equal(existsSync(join(projectDir, '.env.arsnova-image')), false);
});

test('prod-compose prefers .env.arsnova-image over shell ARSNOVA_IMAGE', () => {
  const docker = spawnSync('docker', ['compose', 'version'], {
    encoding: 'utf8',
  });
  if (docker.status !== 0) {
    assert.fail('docker compose is required for prod-compose precedence tests');
  }

  const projectDir = mkdtempSync(join(tmpdir(), 'arsnova-image-precedence-'));
  const wrapperPath = installProdComposeWrapper(projectDir);
  const fileDigest = `ghcr.io/kqc-real/arsnova.eu@sha256:${'11'.repeat(32)}`;
  const shellDigest = `ghcr.io/kqc-real/arsnova.eu@sha256:${'22'.repeat(32)}`;
  writeFileSync(join(projectDir, '.env.arsnova-image'), `ARSNOVA_IMAGE=${fileDigest}\n`);

  const result = spawnSync('bash', [wrapperPath, 'config', '--format', 'json'], {
    encoding: 'utf8',
    cwd: projectDir,
    env: { ...process.env, ARSNOVA_IMAGE: shellDigest },
  });
  assert.equal(result.status, 0, result.stderr);
  const cfg = JSON.parse(result.stdout);
  assert.equal(cfg.services.app.image, fileDigest);
  assert.equal(cfg.services['pdf-worker'].image, fileDigest);
  assert.notEqual(cfg.services.app.image, shellDigest);
});

test('deploy.sh --rollback fails clearly without previous state', () => {
  const work = mkdtempSync(join(tmpdir(), 'arsnova-rollback-'));
  mkdirSync(join(work, 'scripts', 'deploy'), { recursive: true });
  writeFileSync(join(work, '.env.production'), 'NODE_ENV=production\n');
  for (const name of [
    'lib-image-ref.sh',
    'lib-deploy-state.sh',
    'lib-arch.sh',
    'lib-operation-lock.sh',
    'lib-llm-policy.sh',
  ]) {
    writeFileSync(
      join(work, 'scripts', 'deploy', name),
      readFileSync(join(repoRoot, 'scripts', 'deploy', name)),
    );
  }
  writeFileSync(join(work, 'scripts', 'deploy.sh'), readFileSync(deployScript));
  chmodSync(join(work, 'scripts', 'deploy.sh'), 0o755);

  const result = spawnSync('bash', [join(work, 'scripts', 'deploy.sh'), '--rollback'], {
    encoding: 'utf8',
    cwd: work,
    env: { ...process.env, DEPLOY_DIR: work },
  });
  assert.notEqual(result.status, 0);
  assert.match(`${result.stderr}${result.stdout}`, /Previous-Deploy-State|previous/i);
});

test('CI lädt den Runner aus DEPLOY_SHA und der Runner sperrt vor dem Checkout', () => {
  const yaml = readFileSync(ciWorkflow, 'utf8');
  const deployJob = yaml.split('name: Deploy via SSH')[1];
  assert.match(deployJob, /git show "\$DEPLOY_SHA:scripts\/deploy\/release.sh"/);
  const runner = readFileSync(join(repoRoot, 'scripts/deploy/release.sh'), 'utf8');
  const lockIdx = runner.indexOf('lock_operation "$root" release');
  const checkoutIdx = runner.indexOf('git checkout --detach --force "$DEPLOY_SHA"');
  assert.ok(lockIdx >= 0 && lockIdx < checkoutIdx);
});

test('CI deploy requires 15 GiB free after pruning and before checkout', () => {
  const yaml = readFileSync(ciWorkflow, 'utf8');
  const deployJob = yaml.split('name: Deploy via SSH')[1];
  assert.ok(deployJob, 'Deploy via SSH step missing');
  const script = deployJob.split('script: |')[1]?.split(/^ {2}[A-Za-z]/m)[0];
  assert.ok(script, 'deploy SSH script missing');

  const pruneIdx = script.indexOf('docker image prune -af --filter "until=24h"');
  const thresholdIdx = script.indexOf('MIN_DEPLOY_FREE_KIB=15728640');
  const gateIdx = script.indexOf('[ "$deploy_free_kib" -lt "$MIN_DEPLOY_FREE_KIB" ]');
  const fetchIdx = script.indexOf('git fetch --prune origin "$DEPLOY_BRANCH"');

  assert.ok(pruneIdx >= 0, 'safe image cleanup missing before free-space gate');
  assert.ok(thresholdIdx > pruneIdx, '15 GiB threshold must be set after cleanup');
  assert.ok(gateIdx > thresholdIdx, 'numeric free-space comparison missing');
  assert.ok(fetchIdx > gateIdx, 'free-space gate must run before git fetch');
  assert.match(script.slice(thresholdIdx, fetchIdx), /df -Pk \/[\s\S]*exit 1/);
  assert.match(script.slice(gateIdx, fetchIdx), /mindestens 15 GiB erforderlich/);

  const gateEndIdx = script.indexOf('cd "$DEPLOY_DIR"');
  assert.ok(gateEndIdx > gateIdx, 'free-space gate end missing');
  const gateScript = script.slice(thresholdIdx, gateEndIdx);
  const mockBin = mkdtempSync(join(tmpdir(), 'arsnova-deploy-space-gate-'));
  const mockDf = join(mockBin, 'df');
  writeFileSync(
    mockDf,
    `#!/usr/bin/env bash
printf 'Filesystem 1024-blocks Used Available Capacity Mounted on\\n'
printf '/dev/mock 100000000 80000000 %s 80%% /\\n' "\${MOCK_FREE_KIB}"
`,
  );
  chmodSync(mockDf, 0o755);

  const runGate = (freeKib) =>
    bash(gateScript, {
      PATH: `${mockBin}:${process.env.PATH}`,
      MOCK_FREE_KIB: freeKib,
    });

  const belowThreshold = runGate('15728639');
  assert.notEqual(belowThreshold.status, 0);
  assert.match(belowThreshold.stderr, /mindestens 15 GiB erforderlich/);

  const atThreshold = runGate('15728640');
  assert.equal(atThreshold.status, 0, atThreshold.stderr);
  assert.match(atThreshold.stdout, /Deploy-Speicher-Gate OK/);

  const invalidOutput = runGate('unknown');
  assert.notEqual(invalidOutput.status, 0);
  assert.match(invalidOutput.stderr, /nicht zuverlässig bestimmt/);
});

test('first manual rollout bootstraps inline without assuming the target helper exists', () => {
  const guide = readFileSync(deploymentGuide, 'utf8');
  const firstRollout = guide.split('## 7. Deployment-Ablauf')[1]?.split('CI setzt')[0];
  assert.ok(firstRollout, 'first-rollout instructions missing');
  const bootstrapBlock = firstRollout.split('```bash')[1]?.split('```')[0];
  assert.ok(bootstrapBlock, 'first-rollout bootstrap command block missing');

  const fetchIdx = bootstrapBlock.indexOf('git fetch --prune origin "$DEPLOY_BRANCH"');
  const verifyIdx = bootstrapBlock.indexOf('git cat-file -e "${DEPLOY_SHA}^{commit}"');
  const checkoutIdx = bootstrapBlock.indexOf('git checkout --detach --force "$DEPLOY_SHA"');
  const headIdx = bootstrapBlock.indexOf('test "$(git rev-parse HEAD)" = "$DEPLOY_SHA"');
  const deployIdx = bootstrapBlock.indexOf('./scripts/deploy.sh');
  assert.ok(fetchIdx >= 0, 'inline fetch missing');
  assert.ok(fetchIdx < verifyIdx, 'commit must be present before checkout');
  assert.ok(verifyIdx < checkoutIdx, 'commit verification must precede checkout');
  assert.ok(checkoutIdx < headIdx, 'checked-out HEAD must be verified');
  assert.ok(headIdx < deployIdx, 'deploy.sh must start only after verified checkout');
  assert.match(bootstrapBlock.slice(fetchIdx, deployIdx), /&&[\s\S]*&&[\s\S]*&&[\s\S]*&&/);
  assert.doesNotMatch(bootstrapBlock, /checkout-deploy-sha\.sh/);
});

test('Rollout, Produktions-Smoke und Recovery laufen in einem SSH-Job', () => {
  const yaml = readFileSync(ciWorkflow, 'utf8');
  assert.match(yaml, /DEPLOY_SMOKE_URL: https:\/\/\$\{\{ matrix\.target\.smoke_host \}\}/);
  assert.match(
    yaml,
    /DEPLOY_IMAGE: \$\{\{ needs\.publish-image\.outputs\[format\('image_ref_\{0\}', matrix\.target\.arch\)\] \}\}/,
  );
  assert.doesNotMatch(yaml, /name: Roll back via SSH/);
  const runner = readFileSync(join(repoRoot, 'scripts/deploy/release.sh'), 'utf8');
  assert.match(runner, /replicas drain &&[\s\S]*scripts\/deploy\.sh" "\$action"/);
  assert.match(runner, /action=--recover/);
  assert.match(runner, /action=--rollback/);
});

test('bootstrap regression: old checkout with compose build is not executed', () => {
  // Simulates server still on 1B tree: running old deploy.sh would build.
  // CI bootstrap must checkout first so the new script runs instead.
  const work = mkdtempSync(join(tmpdir(), 'arsnova-bootstrap-'));
  mkdirSync(join(work, 'scripts'), { recursive: true });
  writeFileSync(
    join(work, 'scripts', 'deploy.sh'),
    `#!/usr/bin/env bash
set -euo pipefail
echo "OLD_1B_SCRIPT"
# Simulate the legacy command. Compose can discover a real project above TMPDIR.
echo "docker compose build"
`,
  );
  chmodSync(join(work, 'scripts', 'deploy.sh'), 0o755);

  const newTree = mkdtempSync(join(tmpdir(), 'arsnova-bootstrap-new-'));
  mkdirSync(join(newTree, 'scripts'), { recursive: true });
  writeFileSync(
    join(newTree, 'scripts', 'deploy.sh'),
    `#!/usr/bin/env bash
set -euo pipefail
echo "NEW_1C_SCRIPT"
echo "compose pull app pdf-worker"
`,
  );
  chmodSync(join(newTree, 'scripts', 'deploy.sh'), 0o755);

  // Without bootstrap: old script would run
  const without = spawnSync('bash', [join(work, 'scripts', 'deploy.sh')], {
    encoding: 'utf8',
    cwd: work,
  });
  assert.equal(without.status, 0, without.stderr);
  assert.match(without.stdout, /OLD_1B_SCRIPT\ndocker compose build/);

  // With bootstrap-equivalent swap (checkout replaces tree), new script runs
  unlinkSync(join(work, 'scripts', 'deploy.sh'));
  copyFileSync(join(newTree, 'scripts', 'deploy.sh'), join(work, 'scripts', 'deploy.sh'));
  chmodSync(join(work, 'scripts', 'deploy.sh'), 0o755);
  const withBootstrap = spawnSync('bash', [join(work, 'scripts', 'deploy.sh')], {
    encoding: 'utf8',
    cwd: work,
  });
  assert.equal(withBootstrap.status, 0, withBootstrap.stderr);
  assert.match(withBootstrap.stdout, /NEW_1C_SCRIPT/);
  assert.doesNotMatch(withBootstrap.stdout + withBootstrap.stderr, /OLD_1B/);
});

function listMarkdownFiles(dir) {
  const out = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...listMarkdownFiles(full));
    } else if (entry.isFile() && entry.name.endsWith('.md')) {
      out.push(full);
    }
  }
  return out;
}

test('ops docs use prod-compose / digest-deploy, not bare compose or server build', () => {
  const files = [
    ...listMarkdownFiles(join(repoRoot, 'docs')),
    join(repoRoot, 'CONTRIBUTING.md'),
    join(repoRoot, '.env.production.example'),
  ];

  // Relativ, absolut oder per Variable: -f docker-compose.prod.yml /
  // -f $APP_DIR/docker-compose.prod.yml / -f /home/.../docker-compose.prod.yml
  const directCompose =
    /docker\s+compose\s+-f\s+(?:["']?)(?:\$\{?\w+\}?\/|\.\/|\/)?(?:\S*?\/)?docker-compose\.prod\.yml/;
  const serverBuild = /build\s+--pull\s+app/;

  // Sanity: Pattern muss auch variable/absolute Pfade erkennen.
  assert.match(
    'docker compose -f $APP_DIR/docker-compose.prod.yml --env-file $APP_DIR/.env.production',
    directCompose,
  );
  assert.match(
    'docker compose -f /home/deploy/arsnova.eu/docker-compose.prod.yml --env-file .env.production',
    directCompose,
  );

  const violations = [];
  for (const file of files) {
    const text = readFileSync(file, 'utf8');
    const rel = relative(repoRoot, file);
    if (directCompose.test(text)) {
      violations.push(`${rel}: direct docker-compose.prod.yml invocation`);
    }
    if (serverBuild.test(text)) {
      violations.push(`${rel}: server build --pull app`);
    }
    // Normalize markdown, then drop explicit "kein … compose build" prose.
    const normalized = text.replace(/`([^`]+)`/g, '$1').replace(/\*\*([^*]+)\*\*/g, '$1');
    const withoutNegation = normalized.replace(
      /kein(?:e|en)?\s+(?:docker\s+build\s*\/\s*)?compose\s+build/gi,
      '',
    );
    if (/\b(?:docker\s+)?compose\s+build\b/i.test(withoutNegation)) {
      violations.push(`${rel}: compose build command`);
    }
  }

  assert.deepEqual(
    violations,
    [],
    `production docs must use ./scripts/prod-compose.sh or digest deploy:\n${violations.join('\n')}`,
  );
});

for (const scenario of [
  {
    name: 'ARM64-Rollout',
    arch: 'arm64',
    disableLlm: false,
    failure: '',
    steps: 'check mode rollback deploy up encoder-false smoke',
  },
  {
    name: 'amd64-Rollout',
    arch: 'amd64',
    disableLlm: true,
    failure: '',
    steps: 'check mode rollback deploy up encoder-true smoke',
  },
  {
    name: 'spaCy-Plattformkonflikt',
    arch: 'amd64',
    disableLlm: true,
    failure: 'platform',
    steps: 'check mode',
  },
  {
    name: 'Smoke erfolgreich mit blockiertem Ergebnisverzeichnis',
    failure: '',
    reportBlocked: true,
    steps: 'check mode rollback deploy up encoder-false smoke',
  },
  {
    name: 'E5-Probe in Replikat B schlägt nach State-Rotation fehl',
    arch: 'amd64',
    disableLlm: true,
    failure: 'encoder',
    steps: 'check mode rollback deploy up encoder-true drain --rollback up smoke',
  },
  { name: 'konkurrierender Topologiewechsel', failure: 'lock', steps: '' },
  { name: 'fehlende Nginx-Rechte', failure: 'check', steps: 'check' },
  {
    name: 'unvollständiger Digest-Deploy',
    failure: 'deploy',
    steps: 'check mode rollback deploy drain --recover up smoke',
  },
  {
    name: 'amd64 darf nicht gegen die Produktionsdomain prüfen',
    arch: 'amd64',
    failure: 'domain',
    steps: '',
  },
  {
    name: 'amd64 mit falschem laufendem App-Digest',
    arch: 'amd64',
    failure: 'digest',
    steps: 'check mode rollback deploy up encoder-false drain --rollback up smoke',
  },
  {
    name: 'ARM64-Smoke schlägt nach State-Rotation fehl',
    arch: 'arm64',
    disableLlm: true,
    failure: 'smoke',
    steps: 'check mode rollback deploy up encoder-true smoke drain --rollback up smoke',
  },
  {
    name: 'amd64-Smoke schlägt nach State-Rotation fehl',
    arch: 'amd64',
    disableLlm: true,
    failure: 'smoke',
    steps: 'check mode rollback deploy up encoder-true smoke drain --rollback up smoke',
  },
]) {
  test(`Release und Smoke-Ergebnis unter einer Sperre: ${scenario.name}`, (t) => {
    const work = mkdtempSync(join(tmpdir(), 'arsnova-release-'));
    t.after(() => rmSync(work, { recursive: true, force: true }));
    const stateDir = join(work, '.deploy-state');
    mkdirSync(stateDir);
    mkdirSync(join(work, 'scripts', 'deploy'), { recursive: true });
    mkdirSync(join(work, 'deploy', 'production'), { recursive: true });
    const mockBin = join(work, 'bin');
    mkdirSync(mockBin);
    const steps = join(work, 'steps');
    const lock = join(work, '.arsnova-prod-operation.lock');
    if (scenario.failure === 'lock') mkdirSync(lock);
    if (scenario.reportBlocked) mkdirSync(join(stateDir, 'public-smoke.state'));
    const deployLibs = [
      'lib-operation-lock.sh',
      'lib-deploy-state.sh',
      'lib-image-ref.sh',
      'lib-arch.sh',
      'lib-llm-policy.sh',
      'release.sh',
    ];
    for (const name of deployLibs) {
      copyFileSync(
        join(repoRoot, 'scripts', 'deploy', name),
        join(work, 'scripts', 'deploy', name),
      );
    }
    copyFileSync(
      join(repoRoot, 'deploy', 'production', 'nginx-pools.sh'),
      join(work, 'deploy', 'production', 'nginx-pools.sh'),
    );
    writeFileSync(join(work, 'scripts/verify-production-serving.mjs'), '');
    writeFileSync(join(work, 'deploy/text-analysis-readiness.mjs'), '');
    writeFileSync(
      join(work, 'scripts/prune_videos.py'),
      `import os, sys
from pathlib import Path
assert Path('.arsnova-prod-operation.lock/release-pid').read_text().strip() == str(os.getppid())
assert sys.argv[1:] == ['${RUNNER_SHA_B}', '${RUNNER_SHA_A}']
with open(os.environ['TEST_STEPS'], 'a') as log:
    print('prune', file=log)
if os.environ['TEST_PRUNE_ERROR'] == '1':
    sys.exit(1)
`,
    );
    const prodEnv = join(work, '.env.production');
    const localConfig = 'OPEN_WEIGHT_LLM_URL=http://10.0.0.20:8080\nQA_SUMMARY_ENABLED=true\n';
    writeFileSync(prodEnv, `OPEN_WEIGHT_LLM_ENABLED=true\n${localConfig}`, { mode: 0o600 });
    writeRunnerSnapshot(stateDir, 'current.state', RUNNER_IMAGE_A, RUNNER_SHA_A);
    writeRunnerSnapshot(stateDir, 'target.state', RUNNER_IMAGE_B, RUNNER_SHA_B);

    writeFileSync(
      join(work, 'scripts/prod-replicas.sh'),
      `#!/bin/bash
set -eu
source "$ARSNOVA_RELEASE_LOCK_LIB"
if [[ "$1" != mode ]]; then lock_operation "$DEPLOY_DIR"; fi
printf '%s\\n' "$1" >> "$TEST_STEPS"
if [[ "$1" == "$TEST_FAILURE" ]]; then exit 19; fi
if [[ "$1" == mode ]]; then printf 'dual\\n'; fi
`,
    );
    writeFileSync(
      join(work, 'scripts/deploy.sh'),
      `#!/bin/bash
set -eu
source "$DEPLOY_DIR/scripts/deploy/lib-operation-lock.sh"
lock_operation "$DEPLOY_DIR"
step=\${1:-deploy}
printf '%s\\n' "$step" >> "$TEST_STEPS"
if [[ "$step" == "$TEST_FAILURE" ]]; then exit 18; fi
case "$step" in
  deploy)
    test "$DEPLOY_REQUIRE_SPACY" = true
    test "$DEPLOY_REQUIRE_ENCODER" = true
    cp "$DEPLOY_DIR/.deploy-state/current.state" "$DEPLOY_DIR/.deploy-state/previous.state"
    cp "$DEPLOY_DIR/.deploy-state/target.state" "$DEPLOY_DIR/.deploy-state/current.state"
    ;;
  --rollback)
    test -z "\${DEPLOY_REQUIRE_SPACY:-}"
    test -z "\${DEPLOY_REQUIRE_ENCODER:-}"
    if [[ "$DEPLOY_DISABLE_PRIVATE_LLM" == true ]]; then
      grep -qx OPEN_WEIGHT_LLM_ENABLED=false "$DEPLOY_DIR/.env.production"
    fi
    cp "$DEPLOY_DIR/.deploy-state/previous.state" "$DEPLOY_DIR/.deploy-state/current.state"
    rm "$DEPLOY_DIR/scripts/deploy/lib-operation-lock.sh" "$DEPLOY_DIR/scripts/verify-production-serving.mjs"
    ;;
esac
`,
    );
    writeFileSync(
      join(mockBin, 'git'),
      `#!/bin/bash
case "$1" in
  show) cat "$DEPLOY_DIR/scripts/deploy/lib-operation-lock.sh" ;;
  checkout) test -f "$DEPLOY_DIR/.arsnova-prod-operation.lock/release-pid" ;;
  *) exit 17 ;;
esac
`,
      { mode: 0o755 },
    );
    writeFileSync(
      join(mockBin, 'docker'),
      `#!/bin/bash
set -eu
case "$1" in
  inspect)
    if [[ "$TEST_FAILURE" == digest ]]; then
      printf '%s\\n' '${RUNNER_IMAGE_A}'
    else
      sed -n 's/^IMAGE=//p' "$DEPLOY_DIR/.deploy-state/current.state"
    fi
    ;;
  info) printf '%s\\n' "$TEST_ARCH" ;;
  pull) ;;
  image)
    if [[ "$*" == *Architecture* ]]; then
      if [[ "\${!#}" == "$DEPLOY_SPACY_IMAGE" && "$TEST_FAILURE" == platform ]]; then
        printf 'arm64\\n'
      else
        printf '%s\\n' "$TEST_ARCH"
      fi
    fi
    ;;
  exec)
    test -f "$DEPLOY_DIR/.arsnova-prod-operation.lock/release-pid"
    if [[ "$*" == *--encoder-release* ]]; then
      printf 'encoder-%s\\n' "\${!#}" >> "$TEST_STEPS"
      if [[ "$TEST_FAILURE" == encoder ]]; then exit 16; fi
      exit 0
    fi
    printf 'smoke\\n' >> "$TEST_STEPS"
    if [[ "$TEST_FAILURE" == smoke && ! -f "$TEST_STEPS.smoke-failed" ]]; then
      touch "$TEST_STEPS.smoke-failed"
      exit 16
    fi
    ;;
  *) exit 15 ;;
esac
`,
      { mode: 0o755 },
    );

    const result = spawnSync('bash', [join(work, 'scripts/deploy/release.sh')], {
      cwd: work,
      env: {
        ...process.env,
        DEPLOY_DIR: work,
        DEPLOY_IMAGE: RUNNER_IMAGE_B,
        DEPLOY_SPACY_IMAGE: RUNNER_IMAGE_D,
        DEPLOY_ENCODER_IMAGE: ENCODER_RELEASE,
        DEPLOY_SHA: RUNNER_SHA_B,
        DEPLOY_SMOKE_URL:
          scenario.arch === 'amd64' && scenario.failure !== 'domain'
            ? 'https://arsnova.click'
            : 'https://arsnova.eu',
        DEPLOY_RUN_KEY: '12345-2',
        ARSNOVA_REQUIRED_DEPLOY_ARCH: scenario.arch ?? 'arm64',
        TEST_ARCH: scenario.arch ?? 'arm64',
        DEPLOY_DISABLE_PRIVATE_LLM: String(scenario.disableLlm === true),
        TEST_FAILURE: scenario.failure,
        TEST_STEPS: steps,
        TEST_PRUNE_ERROR: scenario.reportBlocked ? '1' : '0',
        PATH: `${mockBin}:${process.env.PATH}`,
      },
      encoding: 'utf8',
    });
    assert.equal(
      result.status,
      scenario.failure === 'check' ? 19 : scenario.failure ? 1 : 0,
      result.stderr,
    );
    assert.equal(
      existsSync(steps) ? readFileSync(steps, 'utf8').trim().replaceAll('\n', ' ') : '',
      scenario.failure ? scenario.steps : scenario.steps + ' prune',
      result.stderr,
    );
    if (scenario.reportBlocked) {
      assert.match(result.stderr, /Videoarchiv konnte nicht vollständig bereinigt werden/);
    } else {
      assert.doesNotMatch(result.stderr, /Videoarchiv konnte nicht vollständig bereinigt werden/);
    }
    if (scenario.failure === 'domain') {
      assert.match(result.stderr, /HTTPS-Testziel passt nicht zur CI-Architektur/);
    }
    if (scenario.failure === 'digest') {
      assert.match(result.stderr, /laufende App-Digest weicht/);
      assert.match(result.stderr, /Automatischer Rollback abgeschlossen/);
    }
    if (scenario.failure === 'platform') {
      assert.match(result.stderr, /Image-Architektur arm64.*Docker-Hostarchitektur amd64/);
    }
    assert.equal(existsSync(lock), scenario.failure === 'lock');

    const reporter = join(repoRoot, 'scripts/deploy/report-public-smoke.sh');
    const report = (attempt = '12345-2', sha = RUNNER_SHA_B) =>
      spawnSync('bash', [reporter], {
        encoding: 'utf8',
        env: { ...process.env, DEPLOY_DIR: work, DEPLOY_SHA: sha, DEPLOY_RUN_KEY: attempt },
      });
    const smokeResult = report();
    if (!scenario.failure && !scenario.reportBlocked) {
      assert.equal(smokeResult.status, 0, smokeResult.stderr);
      assert.match(smokeResult.stdout, /Smoke-Test für diesen Release bestanden/);
      const staleAttempt = report('12345-1');
      assert.equal(staleAttempt.status, 1);
      assert.match(staleAttempt.stderr, /Kein gültiges öffentliches Smoke-Ergebnis/);
      const wrongSha = report('12345-2', RUNNER_SHA_A);
      assert.equal(wrongSha.status, 1);
      assert.match(wrongSha.stderr, /Kein gültiges öffentliches Smoke-Ergebnis/);
    } else {
      assert.equal(smokeResult.status, 1);
      assert.match(
        smokeResult.stderr,
        ['smoke', 'digest'].includes(scenario.failure)
          ? /Öffentlicher HTTPS-Smoke-Test fehlgeschlagen/
          : /Kein öffentliches Smoke-Ergebnis vorhanden/,
      );
    }
    assert.equal(
      readFileSync(prodEnv, 'utf8'),
      `OPEN_WEIGHT_LLM_ENABLED=${scenario.disableLlm && scenario.failure !== 'platform' ? 'false' : 'true'}\n${localConfig}`,
    );
    assert.deepEqual(
      readSnapshot(join(stateDir, 'current.state')),
      scenario.failure
        ? { image: RUNNER_IMAGE_A, sha: RUNNER_SHA_A }
        : { image: RUNNER_IMAGE_B, sha: RUNNER_SHA_B },
    );
  });
}

test('private LLM-Abschaltung schreibt einmalig eine maßgebliche Einstellung und erhält andere Werte', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'arsnova-off-llm-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = join(dir, '.env.production');
  const disabled = 'OPEN_WEIGHT_LLM_ENABLED=false\nQA_SUMMARY_ENABLED=true\n';
  const lib = join(repoRoot, 'scripts/deploy/lib-llm-policy.sh');
  for (const original of [
    'OPEN_WEIGHT_LLM_ENABLED=true\nQA_SUMMARY_ENABLED=true\nOPEN_WEIGHT_LLM_ENABLED = "true"\n',
    'QA_SUMMARY_ENABLED=true\n',
  ]) {
    writeFileSync(file, original);
    const run = () =>
      bash('source "$LLM_LIB"; disable_private_llm "$ENV_FILE"', {
        LLM_LIB: lib,
        ENV_FILE: file,
      });
    const first = run();
    assert.equal(first.status, 0, first.stderr);
    assert.deepEqual(
      readFileSync(file, 'utf8').trim().split('\n').sort(),
      disabled.trim().split('\n').sort(),
    );
    assert.equal(fileMode(file), '600');
    const retry = run();
    assert.equal(retry.status, 0, retry.stderr);
    assert.equal(readFileSync(file, 'utf8').split('OPEN_WEIGHT_LLM_ENABLED=').length, 2);
  }
});
