import { test } from 'node:test';
import * as assert from 'node:assert/strict';
import { canReleaseProgress, progressError, recordsForRole, releaseClearedByEdit, visibleToFamily } from './release';

test('a saved score stays hidden until it is released', () => {
  const saved = { id: 'maths', releasedAt: null };
  const released = { id: 'english', releasedAt: new Date('2026-12-03T12:00:00.000Z') };
  assert.equal(visibleToFamily(null), false);
  assert.equal(visibleToFamily(released.releasedAt), true);
  assert.deepEqual(recordsForRole([saved, released], 'PARENT').map((row) => row.id), ['english']);
  assert.deepEqual(recordsForRole([saved, released], 'STUDENT').map((row) => row.id), ['english']);
  assert.equal(recordsForRole([saved, released], 'TEACHER').length, 2);
  assert.equal(recordsForRole([saved, released], 'HEAD').length, 2);
  assert.equal(recordsForRole([saved, released], 'ADMIN').length, 2);
});

test('nursery progress is an observation and the other schools use a score', () => {
  assert.match(progressError('NURSERY', 'score') ?? '', /observation, not a score/);
  assert.equal(progressError('NURSERY', 'observation'), null);
  assert.equal(progressError('PRIMARY', 'score'), null);
  assert.match(progressError('PRIMARY', 'observation') ?? '', /Primary uses a score/);
  assert.equal(progressError('SECONDARY', 'score'), null);
  assert.match(progressError('SECONDARY', 'observation') ?? '', /Secondary uses a score/);
  assert.match(progressError('PRIMARY', 'observation') ?? '', /Reception|Primary/);
});

test('editing progress clears the release, and the office cannot release it', () => {
  assert.deepEqual(releaseClearedByEdit(), { releasedAt: null, releasedById: null });
  assert.equal(canReleaseProgress('TEACHER', true, false), null);
  assert.equal(canReleaseProgress('HEAD', false, true), null);
  assert.match(canReleaseProgress('ADMIN', true, true) ?? '', /office does not release/);
  assert.match(canReleaseProgress('TEACHER', false, false) ?? '', /only release progress you recorded/);
  assert.match(canReleaseProgress('HEAD', false, false) ?? '', /not in your school/);
  assert.match(canReleaseProgress('PARENT', false, false) ?? '', /cannot release/);
});
