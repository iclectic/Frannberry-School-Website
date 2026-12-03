import { test } from 'node:test';
import * as assert from 'node:assert/strict';
import { canReadNote, canViewCollection, familySafeguardingError, manageCollectionError, recordNoteError } from './access';

test('a teacher or the head of that school writes a safeguarding note, and the office does not', () => {
  assert.equal(recordNoteError('TEACHER', true, false), null);
  assert.equal(recordNoteError('HEAD', false, true), null);
  assert.match(recordNoteError('ADMIN', true, true) ?? '', /office does not write/);
  assert.match(recordNoteError('PARENT', false, false) ?? '', /not shared with families/);
  assert.match(recordNoteError('STUDENT', false, false) ?? '', /not shared with families/);
  assert.match(recordNoteError('HEAD', false, false) ?? '', /not in your school/);
  assert.match(recordNoteError('TEACHER', false, false) ?? '', /not assigned/);
  assert.match(recordNoteError('STAFF', false, false) ?? '', /cannot record/);
});

test('a note stays with the writer, that school’s head, and the office', () => {
  assert.equal(canReadNote('TEACHER', true, false), true);
  assert.equal(canReadNote('TEACHER', false, false), false);
  assert.equal(canReadNote('HEAD', false, true), true);
  assert.equal(canReadNote('HEAD', true, false), false);
  assert.equal(canReadNote('ADMIN', false, false), true);
  assert.equal(canReadNote('PARENT', false, false), false);
  assert.equal(canReadNote('STUDENT', false, false), false);
  assert.match(familySafeguardingError('PARENT') ?? '', /not shared with families/);
  assert.equal(familySafeguardingError('HEAD'), null);
});

test('a parent names who may collect their own child, and the school can read that list', () => {
  assert.equal(manageCollectionError('PARENT', true), null);
  assert.match(manageCollectionError('PARENT', false) ?? '', /not linked to you/);
  assert.match(manageCollectionError('TEACHER', false) ?? '', /Only a parent/);
  assert.match(manageCollectionError('HEAD', true) ?? '', /Only a parent/);
  assert.match(manageCollectionError('ADMIN', true) ?? '', /Only a parent/);
  assert.equal(canViewCollection('PARENT', true, false, false), true);
  assert.equal(canViewCollection('PARENT', false, false, false), false);
  assert.equal(canViewCollection('TEACHER', false, true, false), true);
  assert.equal(canViewCollection('TEACHER', false, false, false), false);
  assert.equal(canViewCollection('HEAD', false, false, true), true);
  assert.equal(canViewCollection('HEAD', false, false, false), false);
  assert.equal(canViewCollection('ADMIN', false, false, false), true);
  assert.equal(canViewCollection('STUDENT', true, true, true), false);
});
