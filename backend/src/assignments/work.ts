/** Nursery progress is an observation. An assignment belongs to a Primary or Secondary class. */
export function assignmentSchoolError(phase: string): string | null {
  if (phase === 'NURSERY') return 'Nursery work is an observation, not an assignment.';
  return null;
}

export function submitError(input: {
  pupilPhase: string;
  pupilClassId: string | null;
  assignmentClassId: string;
  status: string;
}): string | null {
  const schoolError = assignmentSchoolError(input.pupilPhase);
  if (schoolError) return schoolError;
  if (!input.pupilClassId || input.pupilClassId !== input.assignmentClassId) {
    return 'This assignment is not for your class.';
  }
  if (input.status !== 'PUBLISHED') return 'This assignment is not accepting submissions.';
  return null;
}

export function canReadClassAssignments(role: string, teachesClass: boolean, headOfSchool: boolean): boolean {
  if (role === 'ADMIN') return true;
  if (role === 'HEAD' && headOfSchool) return true;
  if (role === 'TEACHER' && teachesClass) return true;
  return false;
}

export function classAssignmentError(role: string, teachesClass: boolean, headOfSchool: boolean): string | null {
  if (canReadClassAssignments(role, teachesClass, headOfSchool)) return null;
  if (role === 'HEAD') return 'This class is not in your school.';
  if (role === 'TEACHER') return 'You are not assigned to this class.';
  return 'You cannot view these assignments.';
}
