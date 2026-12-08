import assert from 'node:assert/strict';
import { test } from 'node:test';
import { retryDelayMs } from '../src/services/extraction-queue.service.js';

test('usa espera crescente limitada para novas tentativas da extração', () => {
  assert.equal(retryDelayMs(1), 30_000);
  assert.equal(retryDelayMs(2), 60_000);
  assert.equal(retryDelayMs(5), 480_000);
  assert.equal(retryDelayMs(10), 15 * 60_000);
});
