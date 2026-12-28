import { disconnectDatabase } from './db';
import { runPublisherOperation } from './lib/publisherOperations';

// Genau ein Auftrag je stdin. Keine Kennwörter in Argumenten oder Fehlerausgaben.
async function main() {
  if (process.stdin.isTTY || !process.env['DATABASE_URL']) throw new Error();
  let body = '';
  process.stdin.setEncoding('utf8');
  for await (const chunk of process.stdin) {
    body += chunk;
    if (body.length > 16384) throw new Error();
  }
  process.stdout.write(JSON.stringify(await runPublisherOperation(JSON.parse(body))) + '\n');
}

void main()
  .catch(() => {
    console.error(
      'Verlagsauftrag abgelehnt. Eingabe, Instanz und letzte aktive Verwaltung prüfen.',
    );
    process.exitCode = 1;
  })
  .finally(disconnectDatabase);
