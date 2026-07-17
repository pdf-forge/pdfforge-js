import { PDFForgeError } from './errors.js';

interface FetchOptions {
  retries: number;
  timeout: number;
  fetchFn: typeof fetch;
}

export async function fetchWithRetry(
  url: string,
  init: RequestInit,
  options: FetchOptions,
): Promise<Response> {
  let lastError: Error | undefined;

  for (let attempt = 0; attempt <= options.retries; attempt++) {
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), options.timeout);

      const response = await options.fetchFn(url, {
        ...init,
        signal: controller.signal,
      });

      clearTimeout(timeoutId);

      // Don't retry 4xx — only 5xx
      if (response.status < 500) return response;

      // 5xx: retry if attempts remain
      if (attempt < options.retries) {
        await sleep(backoff(attempt));
        continue;
      }

      return response;
    } catch (err) {
      lastError = err as Error;
      if (attempt < options.retries) {
        await sleep(backoff(attempt));
        continue;
      }
    }
  }

  if (lastError?.name === 'AbortError') {
    throw new PDFForgeError('timeout', 'Request timed out', 0);
  }

  throw new PDFForgeError(
    'network_error',
    `Network request failed: ${lastError?.message || 'unknown'}`,
    0,
  );
}

function backoff(attempt: number): number {
  return Math.min(500 * Math.pow(2, attempt), 5000);
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
