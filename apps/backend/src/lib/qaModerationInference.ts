import { OPEN_WEIGHT_LLM_SCHEMA_VERSION, type QaModerationProfile } from '@arsnova/shared-types';
import { runOpenWeightLlm } from './openWeightLlmClient';

export function runQaModerationInference(
  profile: QaModerationProfile,
  text: string,
  signal: AbortSignal | undefined,
) {
  return runOpenWeightLlm(
    { schemaVersion: OPEN_WEIGHT_LLM_SCHEMA_VERSION, taskType: 'moderation_hints', profile, text },
    { signal },
  );
}
