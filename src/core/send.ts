import { buildRequest } from './build';
import type { ApiRequest } from './request';
import { withHeaders } from './rules';

export type ApiResponse = {
  status: number;
  statusText: string;
  /** Set when a redirect led somewhere else. */
  finalUrl?: string;
  headers: [string, string][];
  contentType: string;
  body: Blob;
  durationMs: number;
  notes: string[];
};

export class NetworkError extends Error {}

/** The caller makes sure the extension has access to the host first. */
export async function send(request: ApiRequest, signal: AbortSignal = new AbortController().signal): Promise<ApiResponse> {
  const { url, init, ruleHeaders, notes } = buildRequest(request);
  let started = 0;

  try {
    const response = await withHeaders(url, ruleHeaders, signal, () => {
      started = performance.now();
      return fetch(url, { ...init, signal, cache: 'no-store' });
    });
    const body = await response.blob();
    return {
      status: response.status,
      statusText: response.statusText,
      ...(response.redirected && { finalUrl: response.url }),
      headers: [...response.headers],
      contentType: response.headers.get('content-type') ?? '',
      body,
      durationMs: performance.now() - started,
      notes,
    };
  } catch (error) {
    if (signal.aborted) throw error;
    if (error instanceof TypeError) throw new NetworkError(error.message, { cause: error });
    throw error;
  }
}
