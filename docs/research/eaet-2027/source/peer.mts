// arsnova.eu bfc3a371f756578c1693480606809078f1be1a94 (MIT, see LICENSE)
// apps/backend/src/routers/session.ts L4226–4265
/** Bewertete Fragetypen, bei denen Runde 2 vom Peer-Instruction-Fenster abhaengt. */
function usesPeerInstructionCorrectnessWindow(questionType: QuestionType): boolean {
  return (
    questionType === 'SINGLE_CHOICE' ||
    questionType === 'MULTIPLE_CHOICE' ||
    questionType === 'MATCHING' ||
    questionType === 'ORDERING' ||
    questionType === 'CATEGORIZATION'
  );
}

function buildPeerInstructionSuggestion(
  questionType: QuestionType,
  currentRound: number,
  correctVoterCount: number | undefined,
  totalVotes: number,
  enabled?: boolean,
): PeerInstructionSuggestionDTO | undefined {
  if (enabled === false || currentRound !== 1 || totalVotes <= 0) {
    return undefined;
  }

  if (!usesPeerInstructionCorrectnessWindow(questionType)) {
    return undefined;
  }

  if (correctVoterCount === undefined) {
    return undefined;
  }

  // Exakte inklusive Grenzen ohne Rundungs- oder Prozentdarstellungsfehler.
  if (correctVoterCount * 3 < totalVotes || correctVoterCount * 3 > totalVotes * 2) {
    return undefined;
  }

  return {
    suggested: true,
    reason: 'CORRECTNESS_WINDOW',
  };
}

export { buildPeerInstructionSuggestion };
