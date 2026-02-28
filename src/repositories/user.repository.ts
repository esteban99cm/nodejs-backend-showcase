/**
 * ─── User Repository (In-Memory) ────────────────────────────────────────────
 *
 * DECISION: In-memory implementation of IRepository for the demo.
 *
 * IN PRODUCTION, THIS WOULD BE:
 *   - PostgreSQL with parameterized queries (SQL injection protection)
 *   - Connection pooled (pg.Pool with max: 20, idle timeout: 30s)
 *   - Transactions for multi-step operations (BEGIN/COMMIT/ROLLBACK)
 *   - Indexes on frequently queried columns (email has UNIQUE index)
 *
 * WHY IN-MEMORY FOR THIS DEMO?
 *   - Zero setup: clone and run, no Docker/DB required
 *   - Same interface: swap to `UserPostgresRepository implements IRepository`
 *   - Proves the architecture: business logic doesn't care about storage
 *
 * DATABASE MIGRATION STRATEGY:
 *   1. Use a migration tool (knex, TypeORM, Flyway)
 *   2. Backward-compatible changes only in each migration
 *   3. Expand-and-contract for breaking changes:
 *      Migration 1: ADD new_column → Migration 2: copy data → Migration 3: DROP old_column
 *   4. Run migrations BEFORE deploying new code
 *   5. Every migration is versioned and idempotent
 * ─────────────────────────────────────────────────────────────────────────────
 */

import { randomUUID } from 'node:crypto';
import type { IRepository } from './base.repository';
import type { UserEntity, CreateUserDTO, UserListResult } from '../types';
import { UserId, type PaginationParams } from '../types';

export class UserRepository
  implements IRepository<UserEntity, string, CreateUserDTO & { password: string }>
{
  private store = new Map<string, UserEntity>();

  async create(data: CreateUserDTO & { password: string }): Promise<UserEntity> {
    const now = new Date().toISOString();
    const user: UserEntity = {
      id: UserId(randomUUID()),
      name: data.name,
      email: data.email,
      password: data.password,
      role: data.role ?? 'user',
      createdAt: now,
      updatedAt: now,
    };

    this.store.set(user.id, user);
    return { ...user };
  }

  async findById(id: string): Promise<UserEntity | null> {
    const user = this.store.get(id);
    return user ? { ...user } : null;
  }

  async findByEmail(email: string): Promise<UserEntity | null> {
    for (const user of this.store.values()) {
      if (user.email === email) return { ...user };
    }
    return null;
  }

  async findAll(pagination: PaginationParams): Promise<UserListResult> {
    const all = Array.from(this.store.values());
    const total = all.length;
    const start = (pagination.page - 1) * pagination.limit;
    const data = all.slice(start, start + pagination.limit);
    return { data, total };
  }

  async update(
    id: string,
    updates: Partial<UserEntity>,
  ): Promise<UserEntity | null> {
    const existing = this.store.get(id);
    if (!existing) return null;

    const updated: UserEntity = {
      ...existing,
      ...updates,
      id: existing.id, // Prevent ID override
      updatedAt: new Date().toISOString(),
    };

    this.store.set(id, updated);
    return { ...updated };
  }

  async delete(id: string): Promise<boolean> {
    return this.store.delete(id);
  }
}
