/**
 * ─── Generic Base Repository ────────────────────────────────────────────────
 *
 * DECISION: Generic abstract repository with TypeScript generics.
 *
 * THIS DEMONSTRATES:
 *   - **Generics with constraints**: `TEntity extends BaseEntity` ensures all
 *     entities have timestamps
 *   - **Interface segregation**: IReadRepository + IWriteRepository can be
 *     split for CQRS patterns
 *   - **Repository pattern**: data access is isolated — swap from in-memory
 *     to PostgreSQL by implementing the same interface
 *
 * WHY AN INTERFACE, NOT JUST A CLASS?
 *   - Interfaces define the CONTRACT, implementations fulfill it
 *   - Tests can provide a mock that satisfies the interface
 *   - Multiple implementations (in-memory, PostgreSQL, MongoDB) are possible
 *   - The service layer depends on the interface, not the implementation
 *     (Dependency Inversion Principle)
 * ─────────────────────────────────────────────────────────────────────────────
 */

import type { BaseEntity, PaginationParams } from '../types';

/**
 * Generic repository interface — every entity repository implements this.
 *
 * TEntity: the full entity type (e.g., UserEntity)
 * TId:     the entity's ID type (branded string for type safety)
 * TCreate: the DTO for creating an entity
 */
export interface IRepository<
  TEntity extends BaseEntity,
  TId,
  TCreate,
> {
  findById(id: TId): Promise<TEntity | null>;
  findAll(pagination: PaginationParams): Promise<{ data: TEntity[]; total: number }>;
  create(data: TCreate): Promise<TEntity>;
  update(id: TId, data: Partial<TEntity>): Promise<TEntity | null>;
  delete(id: TId): Promise<boolean>;
}
