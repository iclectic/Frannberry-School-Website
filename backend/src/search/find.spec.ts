import { test } from 'node:test';
import * as assert from 'node:assert/strict';
import { canSignIn, visiblePupils } from './find';

const poppy = { pupilId: 'poppy', schoolId: 'nursery', classId: 'nursery-a' };
const isla = { pupilId: 'isla', schoolId: 'primary', classId: 'year-3' };
const oliver = { pupilId: 'oliver', schoolId: 'secondary', classId: 'year-7a' };
const pupils = [poppy, isla, oliver];

test('a nursery pupil can be found and still cannot sign in', () => {
  assert.equal(canSignIn('NURSERY', false), false);
  assert.equal(canSignIn('NURSERY', true), false);
  assert.equal(canSignIn('PRIMARY', true), true);
  assert.equal(canSignIn('SECONDARY', false), false);
});

test('search stays inside the viewer’s own children, class, or school', () => {
  assert.deepEqual(visiblePupils(pupils, 'ADMIN', { audience: 'all', placements: [] }).map((pupil) => pupil.pupilId), ['poppy', 'isla', 'oliver']);
  assert.deepEqual(visiblePupils(pupils, 'STAFF', { audience: 'scoped', placements: [] }), []);
  assert.deepEqual(
    visiblePupils(pupils, 'PARENT', { audience: 'scoped', placements: [{ pupilId: 'poppy', schoolId: 'nursery', classId: 'nursery-a' }, { pupilId: 'isla', schoolId: 'primary', classId: 'year-3' }] }).map((pupil) => pupil.pupilId),
    ['poppy', 'isla'],
  );
  assert.deepEqual(
    visiblePupils(pupils, 'HEAD', { audience: 'scoped', placements: [{ pupilId: null, schoolId: 'nursery', classId: 'nursery-a' }] }).map((pupil) => pupil.pupilId),
    ['poppy'],
  );
  assert.deepEqual(
    visiblePupils(pupils, 'TEACHER', { audience: 'scoped', placements: [{ pupilId: null, schoolId: 'primary', classId: 'year-3' }] }).map((pupil) => pupil.pupilId),
    ['isla'],
  );
  assert.deepEqual(
    visiblePupils(pupils, 'STUDENT', { audience: 'scoped', placements: [{ pupilId: 'oliver', schoolId: 'secondary', classId: 'year-7a' }] }).map((pupil) => pupil.pupilId),
    ['oliver'],
  );
});
