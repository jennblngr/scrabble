/**
 * Fixed-window counters kept in memory: the backend is a single process, and
 * losing the counts on a restart only gives everyone a fresh window.
 */
export interface RateLimit {
  /** Events allowed per window. */
  max: number;
  windowMs: number;
}

interface Window {
  count: number;
  resetAt: number;
}

const MAX_KEY_LENGTH = 200;

export class RateLimiter {
  private readonly windows = new Map<string, Window>();

  constructor(private readonly limit: RateLimit) {
    // Forget the windows that ran out, so the map only holds recent callers.
    setInterval(() => this.sweep(), limit.windowMs).unref();
  }

  /** Counts one event for `key`. False once the key has used up its window. */
  hit(key: string): boolean {
    const window = this.current(key);
    window.count++;
    return window.count <= this.limit.max;
  }

  /** Whether `key` has used up its window, without counting anything. */
  isBlocked(key: string): boolean {
    return this.current(key).count >= this.limit.max;
  }

  private current(rawKey: string): Window {
    const key = rawKey.slice(0, MAX_KEY_LENGTH);
    const now = Date.now();
    let window = this.windows.get(key);
    if (!window || window.resetAt <= now) {
      window = { count: 0, resetAt: now + this.limit.windowMs };
      this.windows.set(key, window);
    }
    return window;
  }

  private sweep() {
    const now = Date.now();
    for (const [key, window] of this.windows) {
      if (window.resetAt <= now) this.windows.delete(key);
    }
  }
}

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

export const TOO_MANY_REQUESTS = "Trop de tentatives, réessaie plus tard.";

/** Every HTTP request, per client address. */
export const requestLimiter = new RateLimiter({ max: 300, windowMs: MINUTE });
/** Failed logins, per client address and per targeted username. */
export const loginFailuresByIp = new RateLimiter({ max: 10, windowMs: 15 * MINUTE });
export const loginFailuresByUsername = new RateLimiter({ max: 20, windowMs: 15 * MINUTE });
/** Opening or accepting an invitation link (no session needed), per client address. */
export const invitationUseLimiter = new RateLimiter({ max: 30, windowMs: 15 * MINUTE });
/** What a logged-in player can repeat, per player. */
export const invitationCreationLimiter = new RateLimiter({ max: 10, windowMs: HOUR });
export const gameCreationLimiter = new RateLimiter({ max: 20, windowMs: HOUR });
export const pushSubscriptionLimiter = new RateLimiter({ max: 20, windowMs: HOUR });
/** Socket events of any kind, and chat messages among them, per player. */
export const socketEventLimiter = new RateLimiter({ max: 120, windowMs: 10_000 });
export const chatLimiter = new RateLimiter({ max: 10, windowMs: 10_000 });
