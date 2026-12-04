import { test } from 'node:test';
import * as assert from 'node:assert/strict';
import { assignmentSchoolError, classAssignmentError, submitError } from './work';

test('nursery work is an observation, and primary and secondary classes can take an assignment', () => {
  assert.equal(assignmentSchoolError('NURSERY'), 'Nursery work is an observation, not an assignment.');
  assert.equal(assignmentSchoolError('PRIMARY'), null);
  assert.equal(assignmentSchoolError('SECONDARY'), null);
});

test('a pupil submits only a published assignment for their own class', () => {
  assert.equal(submitError({
    pupilPhase: 'SECONDARY',
    pupilClassId: 'year7a',
    assignmentClassId: 'year7a',
    status: 'PUBLISHED',
  }), null);
  assert.equal(submitError({
    pupilPhase: 'SECONDARY',
    pupilClassId: 'year7b',
    assignmentClassId: 'year7a',
    status: 'PUBLISHED',
  }), 'This assignment is not for your class.');
  assert.equal(submitError({
    pupilPhase: 'NURSERY',
    pupilClassId: 'nursery',
    assignmentClassId: 'nursery',
    status: 'PUBLISHED',
  }), 'Nursery work is an observation, not an assignment.');
  assert.equal(submitError({
    pupilPhase: 'PRIMARY',
    pupilClassId: 'year3',
    assignmentClassId: 'year3',
    status: 'DRAFT',
  }), 'This assignment is not accepting submissions.');
});

test('a head reads their school, a teacher reads their class, and the office reads every school', () => {
  assert.equal(classAssignmentError('ADMIN', false, false), null);
  assert.equal(classAssignmentError('HEAD', false, true), null);
  assert.equal(classAssignmentError('HEAD', false, false), 'This class is not in your school.');
  assert.equal(classAssignmentError('TEACHER', true, false), null);
  assert.equal(classAssignmentError('TEACHER', false, false), 'You are not assigned to this class.');
  assert.equal(classAssignmentError('PARENT', false, false), 'You cannot view these assignments.');
});
