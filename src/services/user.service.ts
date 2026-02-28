/**
 * ─── User Service ───────────────────────────────────────────────────────────
 *
 * DECISION: Framework-agnostic business logic layer.
 *
 * KEY PRINCIPLES:
 *   - No Express imports — this layer is pure business logic
 *   - No HTTP status codes — throws domain errors (NotFoundError, ConflictError)
 *   - No `req`/`res` objects — receives and returns plain data
 *   - Depends on abstractions (repository), not implementations
 *
 * WHY THIS MATTERS:
 *   - Testable: mock the repository, test business rules in isolation
 *   - Portable: if we migrate from Express to Fastify, this file doesn't change
 *   - Reusable: CLI scripts, background jobs, and GraphQL resolvers can all
 *     call the same service methods
 * ─────────────────────────────────────────────────────────────────────────────
 */

import bcrypt from 'bcrypt';
import { NotFoundError, ConflictError } from '../utils/errors';
import type { UserRepository } from '../repositories/user.repository';
import type {
  User,
  UserEntity,
  CreateUserDTO,
  UpdateUserDTO,
  PaginationParams,
} from '../types';

const SALT_ROUNDS = 10;

export class UserService {
  constructor(private readonly userRepository: UserRepository) {}

  async createUser(dto: CreateUserDTO): Promise<User> {
    // Business rule: email uniqueness
    const existing = await this.userRepository.findByEmail(dto.email);
    if (existing) {
      throw new ConflictError('Email already in use');
    }

    const hashedPassword = await bcrypt.hash(dto.password, SALT_ROUNDS);

    const user = await this.userRepository.create({
      ...dto,
      password: hashedPassword,
    });

    return this.sanitize(user);
  }

  async getUserById(id: string): Promise<User> {
    const user = await this.userRepository.findById(id);
    if (!user) throw new NotFoundError('User not found');
    return this.sanitize(user);
  }

  async getUsers(
    pagination: PaginationParams,
  ): Promise<{ data: User[]; total: number }> {
    const { data, total } = await this.userRepository.findAll(pagination);
    return { data: data.map((u) => this.sanitize(u)), total };
  }

  async updateUser(id: string, updates: UpdateUserDTO): Promise<User> {
    const existing = await this.userRepository.findById(id);
    if (!existing) throw new NotFoundError('User not found');

    // Business rule: if email changes, check uniqueness
    if (updates.email && updates.email !== existing.email) {
      const conflict = await this.userRepository.findByEmail(updates.email);
      if (conflict) throw new ConflictError('Email already in use');
    }

    const updated = await this.userRepository.update(id, updates);
    if (!updated) throw new NotFoundError('User not found');

    return this.sanitize(updated);
  }

  async deleteUser(id: string): Promise<void> {
    const deleted = await this.userRepository.delete(id);
    if (!deleted) throw new NotFoundError('User not found');
  }

  /**
   * Strip sensitive fields before returning to the caller.
   * TypeScript enforces that the return type `User` does NOT include `password`.
   */
  private sanitize(entity: UserEntity): User {
    const { password: _, ...safe } = entity;
    return safe;
  }
}
