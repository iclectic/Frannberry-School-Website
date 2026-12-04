import { test } from 'node:test';
import * as assert from 'node:assert/strict';
import {
  TERM_FEE_NAIRA,
  YEAR7_SCIENCE_FEE_NAIRA,
  applyPayment,
  classFeeError,
  compareSchoolPhase,
  formatNaira,
  invoiceAccessError,
  pupilMatchesFee,
  recordPaymentError,
  scaledAmountPaid,
} from './bill';

test('each school has its own term fee in naira', () => {
  assert.equal(TERM_FEE_NAIRA.NURSERY, 180000);
  assert.equal(TERM_FEE_NAIRA.PRIMARY, 250000);
  assert.equal(TERM_FEE_NAIRA.SECONDARY, 350000);
  assert.equal(YEAR7_SCIENCE_FEE_NAIRA, 25000);
  assert.match(formatNaira(180000), /180,?000/);
  assert.equal(formatNaira(180000).includes('£'), false);
});

test('a class fee stays inside its school', () => {
  assert.equal(classFeeError('secondary', 'secondary'), null);
  assert.equal(classFeeError('secondary', null), null);
  assert.equal(classFeeError('primary', 'secondary'), 'That class is not in this school.');
});

test('a school fee bills that school, and a class fee bills only that class', () => {
  const pupils = [
    { id: 'poppy', schoolId: 'nursery', classId: 'nursery-class' },
    { id: 'isla', schoolId: 'primary', classId: 'year3' },
    { id: 'oliver', schoolId: 'secondary', classId: 'year7a' },
    { id: 'liam', schoolId: 'secondary', classId: 'year7b' },
  ];
  const secondary = pupils.filter((pupil) => pupilMatchesFee(pupil, { schoolId: 'secondary', classId: null }));
  assert.deepEqual(secondary.map((pupil) => pupil.id), ['oliver', 'liam']);
  const year7a = pupils.filter((pupil) => pupilMatchesFee(pupil, { schoolId: 'secondary', classId: 'year7a' }));
  assert.deepEqual(year7a.map((pupil) => pupil.id), ['oliver']);
  assert.equal(pupilMatchesFee({ schoolId: null, classId: null }, { schoolId: 'nursery', classId: null }), false);
});

test('an old pound balance keeps the same share when the fee becomes naira', () => {
  assert.equal(scaledAmountPaid(2500, 2500, 350000), 350000);
  assert.equal(scaledAmountPaid(2500, 1000, 350000), 140000);
  assert.equal(scaledAmountPaid(2500, 0, 350000), 0);
});

test('a payment cannot pass the balance, and only the office can record one', () => {
  assert.deepEqual(applyPayment(180000, 0, 80000), { amountPaid: 80000, status: 'PARTIAL' });
  assert.deepEqual(applyPayment(180000, 80000, 100000), { amountPaid: 180000, status: 'PAID' });
  const empty = applyPayment(180000, 0, 0);
  const over = applyPayment(180000, 100000, 90000);
  assert.equal('error' in empty, true);
  assert.equal('error' in over && over.error, 'That payment is more than the balance.');
  assert.equal(recordPaymentError('ADMIN'), null);
  assert.equal(recordPaymentError('HEAD'), 'The office records payments.');
  assert.equal(recordPaymentError('PARENT'), 'The office records payments.');
});

test('a parent sees their own child, a head sees their school, and the office sees every invoice', () => {
  assert.equal(invoiceAccessError('ADMIN', { headOfSchool: false, parentOfChild: false, ownPupil: false }), null);
  assert.equal(invoiceAccessError('HEAD', { headOfSchool: true, parentOfChild: false, ownPupil: false }), null);
  assert.equal(invoiceAccessError('HEAD', { headOfSchool: false, parentOfChild: false, ownPupil: false }), 'This invoice is not in your school.');
  assert.equal(invoiceAccessError('PARENT', { headOfSchool: false, parentOfChild: true, ownPupil: false }), null);
  assert.equal(invoiceAccessError('PARENT', { headOfSchool: false, parentOfChild: false, ownPupil: false }), 'This invoice is not for your child.');
  assert.equal(invoiceAccessError('STUDENT', { headOfSchool: false, parentOfChild: false, ownPupil: false }), 'This invoice is not yours.');
  assert.equal(invoiceAccessError('TEACHER', { headOfSchool: false, parentOfChild: false, ownPupil: false }), 'You cannot view this invoice.');
  assert.ok(compareSchoolPhase('NURSERY', 'PRIMARY') < 0);
  assert.ok(compareSchoolPhase('PRIMARY', 'SECONDARY') < 0);
});
