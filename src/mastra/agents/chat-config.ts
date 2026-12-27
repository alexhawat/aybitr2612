/**
 * Settings shared by the matcher and judge, and the seam for the local
 * subscription transport.
 *
 * The resolver talks to models through Mastra agents with an API key. A
 * second, local-only transport (src/local/) can be registered here for testing
 * with a personal subscription. Nothing in this folder imports it.
 */
import type { z } from 'zod';

export const CHAT_EFFORT = 'low' as const;
export type Provider = 'openai' | 'anthropic';
export type AuthMode = 'api' | 'subscription';

/** A chat model reached through a locally signed-in command-line tool. */
export type LocalAgent = { provider: Provider; id: string; instructions: string };

export interface LocalTransport {
  respond(
    agent: LocalAgent,
    input: unknown,
    schema: z.ZodObject,
    signal?: AbortSignal,
  ): Promise<{ object: unknown; modelId?: string; usage?: unknown }>;
}

export function authMode(provider: Provider): AuthMode {
  const name = provider.toUpperCase() + '_AUTH';
  const mode = process.env[name]?.trim() || 'api';
  if (mode !== 'api' && mode !== 'subscription') throw new Error(`Invalid ${name}`);
  return mode;
}

let localTransport: LocalTransport | undefined;

/** Called only by src/local/. Pass undefined to remove the transport. */
export function setLocalTransport(transport: LocalTransport | undefined): void {
  localTransport = transport;
}

export function getLocalTransport(): LocalTransport {
  if (!localTransport) {
    throw new Error(
      'Subscription mode is for local testing only and is not loaded. ' +
        'Use an API key, or start from a local entry point such as npm run smoke:models. ' +
        'See docs/specs/07-cli-and-config.md.',
    );
  }
  return localTransport;
}
