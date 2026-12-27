import { afterEach, expect, it, vi } from 'vitest';
import { cases, checkRole } from '../scripts/model-cases.js';
import { makeMatcherOutputSchema, JudgeResponseSchema } from '../src/lib/schemas.js';

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

const match = {
  answer: 'TEST-1',
  confidence: 0.99,
  summary: 'The worker disk is full.',
  candidates: [{ articleId: 'TEST-1', evidence: 'worker disk is full', reasoning: 'No free space.' }],
};

it.each(cases)('requests native $role output from $id', async ({ id, role, provider }) => {
  const openai = provider === 'openai';
  vi.stubEnv(provider.toUpperCase() + '_AUTH', 'api');
  vi.stubEnv(openai ? 'OPENAI_API_KEY' : 'ANTHROPIC_API_KEY', 'mock-key');
  const output = role === 'matcher' ? match : { explains: true, reason: 'The disk is full.' };
  const request = vi.fn(async (_url: string, _init: RequestInit) =>
    Response.json(
      openai
        ? {
            id: 'resp_test',
            model: id,
            created_at: 1700000000,
            status: 'completed',
            output: [
              {
                type: 'message',
                id: 'msg_1',
                role: 'assistant',
                status: 'completed',
                content: [{ type: 'output_text', text: JSON.stringify(output), annotations: [] }],
              },
            ],
            usage: { input_tokens: 1, output_tokens: 1, total_tokens: 2 },
          }
        : {
            id: 'msg_test',
            type: 'message',
            role: 'assistant',
            model: id,
            content: [{ type: 'text', text: JSON.stringify(output) }],
            stop_reason: 'end_turn',
            stop_sequence: null,
            usage: { input_tokens: 1, output_tokens: 1 },
          },
    ),
  );
  vi.stubGlobal('fetch', request);
  await checkRole({ id, role, provider });
  expect(request).toHaveBeenCalledTimes(1);
  const [url, options] = request.mock.calls[0]!;
  expect(String(url)).toBe(
    openai ? 'https://api.openai.com/v1/responses' : 'https://api.anthropic.com/v1/messages',
  );
  const body = JSON.parse(String(options.body));
  expect(body.model).toBe(id);
  expect(openai ? body.reasoning?.effort : body.output_config?.effort).toBe('low');
  const format = openai ? body.text.format : body.output_config.format;
  expect(format.type).toBe('json_schema');
  const schema = format.schema;
  expect(schema.additionalProperties).toBe(false);
  expect(schema.required.sort()).toEqual(Object.keys(output).sort());
  if (role === 'matcher') expect(schema.properties.answer.enum).toContain('TEST-1');
  else expect(JSON.stringify(body.messages ?? body.input)).not.toContain('TEST-1');
});

it('rejects invalid role responses without coercion', () => {
  const schema = makeMatcherOutputSchema(['TEST-1']);
  expect(schema.safeParse({ ...match, summary: ' ' }).success).toBe(false);
  expect(schema.safeParse({ ...match, confidence: '1' }).success).toBe(false);
  expect(JudgeResponseSchema.safeParse({ explains: 'false', reason: 'No.' }).success).toBe(false);
  expect(JudgeResponseSchema.safeParse({ explains: true, reason: ' ' }).success).toBe(false);
  expect(JudgeResponseSchema.safeParse({ explains: true, reason: 'OK.', articleId: 'TEST-1' }).success).toBe(
    false,
  );
});

it.each(['matcher', 'judge'] as const)(
  'forwards attempt cancellation and rejects substitutions for %s',
  async (role) => {
    const { Agent } = await import('@mastra/core/agent');
    const { tier3Deps } = await import('../src/mastra/workflows/resolve-ticket.js');
    const { parseResolveArgs } = await import('../src/lib/config.js');
    const { parseTicket } = await import('../src/lib/parse.js');
    vi.stubEnv('OPENAI_AUTH', 'api');
    const config = parseResolveArgs(
      [
        'tickets.json',
        '--tiers',
        '3',
        '--judge',
        'auto',
        '--matcher-model',
        role === 'matcher' ? 'openai/gpt-6-luna' : 'openai/gpt-6.3-astra',
        '--judge-model',
        role === 'judge' ? 'openai/gpt-6-luna' : 'openai/gpt-6.3-astra',
      ],
      { OPENAI_API_KEY: 'mock' },
    );
    const deps = tier3Deps(
      config,
      {},
      { position: 1, ticketId: 'T', primaryMs: 0, stageMs: {}, calls: [] },
      'primary',
    );
    const ticket = parseTicket({ ticket_info: 'worker disk is full' }, 1);
    const article = {
      id: 'TEST-1',
      title: 'Disk',
      category: 'Storage',
      symptoms: 'No space',
      root_cause: 'Full disk',
    };
    const controller = new AbortController();
    const call = () =>
      role === 'matcher'
        ? deps.match({ ticket, articles: [article] }, controller.signal)
        : deps.judge!(
            { ticket, symptoms: article.symptoms, root_cause: article.root_cause },
            controller.signal,
          );
    const object = role === 'matcher' ? match : { explains: true, reason: 'Disk full.' };
    const generate = vi.spyOn(Agent.prototype, 'generate');
    try {
      for (const modelId of [
        'gpt-6-luna-2026-01-30',
        'gpt-6-luna-20260130',
        'gpt-6-luna',
        'different-model',
        'gpt-6-luna-preview',
      ]) {
        generate.mockResolvedValueOnce({ finishReason: 'stop', object, response: { modelId } } as never);
        if (modelId === 'different-model' || modelId.endsWith('preview'))
          await expect(call()).rejects.toThrow(/model/i);
        else expect((await call()).modelId).toBe(modelId);
      }
      const firstCall: readonly unknown[] = generate.mock.calls[0]!;
      const { abortSignal: signal } = firstCall[1] as { abortSignal: AbortSignal };
      expect(signal?.aborted).toBe(false);
      controller.abort();
      expect(signal?.aborted).toBe(true);
    } finally {
      generate.mockRestore();
    }
  },
);
