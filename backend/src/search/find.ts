export interface FindablePupil {
  pupilId: string;
  schoolId: string | null;
  classId: string | null;
}

export interface FinderScope {
  audience: 'all' | 'scoped';
  placements: { pupilId: string | null; schoolId: string; classId: string | null }[];
}

/** A nursery pupil can be found by name. They are still unable to sign in. */
export function canSignIn(phase: string | null, hasLogin: boolean): boolean {
  if (phase === 'NURSERY') return false;
  return hasLogin;
}

/** Office sees every pupil. A head sees their school. A teacher sees their classes. A parent or pupil sees only their own. */
export function visiblePupils<T extends FindablePupil>(pupils: T[], role: string, scope: FinderScope): T[] {
  if (role === 'STAFF') return [];
  if (scope.audience === 'all') return pupils;
  if (role === 'PARENT' || role === 'STUDENT') {
    const ids = new Set(scope.placements.map((placement) => placement.pupilId).filter((id): id is string => Boolean(id)));
    return pupils.filter((pupil) => ids.has(pupil.pupilId));
  }
  if (role === 'HEAD') {
    const schools = new Set(scope.placements.map((placement) => placement.schoolId));
    return pupils.filter((pupil) => pupil.schoolId != null && schools.has(pupil.schoolId));
  }
  if (role === 'TEACHER') {
    const classes = new Set(scope.placements.map((placement) => placement.classId).filter((id): id is string => Boolean(id)));
    return pupils.filter((pupil) => pupil.classId != null && classes.has(pupil.classId));
  }
  return [];
}
