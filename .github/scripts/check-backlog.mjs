import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const priorities = ['🔴 Must', '🟡 Should', '🟢 Could'];
const states = ['✅ Fertig', '🔨 In Arbeit', '⬜ Offen', '🚫 Geschlossen', '❌ Blockiert'];

export function checkBacklog(markdown) {
  const lines = markdown.split(/\r?\n/);
  const header = lines.findIndex((line) =>
    /^\|\s*Epic\s*\|\s*Story\s*\|\s*Titel\s*\|\s*Prio\s*\|\s*Status\s*\|$/.test(line),
  );
  if (header < 0) throw new Error('Story-Übersicht fehlt');
  const ids = new Set();
  const counts = new Map([...priorities, ...states].map((label) => [label, 0]));
  const increment = (label) => counts.set(label, counts.get(label) + 1);
  for (const line of lines.slice(header + 2)) {
    if (!line.startsWith('|')) break;
    const columns = line.split(/(?<!\\)\|/).map((cell) => cell.trim());
    const [, epic, id, title, prio, state] = columns;
    const priority = priorities.find((label) => label.split(' ')[0] === prio);
    if (
      columns.length !== 7 ||
      columns.at(-1) ||
      !title ||
      !/^\d+\.\d+[a-z]*$/.test(id) ||
      id.split('.')[0] !== epic ||
      !priority ||
      !states.includes(state)
    )
      throw new Error('Ungültige Story-Zeile: ' + line);
    if (ids.has(id)) throw new Error('Doppelte Story: ' + id);
    ids.add(id);
    increment(priority);
    increment(state);
  }
  if (!ids.size) throw new Error('Story-Übersicht leer');
  const summary =
    '> **Statistik:** ' +
    priorities.map((label) => label + ' ' + counts.get(label)).join(' · ') +
    ' = **' +
    ids.size +
    ' Stories gesamt** (' +
    states.map((label) => '**' + counts.get(label) + '** ' + label).join(' · ') +
    ')';
  const actual = lines.filter((line) => line.startsWith('> **Statistik'));
  if (actual.length !== 1 || actual[0] !== summary)
    throw new Error('Backlog-Statistik stimmt nicht. Erwartet:\n' + summary);
  return summary;
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.log(checkBacklog(readFileSync(new URL('../../Backlog.md', import.meta.url), 'utf8')));
}
