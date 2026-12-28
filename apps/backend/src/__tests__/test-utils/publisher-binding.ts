const id = '91000000-0000-4000-8000-000000000001';
export const publisherBinding = {
  publishedVersionId: id,
  quizId: id,
  workspaceId: id,
  policyRevision: 1,
  profileVersion: 1,
  revision: 1,
  mode: 'NONE',
  rules: {
    results: { retention: 'NONE', laterExport: false },
    resumeAfterClose: { teacher: false, participant: false },
    features: { peerInstruction: true, editorialAccess: true },
    reveal: 'HOST',
    creation: 'EDITORIAL',
  },
  adjustments: { selection: true, order: true, timer: true, presentation: true },
  options: { selection: [id] },
};
