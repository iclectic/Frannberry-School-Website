export const FEE_CURRENCY = 'NGN';

/** Term fees for the three schools, in naira. A class fee is extra and stays in that class. */
export const TERM_FEE_NAIRA = {
  NURSERY: 180_000,
  PRIMARY: 250_000,
  SECONDARY: 350_000,
} as const;

export const YEAR7_SCIENCE_FEE_NAIRA = 25_000;

const PHASE_ORDER: Record<string, number> = { NURSERY: 0, PRIMARY: 1, SECONDARY: 2 };

export function formatNaira(amount: number): string {
  return new Intl.NumberFormat('en-NG', {
    style: 'currency',
    currency: FEE_CURRENCY,
    maximumFractionDigits: 0,
  }).format(amount);
}

/** A class fee has to sit in the same school as the fee. A fee with no class covers the whole school. */
export function classFeeError(feeSchoolId: string, classSchoolId: string | null): string | null {
  if (!classSchoolId) return null;
  if (classSchoolId === feeSchoolId) return null;
  return 'That class is not in this school.';
}

export function pupilMatchesFee(
  pupil: { schoolId: string | null; classId: string | null },
  fee: { schoolId: string; classId: string | null },
): boolean {
  if (pupil.schoolId !== fee.schoolId) return false;
  if (fee.classId && pupil.classId !== fee.classId) return false;
  return true;
}

export function scaledAmountPaid(oldAmount: number, oldPaid: number, newAmount: number): number {
  if (oldAmount <= 0) return 0;
  return Math.round((oldPaid / oldAmount) * newAmount);
}

export function applyPayment(
  invoiceAmount: number,
  amountPaid: number,
  payment: number,
): { error: string } | { amountPaid: number; status: 'PAID' | 'PARTIAL' } {
  if (!(payment > 0)) return { error: 'Enter an amount greater than zero.' };
  const balance = invoiceAmount - amountPaid;
  if (payment > balance + 0.001) return { error: 'That payment is more than the balance.' };
  const next = amountPaid + payment;
  return { amountPaid: next, status: next >= invoiceAmount ? 'PAID' : 'PARTIAL' };
}

/** Recording a payment stays with the office. A headteacher can see the school’s fees. */
export function recordPaymentError(role: string): string | null {
  if (role === 'ADMIN') return null;
  return 'The office records payments.';
}

export function invoiceAccessError(
  role: string,
  flags: { headOfSchool: boolean; parentOfChild: boolean; ownPupil: boolean },
): string | null {
  if (role === 'ADMIN') return null;
  if (role === 'HEAD' && flags.headOfSchool) return null;
  if (role === 'HEAD') return 'This invoice is not in your school.';
  if (role === 'PARENT' && flags.parentOfChild) return null;
  if (role === 'PARENT') return 'This invoice is not for your child.';
  if (role === 'STUDENT' && flags.ownPupil) return null;
  if (role === 'STUDENT') return 'This invoice is not yours.';
  return 'You cannot view this invoice.';
}

export function compareSchoolPhase(a: string, b: string): number {
  return (PHASE_ORDER[a] ?? 9) - (PHASE_ORDER[b] ?? 9);
}
