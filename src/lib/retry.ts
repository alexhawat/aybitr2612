/** Retry limits for a single logical request (spec 07). Disable SDK retries at the call site. */
export type RetryResult<T> =
  { ok: true; value: T; attempts: number } | { ok: false; error: unknown; attempts: number };

type Schedule = (ms: number, callback: () => void) => () => void;

export interface RetryOptions {
  timeoutMs?: number;
  signal?: AbortSignal;
  /** Start a timer and return its cancellation function. */
  schedule?: Schedule;
}

const startTimer: Schedule = (ms, callback) => {
  const timer = setTimeout(callback, ms);
  return () => clearTimeout(timer);
};

const networkCodes = new Set([
  'ECONNABORTED',
  'ECONNREFUSED',
  'ECONNRESET',
  'EHOSTUNREACH',
  'ENETUNREACH',
  'ENOTFOUND',
  'EAI_AGAIN',
  'EPIPE',
  'ETIMEDOUT',
  'UND_ERR_CONNECT_TIMEOUT',
  'UND_ERR_HEADERS_TIMEOUT',
  'UND_ERR_BODY_TIMEOUT',
  'UND_ERR_SOCKET',
]);

function transient(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const { status, statusCode, name, code, cause } = error as Record<string, unknown>;
  const http = statusCode ?? status;
  if (typeof http === 'number') return http === 408 || http === 429 || (http >= 500 && http < 600);
  if (name === 'TimeoutError' || name === 'APIConnectionError') return true;
  if (error instanceof TypeError && /^(fetch failed|connection failed)$/i.test(error.message)) return true;
  return networkFailure(code, cause);
}

function networkFailure(code: unknown, cause: unknown): boolean {
  if (typeof code === 'string' && networkCodes.has(code)) return true;
  return !!cause && typeof cause === 'object' && 'code' in cause && networkCodes.has(String(cause.code));
}

async function attempt<T>(
  request: (signal: AbortSignal) => Promise<T>,
  timeoutMs: number,
  schedule: Schedule,
  parent?: AbortSignal,
): Promise<T> {
  const controller = new AbortController();
  const signal = parent ? AbortSignal.any([controller.signal, parent]) : controller.signal;
  const cancel = schedule(timeoutMs, () =>
    controller.abort(new DOMException('Request timed out', 'TimeoutError')),
  );
  let reject!: (reason: unknown) => void;
  const promise = new Promise<never>((_, fail) => {
    reject = fail;
  });
  const onAbort = () => reject(signal.reason);
  signal.addEventListener('abort', onAbort);
  try {
    // A client that ignores its signal must still be bounded by the deadline.
    return await Promise.race([promise, request(signal)]);
  } finally {
    cancel();
    signal.removeEventListener('abort', onAbort);
  }
}

async function pause(ms: number, schedule: Schedule, signal?: AbortSignal) {
  let resolve!: () => void;
  const promise = new Promise<void>((done) => {
    resolve = done;
  });
  const cancel = schedule(ms, resolve);
  signal?.addEventListener('abort', resolve);
  await promise;
  cancel();
  signal?.removeEventListener('abort', resolve);
}

export async function withRetries<T>(
  request: (signal: AbortSignal) => Promise<T>,
  { timeoutMs = 30_000, signal, schedule = startTimer }: RetryOptions = {},
): Promise<RetryResult<T>> {
  let attempts = 0;
  while (!signal?.aborted) {
    attempts++;
    try {
      const value = await attempt(request, timeoutMs, schedule, signal);
      return { ok: true, value, attempts };
    } catch (error) {
      if (signal?.aborted) break;
      if (attempts === 3 || !transient(error)) return { ok: false, error, attempts };
      await pause(attempts * 1000, schedule, signal);
    }
  }
  return { ok: false, error: signal.reason, attempts };
}
