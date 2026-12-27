import { afterEach, beforeEach, expect, it, vi } from 'vitest';

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

const path = '../src/lib/retry.js';
const { withRetries } = await import(path).catch((error: unknown) => ({
  withRetries: () => {
    throw error;
  },
}));

it.fails('retries 429 after one second and counts the successful attempt [green after W4]', async () => {
  const request = vi.fn().mockRejectedValueOnce({ status: 429 }).mockResolvedValue('done');
  const pending = withRetries(request);
  await vi.advanceTimersByTimeAsync(999);
  expect(request).toHaveBeenCalledTimes(1);
  await vi.advanceTimersByTimeAsync(1);
  expect(await pending).toEqual({ ok: true, value: 'done', attempts: 2 });
  expect(vi.getTimerCount()).toBe(0);
});

it.fails('does not retry 401, refusal or programming errors [green after W4]', async () => {
  for (const error of [{ statusCode: 401 }, new Error('refusal'), new TypeError('invalid input')]) {
    const request = vi.fn().mockRejectedValue(error);
    expect(await withRetries(request)).toEqual({ ok: false, error, attempts: 1 });
    expect(request).toHaveBeenCalledTimes(1);
  }
});

it.fails('limits transient failures to two retries at one and two seconds [green after W4]', async () => {
  const request = vi
    .fn()
    .mockRejectedValueOnce({ status: 408 })
    .mockRejectedValueOnce({ cause: { code: 'ECONNRESET' } })
    .mockRejectedValue({ statusCode: 503 });
  const pending = withRetries(request);
  await vi.advanceTimersByTimeAsync(2999);
  expect(request).toHaveBeenCalledTimes(2);
  await vi.advanceTimersByTimeAsync(1);
  expect(await pending).toMatchObject({ ok: false, attempts: 3, error: { statusCode: 503 } });
});

it.fails(
  'cancels a hung attempt at the deadline and gives the retry a fresh signal [green after W4]',
  async () => {
    const signals: AbortSignal[] = [];
    const pending = withRetries(async (signal: AbortSignal) => {
      signals.push(signal);
      if (signals.length === 1) return new Promise<never>(() => {});
      return 'done';
    });
    await vi.advanceTimersByTimeAsync(29_999);
    expect(signals[0]?.aborted).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(signals[0]?.aborted).toBe(true);
    await vi.advanceTimersByTimeAsync(1000);
    expect(await pending).toEqual({ ok: true, value: 'done', attempts: 2 });
    expect(signals[1]?.aborted).toBe(false);
  },
);

it.fails('honours cancellation before, during and between attempts [green after W4]', async () => {
  for (const elapsed of [-1, 5, 15]) {
    const controller = new AbortController();
    if (elapsed < 0) controller.abort();
    const request = vi.fn(() => new Promise<never>(() => {}));
    const pending = withRetries(request, { timeoutMs: 10, signal: controller.signal });
    if (elapsed >= 0) {
      await vi.advanceTimersByTimeAsync(elapsed);
      controller.abort();
    }
    const attempts = elapsed < 0 ? 0 : 1;
    expect(await pending).toMatchObject({ ok: false, attempts, error: controller.signal.reason });
    expect(request).toHaveBeenCalledTimes(attempts);
    expect(vi.getTimerCount()).toBe(0);
  }
});
