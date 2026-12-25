/**
 * The Mastra instance. Workflows, agents, storage and tracing are registered
 * here as their build stages land.
 */
import { Mastra } from '@mastra/core';

export const mastra = new Mastra({});
