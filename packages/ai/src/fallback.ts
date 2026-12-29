import { describeFailure, ModelsFailedError, type ModelFailure } from "./failure";

export interface FallbackResult<T> {
  output: T;
  /** The model that answered. */
  model: string;
  /** The models that failed before it, in the order they were asked. */
  failures: ModelFailure[];
}

/**
 * Ask each model in turn until one answers. The next one is asked when the
 * provider failed: no credits, a refused key, a rate limit, an outage, no
 * connection. A bad request or an answer of the wrong shape ends it at the
 * first model, since that is not the provider's doing. Throws
 * `ModelsFailedError`, naming each model asked and why it failed.
 */
export async function withFallback<T>(
  models: readonly string[],
  ask: (model: string) => Promise<T>,
  options: { signal?: AbortSignal } = {},
): Promise<FallbackResult<T>> {
  if (models.length === 0) throw new Error("withFallback needs at least one model.");
  const failures: ModelFailure[] = [];
  let cause: unknown;

  for (const model of new Set(models)) {
    try {
      return { output: await ask(model), model, failures };
    } catch (error) {
      // The caller gave up, so the model did not fail and no other is wanted.
      if (options.signal?.aborted) throw error;
      const failure = describeFailure(model, error);
      failures.push(failure);
      cause = error;
      if (failures.length === 1 && failure.kind === "other") break;
    }
  }
  throw new ModelsFailedError(failures, { cause });
}
