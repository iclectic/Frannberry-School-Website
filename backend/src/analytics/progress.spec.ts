import { test } from 'node:test';
import * as assert from 'node:assert/strict';
import { buildComparison, buildTrends, progressAccessError, rowsForViewer } from './progress';

const released = new Date('2026-12-01T00:00:00.000Z');

test('a family sees a released score and not a draft, and the school can see both', () => {
  const rows = [
    { subject: 'Mathematics', releasedAt: released },
    { subject: 'English Language', releasedAt: null },
  ];
  assert.deepEqual(rowsForViewer(rows, 'PARENT').map((row) => row.subject), ['Mathematics']);
  assert.deepEqual(rowsForViewer(rows, 'STUDENT').map((row) => row.subject), ['Mathematics']);
  assert.equal(rowsForViewer(rows, 'TEACHER').length, 2);
  assert.equal(rowsForViewer(rows, 'HEAD').length, 2);
  assert.equal(rowsForViewer(rows, 'ADMIN').length, 2);
});

test('a class average shown to a parent leaves out unreleased classmate scores', () => {
  const mine = [{ termId: 'autumn', termName: 'Autumn Term', subject: 'Mathematics', score: 79, maxScore: 100 }];
  const classmates = [
    ...mine,
    { termId: 'autumn', termName: 'Autumn Term', subject: 'Mathematics', score: 92, maxScore: 100 },
  ];
  const visibleClass = rowsForViewer(
    classmates.map((row, index) => ({ ...row, releasedAt: index === 0 ? released : null })),
    'PARENT',
  );
  const comparison = buildComparison(mine, visibleClass);
  assert.equal(comparison[0].myAverage, 79);
  assert.equal(comparison[0].classAverage, 79);
  const staffComparison = buildComparison(mine, classmates);
  assert.equal(staffComparison[0].classAverage, 85.5);
});

test('trends use only the scores passed in', () => {
  const trends = buildTrends([
    { termId: 'autumn', termName: 'Autumn Term', subject: 'Mathematics', score: 79, maxScore: 100 },
  ]);
  assert.equal(trends[0].termName, 'Autumn Term');
  assert.equal(trends[0].subjectAverages.Mathematics, 79);
  assert.equal(trends[0].overallAverage, 79);
});

test('progress stays with the child’s school, class, or parent', () => {
  assert.equal(progressAccessError('ADMIN', { parentOfChild: false, ownPupil: false, teachesClass: false, headOfSchool: false }), null);
  assert.equal(progressAccessError('PARENT', { parentOfChild: true, ownPupil: false, teachesClass: false, headOfSchool: false }), null);
  assert.equal(progressAccessError('PARENT', { parentOfChild: false, ownPupil: false, teachesClass: false, headOfSchool: false }), 'This child is not linked to you.');
  assert.equal(progressAccessError('HEAD', { parentOfChild: false, ownPupil: false, teachesClass: false, headOfSchool: false }), 'This pupil is not in your school.');
  assert.equal(progressAccessError('TEACHER', { parentOfChild: false, ownPupil: false, teachesClass: false, headOfSchool: false }), 'You are not assigned to this pupil.');
  assert.equal(progressAccessError('STUDENT', { parentOfChild: false, ownPupil: false, teachesClass: false, headOfSchool: false }), 'This progress is not yours.');
});
