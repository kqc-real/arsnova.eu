import type { SessionExportDTO } from './schemas.js';

// Shared by the export controls, the CSV and the PDF cover.
const labels = {
  de: [
    'Durchlauf',
    'Abgeschlossen',
    'Teilweise bearbeitet',
    'Mit Punkten',
    'Fehlend',
    'Zeit abgelaufen',
    'Bonusliste mit Codes, Pseudonymen, Rängen und Punkten einschließen',
    'Freigegebene Beiträge aus dem Q&A-Kanal einschließen',
    'Frage',
    'Teilnahmen',
    'Team',
    'Stärken',
    'Klärungsbedarf',
  ],
  en: [
    'Quiz run',
    'Completed',
    'Partially attempted',
    'With points',
    'Missing',
    'Timed out',
    'Include bonus codes, pseudonyms, ranks and points',
    'Include approved posts from the Q&A channel',
    'Question',
    'Participants',
    'Team',
    'Strengths',
    'Needs clarification',
  ],
  fr: [
    'Session de quiz',
    'Terminés',
    'Partiellement traités',
    'Avec points',
    'Sans réponse',
    'Temps écoulé',
    'Inclure les codes bonus, pseudonymes, classements et points',
    'Inclure les contributions approuvées du canal Q&R',
    'Question',
    'Participations',
    'Équipe',
    'Points forts',
    'À clarifier',
  ],
  es: [
    'Ronda del cuestionario',
    'Completados',
    'Parcialmente respondidos',
    'Con puntos',
    'Sin respuesta',
    'Tiempo agotado',
    'Incluir códigos de bonificación, seudónimos, puestos y puntos',
    'Incluir las publicaciones aprobadas del canal de preguntas',
    'Pregunta',
    'Participaciones',
    'Equipo',
    'Fortalezas',
    'Por aclarar',
  ],
  it: [
    'Sessione del quiz',
    'Completati',
    'Parzialmente svolti',
    'Con punti',
    'Senza risposta',
    'Tempo scaduto',
    'Includi codici bonus, pseudonimi, posizioni e punti',
    'Includi gli interventi approvati del canale domande',
    'Domanda',
    'Partecipazioni',
    'Squadra',
    'Punti di forza',
    'Da chiarire',
  ],
} as const;
export function quizRunReportLabels(locale: string) {
  const key = locale.split('-')[0];
  const [
    run,
    completed,
    partial,
    competition,
    missing,
    timeout,
    bonus,
    qa,
    question,
    participants,
    team,
    strength,
    focus,
  ] = labels[key as keyof typeof labels] ?? labels.en;
  return {
    run,
    completed,
    partial,
    competition,
    missing,
    timeout,
    bonus,
    qa,
    question,
    participants,
    team,
    strength,
    focus,
  };
}

export function quizRunReportMetadata(data: SessionExportDTO, locale: string) {
  if (!data.quizRunId) return [];
  const l = quizRunReportLabels(locale);
  return [
    [l.run, [data.quizRunId, data.origin, data.pacingMode, data.feedbackMode].join(' · ')],
    ...(data.publisher ? [[data.publisher.name, data.publisher.domain]] : []),
    [l.completed, String(data.completedCount ?? 0)],
    [l.partial, String(data.partialCount ?? 0)],
    [l.competition, String(data.competitionCount ?? 0)],
  ];
}

export function quizRunCsvRows(data: SessionExportDTO, locale: string) {
  if (!data.quizRunId) return [];
  const l = quizRunReportLabels(locale);
  const quote = (s: string) => '"' + s.replace(/^([\s]*[=+@-])/, "'$1").replaceAll('"', '""') + '"';
  const rows = [
    ...quizRunReportMetadata(data, locale),
    ['Quiz', data.quizName],
    ['Session', data.sessionCode, data.finishedAt],
    [l.participants, String(data.participantCount)],
    [l.question, 'R1', 'R2', l.missing, l.timeout],
    ...data.questions.map((q) =>
      [
        q.questionOrder + 1,
        q.round1ParticipantCount ?? 0,
        q.round2ParticipantCount ?? 0,
        q.missingCount ?? 0,
        q.timeoutCount ?? 0,
      ].map(String),
    ),
  ];
  if (data.teamMode && data.teamLearningProfiles?.length) {
    rows.push([l.team, l.participants, l.focus, l.strength]);
    for (const profile of data.teamLearningProfiles) {
      if (profile.memberCount < 5) continue;
      const scores = (entries: typeof profile.focusQuestions) =>
        entries
          .map(
            (entry) =>
              entry.questionOrder +
              1 +
              ' · ' +
              entry.correctPercentage.toLocaleString(locale, { maximumFractionDigits: 0 }) +
              ' %',
          )
          .join(' / ');
      rows.push([
        profile.teamName,
        String(profile.memberCount),
        scores(profile.focusQuestions),
        scores(profile.strengthQuestions),
      ]);
    }
  }
  if (data.includeQa)
    rows.push(
      [l.qa],
      ...(data.qaQuestions ?? []).map((q) => [String(q.order), q.text, String(q.upvoteCount)]),
    );
  if (data.includeBonus) rows.push([l.bonus]);
  return rows.map((row) => row.map(quote).join(';'));
}
