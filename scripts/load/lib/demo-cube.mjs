/** Each group of ten splits 4–4 between 27 and 26. The first five voters report high confidence. */
const choices = ['27', '27', '27', '26', '26', '27', '19', '26', '26', '54'];

export function demoCubeVote(answers, participantIndex) {
  const index = participantIndex % choices.length;
  const text = choices[index];
  const answer = answers.find((option) => option.text.trim() === text);
  if (!answer) throw new Error(`Missing cube answer: ${text}`);
  return { answerId: answer.id, highConfidence: index < 5 };
}
