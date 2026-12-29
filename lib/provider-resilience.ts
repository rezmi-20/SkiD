/**
 * Provider-failure resilience primitives.
 *
 * External providers (AI, payments, uploads, maps, Turnstile) must never take
 * the core service down with them. Callers use these helpers to:
 *  - bound how long a provider call may block a request (timeout),
 *  - stop hammering a failing provider (circuit breaker),
 *  - degrade to a safe local fallback instead of failing user workflows.
 *
 * Circuit breaker state is in-memory per server instance. That matches the
 * current rate-limit scope; a shared store (e.g. Redis) is the scaling path.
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

const ISO_DATE_PLACEHOLDER_PREFIX = "__DS_DATE_";

/**
 * Remove sensitive values before text leaves the system to an external
 * provider. Fayda FINs, phone numbers (both 09/07 and +251 formats), email
 * addresses, and long digit runs (account/card-like numbers) must never be sent
 * to an external AI provider — while preserving genuine ISO calendar dates
 * (`YYYY-MM-DD`) used by contract risk checks.
 */
export function redactSensitiveText(text: string): string {
  const preservedDates: string[] = [];
  const withDatesProtected = text.replace(/\b(20\d{2}|19\d{2})-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])\b/g, (match) => {
    const idx = preservedDates.push(match) - 1;
    return `${ISO_DATE_PLACEHOLDER_PREFIX}${idx}__`;
  });

  const redacted = withDatesProtected
    .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, "[email removed]")
    .replace(/(\+?251|0)?[79]\d{8}\b/g, "[phone removed]")
    .replace(/\b\d[\d -]{7,}\d\b/g, "[number removed]");

  return redacted.replace(/__DS_DATE_(\d+)__/g, (_m, i) => preservedDates[Number(i)] || "");
}
