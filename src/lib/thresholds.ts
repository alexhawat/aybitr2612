import current from '../../eval/thresholds.json';
import { ThresholdsFileSchema, type ThresholdsFile, type ThresholdSet } from './schemas.js';

const configured = ThresholdsFileSchema.parse(current);

/** Look up the actual model ID within a provider, independently for each stage. */
export function lookupThresholds<S extends keyof ThresholdSet>(
  stage: S,
  provider: string,
  modelId: string,
  file: ThresholdsFile = configured,
): ThresholdSet[S] {
  const entry = file.overrides.find(
    (o) => o.stage === stage && o.provider === provider && o.modelId === modelId,
  );
  // The discriminated schema ties the matched stage to its exact block.
  return { ...(entry?.values ?? file.default[stage]) } as ThresholdSet[S];
}
