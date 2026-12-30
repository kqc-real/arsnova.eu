#!/usr/bin/env bash
# arsnova.eu: minütliche Frist- und HTTPS-Prüfung mit ilert, ohne Ausgabe von Zugangsdaten.
set -euo pipefail
export PATH=/usr/bin:/bin
umask 077
cd /home/deploy/.arsnova-eu-stage4
test "$(id -un)" = deploy
test "$(stat -c '%U:%a' .)" = deploy:700
exec 8>check.lock
flock -n 8 || exit 75
read_probe(){
  test "$(stat -c '%U:%a' reader.secret 2>/dev/null)" = deploy:600 || return 1
  test ! -L reader.secret || return 1
  { cat reader.secret; cat retention-status.sql; } | timeout --kill-after=3s 18s docker exec -i arsnova-v3-postgres sh -ec '
    IFS= read -r PGPASSWORD
    export PGPASSWORD PGAPPNAME=arsnova-eu-retention PGCONNECT_TIMEOUT=5
    export PGOPTIONS="-c default_transaction_read_only=on -c statement_timeout=10000 -c lock_timeout=2000"
    exec psql -X -w -qAt -v ON_ERROR_STOP=1 -h postgres -p 5432 -U arsnova_publisher_retention -d "$POSTGRES_DB"
  ' 2>/dev/null
}
if ! sample=$(read_probe); then sample=""; fi
umask 077
state=arsnova-eu-retention
args=(--arsnova-eu-https)
case "${1:-}" in
  "") ;;
  --dry-run) args+=(--dry-run) ;;
  --probe-failure) state=arsnova-eu-fristen-test; args=(); sample="" ;;
  --probe-recovery) state=arsnova-eu-fristen-test; args=() ;;
  *) exit 2 ;;
esac
status=0
result=$(printf '%s' "$sample" | env -i PATH=/usr/bin:/bin MONITORING_INSTANCE="$state" MONITORING_ILERT_CONFIG="$PWD/ilert.json" timeout --kill-after=2s 26s python3 -IB arsnova_monitor_ilert.py --publisher-retention "${args[@]}" 2>/dev/null) || status=$?
if test "$state" != arsnova-eu-retention || test "${1:-}" = --dry-run; then
  printf '%s\n' "$result"
  exit "$status"
fi
printf '%s' "$result" | python3 -IB -c '
import json,sys,time,os
from pathlib import Path
entry={"at":int(time.time()),"deliveryOk":False,"dryRun":False}
try:
    r=json.load(sys.stdin)
    assert sys.argv[1]=="0" and r["observedLevel"] in ("ok","warning","critical") and r["activeLevel"] in ("ok","warning","critical")
    entry.update(deliveryOk=True,level=r["observedLevel"],active=r["activeLevel"],event=r["notification"],https=r["https"])
except Exception:
    entry.update(level="critical",active="unknown",event="delivery_failed")
path=Path("ilert-history.json")
try:
    prior=json.loads(path.read_text())
    if not isinstance(prior,list):prior=[]
except (ValueError,OSError):prior=[]
tmp=Path("ilert-history.tmp")
tmp.write_text(json.dumps(prior[-59:]+[entry])+"\n")
os.replace(tmp,path)
print(json.dumps(entry))
sys.exit(0 if entry["deliveryOk"] else 1)
' "$status"
