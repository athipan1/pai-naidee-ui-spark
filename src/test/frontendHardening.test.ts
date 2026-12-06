import { describe, expect, it, vi } from 'vitest';
import { createAppQueryClient, HttpStatusError, shouldRetryRead } from '@/shared/utils/queryPolicy';
import { RateLimitError } from '@/shared/utils/retryAfter';
import { getClientFailures, installClientDiagnostics, recordClientFailure } from '@/shared/utils/clientDiagnostics';

describe('frontend release safety policy', () => {
  it.each([400, 401, 403, 404, 409, 422, 429])('does not retry HTTP %s', status => {
    expect(shouldRetryRead(0, new HttpStatusError(status, 'request failed'))).toBe(false);
  });
  it('bounds transient read retries and respects cancellation or rate limits', () => {
    expect(shouldRetryRead(0, new HttpStatusError(503, 'unavailable'))).toBe(true);
    expect(shouldRetryRead(0, new HttpStatusError(408, 'timeout'))).toBe(true);
    expect(shouldRetryRead(3, new HttpStatusError(503, 'unavailable'))).toBe(false);
    expect(shouldRetryRead(1, new Error('network'), 1)).toBe(false);
    expect(shouldRetryRead(0, new RateLimitError(Date.now() + 1000))).toBe(false);
    expect(shouldRetryRead(0, new DOMException('cancelled', 'AbortError'))).toBe(false);
    expect(shouldRetryRead(0, new Error('Attraction not found'))).toBe(false);
  });
  it('never retries a failed mutation by default', async () => {
    const client = createAppQueryClient();
    const mutationFn = vi.fn().mockRejectedValue(new Error('ambiguous network failure'));
    const options = client.defaultMutationOptions({ mutationFn });
    const mutation = client.getMutationCache().build(client, options);
    await expect(mutation.execute(undefined)).rejects.toThrow('ambiguous network failure');
    expect(mutationFn).toHaveBeenCalledTimes(1);
    client.clear();
  });
  it('keeps only bounded, non-sensitive diagnostic categories and timestamps', () => {
    for (let i = 0; i < 60; i++) recordClientFailure('render');
    const stop = installClientDiagnostics(window);
    window.dispatchEvent(new Event('vite:preloadError'));
    stop();
    const entries = getClientFailures();
    expect(entries).toHaveLength(50);
    expect(entries.at(-1)?.kind).toBe('chunk-load');
    expect(entries.every(entry => Object.keys(entry).sort().join(',') === 'kind,timestamp')).toBe(true);
    window.dispatchEvent(new Event('vite:preloadError'));
    expect(getClientFailures()).toEqual(entries);
  });
});
