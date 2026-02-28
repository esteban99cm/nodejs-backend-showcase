/**
 * ─── Cache Service Unit Tests ───────────────────────────────────────────────
 *
 * Tests the in-memory cache service including TTL, cache-aside, and cleanup.
 * ─────────────────────────────────────────────────────────────────────────────
 */

import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { CacheService } from '../services/cache.service';

describe('CacheService', () => {
  let cache: CacheService;

  beforeEach(() => {
    cache = new CacheService(1); // 1s default TTL for fast tests
  });

  afterEach(() => {
    cache.destroy();
  });

  it('should store and retrieve a value', async () => {
    await cache.set('key', { name: 'test' });
    const result = await cache.get<{ name: string }>('key');
    assert.deepEqual(result, { name: 'test' });
  });

  it('should return null for missing keys', async () => {
    const result = await cache.get('nonexistent');
    assert.equal(result, null);
  });

  it('should expire entries after TTL', async () => {
    await cache.set('key', 'value', 0.1); // 100ms TTL
    await new Promise((r) => setTimeout(r, 150));
    const result = await cache.get('key');
    assert.equal(result, null);
  });

  it('should support getOrSet (cache-aside pattern)', async () => {
    let factoryCalls = 0;
    const factory = async () => {
      factoryCalls++;
      return { data: 'expensive' };
    };

    // First call — cache miss, factory called
    const first = await cache.getOrSet('key', factory);
    assert.deepEqual(first, { data: 'expensive' });
    assert.equal(factoryCalls, 1);

    // Second call — cache hit, factory NOT called
    const second = await cache.getOrSet('key', factory);
    assert.deepEqual(second, { data: 'expensive' });
    assert.equal(factoryCalls, 1, 'factory should not be called on cache hit');
  });

  it('should delete a key', async () => {
    await cache.set('key', 'value');
    await cache.delete('key');
    const result = await cache.get('key');
    assert.equal(result, null);
  });

  it('should invalidate by prefix', async () => {
    await cache.set('user:1', 'alice');
    await cache.set('user:2', 'bob');
    await cache.set('order:1', 'order1');

    await cache.invalidatePrefix('user:');

    assert.equal(await cache.get('user:1'), null);
    assert.equal(await cache.get('user:2'), null);
    assert.equal(await cache.get('order:1'), 'order1'); // Untouched
  });
});
