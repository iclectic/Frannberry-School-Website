/** A meeting is held in a school the teacher actually teaches. */
export function meetingSchoolId(
  taughtSchoolIds: string[],
  requested?: string | null,
): { schoolId: string } | { error: string } {
  const schools = [...new Set(taughtSchoolIds)];
  if (requested) {
    if (!schools.includes(requested)) return { error: 'You do not teach in that school.' };
    return { schoolId: requested };
  }
  if (schools.length === 1) return { schoolId: schools[0] };
  if (schools.length === 0) return { error: 'You are not assigned to a class.' };
  return { error: 'Choose the school for this meeting.' };
}

export function bookMeetingError(input: {
  linked: boolean;
  pupilSchoolId: string | null;
  slotSchoolId: string;
  teachesChild: boolean;
  status: string;
}): string | null {
  if (input.status !== 'AVAILABLE') return 'This time has already been taken.';
  if (!input.linked) return 'This child is not linked to you.';
  if (!input.pupilSchoolId || input.pupilSchoolId !== input.slotSchoolId) {
    return 'This meeting is not at your child’s school.';
  }
  if (!input.teachesChild) return 'This teacher does not teach your child.';
  return null;
}
