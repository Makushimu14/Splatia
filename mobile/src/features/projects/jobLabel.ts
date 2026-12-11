import type { Job, Quality } from '@splatia/core';

const QUALITY_LABEL: Record<Quality, string> = {
  fast: 'quick preview',
  final: 'best quality',
};

/** One line about a generation, e.g. "Generation (quick preview): running (45%)". */
export function jobLabel(job: Job): string {
  // Servers older than the quality choice always made the final one.
  const quality = QUALITY_LABEL[job.quality ?? 'final'];
  const line = `Generation (${quality}): ${job.status} (${Math.round(job.progress * 100)}%)`;
  return job.error ? `${line} — ${job.error}` : line;
}
