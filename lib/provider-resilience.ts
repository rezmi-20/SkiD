/**
 * Provider-failure resilience primitives.
 *
 * External providers (AI, payments, uploads, maps) must never be able to
 * take the whole service down with them. Callers use these helpers to:
 *  - bound how long a provider call may block a request (timeout),
 *  - stop hammering a failing provider (circuit breaker),
 *  - degrade to a local fallback instead of erroring the user flow.
 *
 * The circuit breaker state is in-memory per server instance. That is a
 * deliberate best-effort design for the current scale (same trade-off as the
 * existing upload rate limit); a shared store is the documented upgrade path.
 */

export class ProviderUnavailableError extends Error {
  provider: string;

  constructor(provider: string, message?: string) {
    super(message || `${provider} is temporarily unavailable.`);
    this.name = "ProviderUnavailableError";
    this.provider = provider;
  }
}

/** Reject if `promise` does not settle within `timeoutMs`. */
export async function withTimeout<T>(
  provider: string,
  promise: Promise<T>,
  timeoutMs: number,
): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_resolve, reject) => {
        timer = setTimeout(
          () => reject(new ProviderUnavailableError(provider, `${provider} timed out.`)),
          timeoutMs,
        );
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export interface CircuitBreakerOptions {
  /** Consecutive failures before the circuit opens. Default 3. */
  failureThreshold?: number;
  /** How long the circuit stays open before a trial call. Default 60s. */
  cooldownMs?: number;
  /** Injectable clock for tests. */
  now?: () => number;
}

/**
 * Minimal circuit breaker: after `failureThreshold` consecutive failures,
 * calls fail fast with ProviderUnavailableError for `cooldownMs`, then one
 * trial call is allowed through. A success closes the circuit again.
 */
export class CircuitBreaker {
  private failures = 0;
  private openedAt: number | null = null;
  private failureThreshold: number;
  private cooldownMs: number;
  private now: () => number;
  private provider: string;

  constructor(provider: string, options: CircuitBreakerOptions = {}) {
    this.provider = provider;
    this.failureThreshold = options.failureThreshold ?? 3;
    this.cooldownMs = options.cooldownMs ?? 60_000;
    this.now = options.now ?? Date.now;
  }

  get state(): "closed" | "open" | "half-open" {
    if (this.openedAt === null) return "closed";
    return this.now() - this.openedAt >= this.cooldownMs ? "half-open" : "open";
  }

  async run<T>(operation: () => Promise<T>): Promise<T> {
    if (this.state === "open") {
      throw new ProviderUnavailableError(
        this.provider,
        `${this.provider} circuit is open after repeated failures.`,
      );
    }
    try {
      const result = await operation();
      this.failures = 0;
      this.openedAt = null;
      return result;
    } catch (error) {
      this.failures += 1;
      if (this.failures >= this.failureThreshold) {
        this.openedAt = this.now();
      }
      throw error;
    }
  }
}

/**
 * Remove sensitive values before text leaves the system to an external
 * provider. Fayda FINs, phone numbers, email addresses and long digit runs
 * (account/card-like numbers) must never be sent to an AI provider.
 */
export function redactSensitiveText(text: string): string {
  return text
    .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, "[email removed]")
    .replace(/(\+?251|0)?9\d{8}\b/g, "[phone removed]")
    .replace(/\b\d[\d -]{7,}\d\b/g, "[number removed]");
}
