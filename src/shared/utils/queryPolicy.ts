import { QueryClient } from '@tanstack/react-query';
import { RateLimitError } from './retryAfter';

export class HttpStatusError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
    this.name = 'HttpStatusError';
  }
}

// Bound read retries, but never repeat a known permanent client error,
// a rate-limited request, or a deliberately cancelled request.
export function shouldRetryRead(count: number, error: unknown, maxRetries = 3): boolean {
  if (count >= maxRetries || error instanceof RateLimitError) return false;
  if (error instanceof HttpStatusError) return error.status === 408 || error.status >= 500;
  if (typeof DOMException !== 'undefined' && error instanceof DOMException && error.name === 'AbortError') return false;
  if (error instanceof Error && (error.name === 'AbortError' || /not found/i.test(error.message))) return false;
  return true;
}

export function createAppQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 5 * 60 * 1000,
        gcTime: 10 * 60 * 1000,
        retry: (count, error) => shouldRetryRead(count, error),
        refetchOnWindowFocus: true,
        refetchOnReconnect: true,
      },
      // Writes can be non-idempotent. Individual callers may opt in only
      // after verifying server-side idempotency.
      mutations: { retry: 0 },
    },
  });
}
