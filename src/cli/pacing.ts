// Conservative local default after 429s with serial, back-to-back Codex CLI calls.
export const CODEX_INTERVAL_MS = 16_000;

/** One worker only. Wait before the attempt timer starts, including before repairs and judge calls. */
export function serialPacer(intervalMs: number) {
  let next = 0;
  return async () => {
    const delay = next - performance.now();
    if (delay > 0) await new Promise<void>((done) => setTimeout(done, delay));
    next = performance.now() + intervalMs;
  };
}
