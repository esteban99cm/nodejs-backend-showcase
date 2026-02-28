/**
 * ─── User Service Unit Tests ────────────────────────────────────────────────
 *
 * TESTING PHILOSOPHY:
 *
 *   ┌─────────────┬────────────────────────────────────────────────────────┐
 *   │ Type        │ What We Test                                           │
 *   ├─────────────┼────────────────────────────────────────────────────────┤
 *   │ Unit        │ Business logic in isolation (mock dependencies)        │
 *   │ Integration │ API endpoints end-to-end (real app, real middleware)   │
 *   │ E2E         │ Full user flows (Playwright, real browser)             │
 *   └─────────────┴────────────────────────────────────────────────────────┘
 *
 *   PRIORITIES (what to test first):
 *   1. Critical business rules (email uniqueness, auth flows)
 *   2. Edge cases (empty input, boundary values)
 *   3. Error handling (what happens when things fail?)
 *   4. NOT worth testing: framework internals, trivial getters
 *
 * TOOL CHOICE:
 *   Node.js built-in test runner (`node:test`) — no external dependency.
 *   Available since Node.js 18, stable in 20+.
 *   Supports: describe/it, beforeEach, mocking, assertions, watch mode.
 * ─────────────────────────────────────────────────────────────────────────────
 */

import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { UserService } from '../services/user.service';
import { UserRepository } from '../repositories/user.repository';
import { ConflictError, NotFoundError } from '../utils/errors';

describe('UserService', () => {
  let service: UserService;
  let repository: UserRepository;

  beforeEach(() => {
    // Fresh repository for each test — no shared state between tests
    repository = new UserRepository();
    service = new UserService(repository);
  });

  describe('createUser', () => {
    it('should create a user and return without password', async () => {
      const user = await service.createUser({
        name: 'John Doe',
        email: 'john@example.com',
        password: 'securepassword123',
      });

      assert.equal(user.name, 'John Doe');
      assert.equal(user.email, 'john@example.com');
      assert.ok(user.id, 'should have an ID');
      assert.ok(user.createdAt, 'should have createdAt');

      // TypeScript enforces this at compile time, but let's verify at runtime too
      assert.equal('password' in user, false, 'should NOT include password');
    });

    it('should throw ConflictError if email already exists', async () => {
      await service.createUser({
        name: 'John',
        email: 'john@example.com',
        password: 'password123',
      });

      await assert.rejects(
        () =>
          service.createUser({
            name: 'Jane',
            email: 'john@example.com',
            password: 'password456',
          }),
        (err: unknown) => {
          assert.ok(err instanceof ConflictError);
          assert.equal(err.message, 'Email already in use');
          return true;
        },
      );
    });

    it('should hash the password before storing', async () => {
      const user = await service.createUser({
        name: 'John',
        email: 'john@example.com',
        password: 'plaintext',
      });

      // Verify the stored entity has a hashed password
      const entity = await repository.findById(user.id);
      assert.ok(entity, 'entity should exist');
      assert.notEqual(entity!.password, 'plaintext', 'password should be hashed');
      assert.ok(entity!.password.startsWith('$2b$'), 'should be bcrypt hash');
    });
  });

  describe('getUserById', () => {
    it('should return the user without password', async () => {
      const created = await service.createUser({
        name: 'John',
        email: 'john@example.com',
        password: 'password123',
      });

      const found = await service.getUserById(created.id);
      assert.equal(found.email, 'john@example.com');
      assert.equal('password' in found, false);
    });

    it('should throw NotFoundError for non-existent ID', async () => {
      await assert.rejects(
        () => service.getUserById('non-existent-id'),
        (err: unknown) => {
          assert.ok(err instanceof NotFoundError);
          return true;
        },
      );
    });
  });

  describe('updateUser', () => {
    it('should update only provided fields', async () => {
      const created = await service.createUser({
        name: 'John',
        email: 'john@example.com',
        password: 'password123',
      });

      const updated = await service.updateUser(created.id, {
        name: 'John Updated',
      });

      assert.equal(updated.name, 'John Updated');
      assert.equal(updated.email, 'john@example.com'); // Unchanged
    });

    it('should check email uniqueness on update', async () => {
      await service.createUser({
        name: 'John',
        email: 'john@example.com',
        password: 'password123',
      });

      const jane = await service.createUser({
        name: 'Jane',
        email: 'jane@example.com',
        password: 'password456',
      });

      await assert.rejects(
        () =>
          service.updateUser(jane.id, { email: 'john@example.com' }),
        (err: unknown) => {
          assert.ok(err instanceof ConflictError);
          return true;
        },
      );
    });
  });

  describe('deleteUser', () => {
    it('should delete an existing user', async () => {
      const created = await service.createUser({
        name: 'John',
        email: 'john@example.com',
        password: 'password123',
      });

      await service.deleteUser(created.id);

      await assert.rejects(
        () => service.getUserById(created.id),
        (err: unknown) => {
          assert.ok(err instanceof NotFoundError);
          return true;
        },
      );
    });

    it('should throw NotFoundError for non-existent user', async () => {
      await assert.rejects(
        () => service.deleteUser('non-existent'),
        (err: unknown) => {
          assert.ok(err instanceof NotFoundError);
          return true;
        },
      );
    });
  });
});
