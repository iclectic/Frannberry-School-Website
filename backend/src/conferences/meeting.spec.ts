import { test } from 'node:test';
import * as assert from 'node:assert/strict';
import { bookMeetingError, meetingSchoolId } from './meeting';

test('a meeting is opened in a school the teacher teaches', () => {
  assert.deepEqual(meetingSchoolId(['nursery']), { schoolId: 'nursery' });
  assert.deepEqual(meetingSchoolId(['primary', 'secondary'], 'primary'), { schoolId: 'primary' });
  const wrong = meetingSchoolId(['primary'], 'nursery');
  const several = meetingSchoolId(['primary', 'secondary']);
  const none = meetingSchoolId([]);
  assert.equal('error' in wrong && wrong.error, 'You do not teach in that school.');
  assert.equal('error' in several && several.error, 'Choose the school for this meeting.');
  assert.equal('error' in none && none.error, 'You are not assigned to a class.');
});

test('a parent books a teacher of their own child, including a nursery child', () => {
  assert.equal(bookMeetingError({
    linked: true,
    pupilSchoolId: 'nursery',
    slotSchoolId: 'nursery',
    teachesChild: true,
    status: 'AVAILABLE',
  }), null);
  assert.equal(bookMeetingError({
    linked: false,
    pupilSchoolId: 'nursery',
    slotSchoolId: 'nursery',
    teachesChild: true,
    status: 'AVAILABLE',
  }), 'This child is not linked to you.');
  assert.equal(bookMeetingError({
    linked: true,
    pupilSchoolId: 'primary',
    slotSchoolId: 'secondary',
    teachesChild: true,
    status: 'AVAILABLE',
  }), 'This meeting is not at your child’s school.');
  assert.equal(bookMeetingError({
    linked: true,
    pupilSchoolId: 'secondary',
    slotSchoolId: 'secondary',
    teachesChild: false,
    status: 'AVAILABLE',
  }), 'This teacher does not teach your child.');
  assert.equal(bookMeetingError({
    linked: true,
    pupilSchoolId: 'nursery',
    slotSchoolId: 'nursery',
    teachesChild: true,
    status: 'BOOKED',
  }), 'This time has already been taken.');
});
