import { coreText, type Job } from '@splatia/core';
import { mobileText } from '../../i18n/mobileText';

/** One line about a generation, e.g. "Generation (quick preview): running (45%)". */
export function jobLabel(job: Job): string {
  const core = coreText();
  // Servers older than the quality choice always made the final one.
  const quality = core.quality[job.quality ?? 'final'];
  const line = mobileText().generation(
    quality,
    core.jobStatus[job.status],
    Math.round(job.progress * 100),
  );
  return job.error ? `${line} — ${job.error}` : line;
}
