/** A teacher of the class, or the head of that school, may write a note. The office does not. */
export function recordNoteError(role: string, teachesClass: boolean, headOfSchool: boolean): string | null {
  if (role === 'TEACHER' && teachesClass) return null;
  if (role === 'HEAD' && headOfSchool) return null;
  if (role === 'ADMIN') return 'The office does not write safeguarding notes. A teacher or the headteacher of that school does.';
  if (role === 'PARENT' || role === 'STUDENT') return 'Safeguarding records are not shared with families.';
  if (role === 'HEAD') return 'This pupil is not in your school.';
  if (role === 'TEACHER') return 'You are not assigned to this pupil.';
  return 'You cannot record a safeguarding note.';
}

/** The head of that school reads every note there. A teacher reads only the notes they wrote. The office reads every school. */
export function canReadNote(role: string, wroteIt: boolean, headOfSchool: boolean): boolean {
  if (role === 'ADMIN') return true;
  if (role === 'HEAD' && headOfSchool) return true;
  if (role === 'TEACHER' && wroteIt) return true;
  return false;
}

export function familySafeguardingError(role: string): string | null {
  if (role === 'PARENT' || role === 'STUDENT' || role === 'STAFF') return 'Safeguarding records are not shared with families.';
  return null;
}

/** Only a linked parent changes who may collect the child. */
export function manageCollectionError(role: string, parentOfChild: boolean): string | null {
  if (role === 'PARENT' && parentOfChild) return null;
  if (role === 'PARENT') return 'This child is not linked to you.';
  return 'Only a parent can change who may collect a child.';
}

export function canViewCollection(role: string, parentOfChild: boolean, teachesClass: boolean, headOfSchool: boolean): boolean {
  if (role === 'ADMIN') return true;
  if (role === 'PARENT' && parentOfChild) return true;
  if (role === 'TEACHER' && teachesClass) return true;
  if (role === 'HEAD' && headOfSchool) return true;
  return false;
}
