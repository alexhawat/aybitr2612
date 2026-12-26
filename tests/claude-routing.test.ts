import { afterEach, expect, it, vi } from 'vitest';
import { cases, checkRole } from '../scripts/claude-cases.js';
import { makeMatcherOutputSchema, JudgeResponseSchema } from '../src/lib/schemas.js';

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

const match = {
  answer: 'TEST-1', confidence: 0.99, summary: 'The worker disk is full.',
  candidates: [{ articleId: 'TEST-1', evidence: 'worker disk is full', reasoning: 'No free space.' }],
};

it.each(cases)('requests native $role output from $id', async ({ id, role }) => {
  vi.stubEnv('ANTHROPIC_API_KEY', 'mock-key');
  const output = role === 'matcher' ? match : { explains: true, reason: 'The disk is full.' };
  const request = vi.fn(async (_url: string, _init: RequestInit) => Response.json({
    id: 'msg_test', type: 'message', role: 'assistant', model: id,
    content: [{ type: 'text', text: JSON.stringify(output) }],
    stop_reason: 'end_turn', stop_sequence: null, usage: { input_tokens: 1, output_tokens: 1 },
  }));
  vi.stubGlobal('fetch', request);
  await checkRole({ id, role });
  expect(request).toHaveBeenCalledTimes(1);
  const [url, options] = request.mock.calls[0]!;
  expect(String(url)).toBe('https://api.anthropic.com/v1/messages');
  const body = JSON.parse(String(options.body));
  expect(body.model).toBe(id);
  expect(body.output_config.format.type).toBe('json_schema');
  const schema = body.output_config.format.schema;
  expect(schema.additionalProperties).toBe(false);
  expect(schema.required.sort()).toEqual(Object.keys(output).sort());
  if (role === 'matcher') expect(schema.properties.answer.enum).toContain('TEST-1');
  else expect(JSON.stringify(body.messages)).not.toContain('TEST-1');
});

it('rejects invalid role responses without coercion', () => {
  const schema = makeMatcherOutputSchema(['TEST-1']);
  expect(schema.safeParse({ ...match, summary: ' ' }).success).toBe(false);
  expect(schema.safeParse({ ...match, confidence: '1' }).success).toBe(false);
  expect(JudgeResponseSchema.safeParse({ explains: 'false', reason: 'No.' }).success).toBe(false);
  expect(JudgeResponseSchema.safeParse({ explains: true, reason: ' ' }).success).toBe(false);
  expect(JudgeResponseSchema.safeParse({ explains: true, reason: 'OK.', articleId: 'TEST-1' }).success).toBe(false);
});
