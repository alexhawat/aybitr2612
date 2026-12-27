import { ConfigError, parseEvalArgs, type RunConfig } from '../lib/config.js';

/** Node leaves variables already supplied by the process unchanged. */
export function loadEnvironment() {
  try {
    process.loadEnvFile();
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT')
      throw new ConfigError('Cannot read the environment file');
  }
  return process.env;
}

export async function parseEvaluation(argv: readonly string[], env: NodeJS.ProcessEnv) {
  if (!argv.includes('--local-subscription')) return parseEvalArgs(argv, env);
  const path = '../local/diagnostics.js';
  const diagnostics = await import(path).catch(() => {
    throw new ConfigError('Local subscription diagnostics unavailable');
  });
  return parseEvalArgs(argv, env, diagnostics.developmentModels);
}

/** Check every selected chat provider once, including all model comparison arms. */
export async function preflightSubscriptions(config: RunConfig) {
  if (!config.localSubscription) return 0;
  const models = [...config.matcherModels, ...config.judgeModels];
  try {
    // Keep the optional local transport outside the resolver's static dependency graph.
    const path = '../local/subscription.js';
    const local = await import(path);
    for (const provider of ['openai', 'anthropic'] as const) {
      if (!models.some((id) => id.startsWith(provider + '/'))) continue;
      if (process.env[provider.toUpperCase() + '_AUTH']?.trim() === 'subscription')
        await local.checkLogin(provider);
    }
    return local.installLocalSubscription(config);
  } catch {
    throw new ConfigError('Check your local subscription CLI installation and login');
  }
}
