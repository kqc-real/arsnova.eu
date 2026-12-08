import { DestroyRef, effect, type Injector } from '@angular/core';
import type { AnalyzeWordCloudOutput, AnalyzeWordCloudInput } from '@arsnova/shared-types';

type TopicSnapshot = Exclude<AnalyzeWordCloudInput['topicLabels'], 'preview' | undefined>;

function groupMembership(entry: AnalyzeWordCloudOutput['entries'][number]): string {
  return JSON.stringify(entry.members.map(({ sourceId }) => sourceId).sort());
}

export async function enrichCurrentTopicCloud<T extends AnalyzeWordCloudOutput>(options: {
  readonly base: T;
  readonly injector: Injector;
  readonly signal?: AbortSignal;
  readonly isCurrent: () => boolean;
  readonly isAvailable?: () => boolean;
  readonly matchFreetextGroupsByMembership?: boolean;
  readonly fetch: (snapshot: TopicSnapshot, signal: AbortSignal) => Promise<T>;
  readonly apply: (update: T) => void;
  readonly onPendingChange?: (pending: boolean) => void;
}): Promise<void> {
  const { base } = options;
  if (!base.topicLabelsPending || options.signal?.aborted || !options.isCurrent()) return;

  const lifetime = new AbortController();
  const signal = options.signal
    ? AbortSignal.any([lifetime.signal, options.signal])
    : lifetime.signal;
  const isAvailable = options.isAvailable ?? (() => true);
  let attempt: AbortController | undefined;
  let wake: (() => void) | undefined;
  const wakeIfWaiting = () => wake?.();
  const unregister = options.injector.get(DestroyRef).onDestroy(() => lifetime.abort());
  signal.addEventListener('abort', wakeIfWaiting);
  const watcher = effect(
    () => {
      if (!options.isCurrent()) {
        lifetime.abort();
      } else if (isAvailable()) {
        wakeIfWaiting();
      } else {
        attempt?.abort();
      }
    },
    { injector: options.injector },
  );

  try {
    while (!signal.aborted && options.isCurrent()) {
      if (!isAvailable()) {
        await new Promise<void>((resolve) => {
          wake = resolve;
        });
        wake = undefined;
        continue;
      }

      attempt = new AbortController();
      const requestSignal = AbortSignal.any([signal, attempt.signal]);
      let waiting = true;
      const stopWaiting = () => {
        if (!waiting) return;
        waiting = false;
        options.onPendingChange?.(false);
      };
      requestSignal.addEventListener('abort', stopWaiting, { once: true });
      options.onPendingChange?.(true);

      let result: T | undefined;
      try {
        result = await options.fetch({ snapshotHash: base.snapshotHash }, requestSignal);
      } catch {
        // A failed request completes the preview unless availability was lost.
      } finally {
        requestSignal.removeEventListener('abort', stopWaiting);
        stopWaiting();
        attempt = undefined;
      }

      if (signal.aborted || !options.isCurrent()) return;
      if (requestSignal.aborted || !isAvailable()) continue;

      if (result?.snapshotHash !== base.snapshotHash) {
        options.apply({ ...base, topicLabelsPending: false });
        return;
      }
      // A different backend process can produce new Freitext keys for the
      // same groups. Match by complete membership within the validated snapshot.
      const identifyGroup = options.matchFreetextGroupsByMembership
        ? groupMembership
        : (entry: AnalyzeWordCloudOutput['entries'][number]) => entry.key;
      const labels = new Map(
        result.entries.map((entry) => [
          identifyGroup(entry),
          { label: entry.label, labelOrigin: entry.labelOrigin },
        ]),
      );
      options.apply({
        ...base,
        topicLabelsPending: false,
        labelSettlement: result.labelSettlement,
        labelFallbackReason: result.labelFallbackReason,
        reuse: base.reuse || result.reuse ? { ...base.reuse, ...result.reuse } : undefined,
        labelModelId: result.labelModelId,
        labelModelVersion: result.labelModelVersion,
        labelPromptVersion: result.labelPromptVersion,
        entries: base.entries.map((entry) => ({
          ...entry,
          ...labels.get(identifyGroup(entry)),
        })),
      });
      return;
    }
  } finally {
    signal.removeEventListener('abort', wakeIfWaiting);
    watcher.destroy();
    unregister();
  }
}
