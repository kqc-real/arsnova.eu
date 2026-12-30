set -euo pipefail
test "$(id -un)" = deploy
test "$(uname -m)" = x86_64
cd /home/deploy/arsnova.eu
test -e .arsnova-prod-operation.lock/amd64-public-test-916
for unit in arsnova-backup.service arsnova-restore-check.service;do
 if sudo -n -l /usr/bin/systemctl start "$unit" >/dev/null 2>&1;then echo "CHECK $unit start delegated";else echo "CHECK $unit start not delegated";fi
done
if test -r /etc/arsnova-backup/backup.env;then echo 'CHECK backup config accessible';else echo 'CHECK backup config private or absent';fi
for p in /var/lib/arsnova-backup/last-success /var/lib/arsnova-backup/last-restore-check; do if test -r "$p"; then echo "CHECK current receipt readable"; else echo "CHECK receipt unavailable";fi; done
test "$(docker inspect -f '{{.State.Running}}' arsnova-v3-postgres)" = true
docker exec arsnova-v3-postgres sh -ec 'pg_isready -U "$POSTGRES_USER" -d "$POSTGRES_DB" >/dev/null'
echo 'CHECK original database ready'
if crontab -l 2>/dev/null | grep -Eq 'arsnova-backup|restic|pg_dump';then echo 'CHECK user timer present';else echo 'CHECK no user backup timer';fi
if test -f "$HOME/.config/arsnova-backup/backup.env";then echo 'CHECK private user backup profile available';else echo 'CHECK no user backup profile';fi
