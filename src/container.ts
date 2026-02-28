/**
 * ─── Dependency Injection Container ─────────────────────────────────────────
 *
 * DECISION: Manual DI container instead of a framework (InversifyJS, tsyringe).
 *
 * WHY?
 *   - Zero runtime dependencies — no reflect-metadata, no decorators
 *   - Fully type-safe: `resolve<T>(key)` returns the exact type
 *   - Explicit wiring: all dependencies are visible in one file
 *   - Easy to understand in a code review / interview walkthrough
 *
 * WHEN TO USE A DI FRAMEWORK?
 *   - Large teams (50+ services) where auto-wiring saves time
 *   - NestJS projects (DI is built-in and idiomatic)
 *   - When decorator-based DI is a team convention
 *
 * HOW THIS WORKS:
 *   1. `singleton()` — lazy-initialized, one instance per app lifetime
 *   2. `register()` — new instance on every `resolve()` call
 *   3. `resolve()` — type-safe retrieval
 *   4. Composition root in `src/container.ts` wires everything together
 * ─────────────────────────────────────────────────────────────────────────────
 */

type Factory<T> = () => T;

interface Registration<T> {
  factory: Factory<T>;
  singleton: boolean;
  instance?: T;
}

class Container {
  private registrations = new Map<string, Registration<unknown>>();

  /**
   * Register a transient factory — new instance per resolve().
   */
  register<T>(key: string, factory: Factory<T>): void {
    this.registrations.set(key, { factory, singleton: false });
  }

  /**
   * Register a singleton factory — lazy-initialized, one instance forever.
   */
  singleton<T>(key: string, factory: Factory<T>): void {
    this.registrations.set(key, { factory, singleton: true });
  }

  /**
   * Resolve a dependency by key.
   * Returns the concrete type — caller must know what they're asking for.
   */
  resolve<T>(key: string): T {
    const registration = this.registrations.get(key) as
      | Registration<T>
      | undefined;

    if (!registration) {
      throw new Error(
        `[DI] No registration found for "${key}". Did you forget to register it in container.ts?`,
      );
    }

    if (registration.singleton) {
      if (!registration.instance) {
        registration.instance = registration.factory();
      }
      return registration.instance;
    }

    return registration.factory();
  }

  /**
   * Check if a key is registered (useful for optional dependencies).
   */
  has(key: string): boolean {
    return this.registrations.has(key);
  }

  /**
   * Clear all registrations (useful in tests).
   */
  reset(): void {
    this.registrations.clear();
  }
}

// ── Composition Root ────────────────────────────────────────────────────────

import { UserRepository } from './repositories/user.repository';
import { UserService } from './services/user.service';
import { AuthService } from './services/auth.service';
import { CacheService } from './services/cache.service';
import { EventBus } from './services/event-bus.service';
import { JobQueue } from './jobs/queue';
import { UserController } from './controllers/user.controller';
import { AuthController } from './controllers/auth.controller';

export const container = new Container();

// Infrastructure
container.singleton('cache', () => new CacheService());
container.singleton('eventBus', () => new EventBus());
container.singleton('jobQueue', () => {
  const queue = new JobQueue(container.resolve<EventBus>('eventBus'));
  return queue;
});

// Repositories
container.singleton('userRepository', () => new UserRepository());

// Services (depend on repositories)
container.singleton(
  'userService',
  () => new UserService(container.resolve('userRepository')),
);
container.singleton(
  'authService',
  () => new AuthService(container.resolve('userRepository')),
);

// Controllers (depend on services)
container.register(
  'userController',
  () => new UserController(container.resolve('userService')),
);
container.register(
  'authController',
  () => new AuthController(container.resolve('authService')),
);
