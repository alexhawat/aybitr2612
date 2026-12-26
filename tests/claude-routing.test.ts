import { ModelRouterLanguageModel } from '@mastra/core/llm';
import { afterEach, expect, it, vi } from 'vitest';

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

it.each(['claude-sonnet-5-6', 'claude-opus-5-6'] as const)(
  'forwards %s and an explicit JSON schema through the Mastra router',
  async (id) => {
    vi.stubEnv('ANTHROPIC_API_KEY', 'mock-key');
    const request = vi.fn(async (_url: string, _init: RequestInit) => Response.json({
      id: 'msg_test', type: 'message', role: 'assistant', model: id,
      content: [{ type: 'text', text: '{"ok":true}' }],
      stop_reason: 'end_turn', stop_sequence: null, usage: { input_tokens: 1, output_tokens: 1 },
    }));
    vi.stubGlobal('fetch', request);
    const model = new ModelRouterLanguageModel(`anthropic/${id}`);
    const result = await model.doGenerate({
      prompt: [{ role: 'user', content: [{ type: 'text', text: 'Test' }] }],
      responseFormat: {
        type: 'json',
        schema: {
          type: 'object', properties: { ok: { type: 'boolean' } },
          required: ['ok'], additionalProperties: false,
        },
      },
    });
    const [url, options] = request.mock.calls[0]!;
    expect(String(url)).toBe('https://api.anthropic.com/v1/messages');
    expect(JSON.parse(String(options.body))).toMatchObject({
      model: id, output_config: { format: { type: 'json_schema', schema: { required: ['ok'] } } },
    });
    expect(result).toMatchObject({ content: [{ type: 'text', text: '{"ok":true}' }] });
  },
);
