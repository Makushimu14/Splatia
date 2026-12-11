import { describe, expect, it } from 'vitest';
import { jobLabel } from '../src/features/projects/jobLabel';

describe('jobLabel', () => {
  it('names the chosen quality and the progress', () => {
    expect(
      jobLabel({ id: 'j', projectId: 'p', status: 'running', progress: 0.454, quality: 'fast' }),
    ).toBe('Generation (quick preview): running (45%)');
  });

  it('adds the error of a failed generation', () => {
    expect(
      jobLabel({
        id: 'j',
        projectId: 'p',
        status: 'failed',
        progress: 0.2,
        quality: 'final',
        error: 'GPU full',
      }),
    ).toBe('Generation (best quality): failed (20%) — GPU full');
  });

  it('counts a job from an older server as best quality', () => {
    expect(jobLabel({ id: 'j', projectId: 'p', status: 'succeeded', progress: 1 })).toBe(
      'Generation (best quality): succeeded (100%)',
    );
  });
});
