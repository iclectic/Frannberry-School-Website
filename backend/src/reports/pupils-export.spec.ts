import { test } from 'node:test';
import * as assert from 'node:assert/strict';
import { pupilsCsv } from './pupils-export';

test('the pupil export includes a nursery child who cannot sign in', () => {
  const csv = pupilsCsv([
    {
      firstName: 'Oliver',
      lastName: 'Smith',
      admissionNo: 'STU-2026-003',
      phase: 'SECONDARY',
      schoolName: 'Secondary',
      className: 'Year 7A',
      hasLogin: true,
      email: 'oliver.smith@frannberry.school',
    },
    {
      firstName: 'Poppy',
      lastName: 'Smith, Jr',
      admissionNo: 'STU-2026-N01',
      phase: 'NURSERY',
      schoolName: 'Nursery',
      className: 'Nursery',
      hasLogin: true,
      email: 'should-not-appear@frannberry.school',
    },
  ]);
  const [header, nursery, secondary] = csv.split('\n');
  assert.equal(header, 'Pupil,Admission number,School,Class,Can sign in,Email');
  assert.equal(nursery, '"Poppy Smith, Jr",STU-2026-N01,Nursery,Nursery,no,');
  assert.equal(secondary, 'Oliver Smith,STU-2026-003,Secondary,Year 7A,yes,oliver.smith@frannberry.school');
});
