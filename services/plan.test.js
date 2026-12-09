import assert from 'node:assert/strict';
import test from 'node:test';
import { isProUser, planTierOf } from './plan.js';

test('pro users are detected by plan_tier', () => {
  assert.equal(isProUser({ plan_tier: 'pro' }), true);
  assert.equal(planTierOf({ plan_tier: 'pro' }), 'pro');
});

test('free, missing and malformed plans are free', () => {
  assert.equal(isProUser({ plan_tier: 'free' }), false);
  assert.equal(isProUser({}), false);
  assert.equal(isProUser(null), false);
  assert.equal(isProUser(undefined), false);
  assert.equal(planTierOf({}), 'free');
  assert.equal(planTierOf(null), 'free');
});
