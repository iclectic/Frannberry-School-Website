import { phaseRule } from '../school/phase-rules';

export const EYFS_AREAS = [
  'Communication and Language',
  'Personal, Social and Emotional Development',
  'Physical Development',
  'Literacy',
  'Mathematics',
  'Understanding the World',
  'Expressive Arts and Design',
] as const;

export type ProgressKind = 'score' | 'observation';

/** Nursery progress is an observation. Primary and Secondary progress is a score. */
export function progressError(phase: string, kind: ProgressKind): string | null {
  const rule = phaseRule(phase);
  if (!rule) return 'The pupil needs a school before progress can be recorded.';
  if (kind === 'score' && phase === 'NURSERY') return 'Nursery progress is an observation, not a score.';
  if (kind === 'observation' && phase !== 'NURSERY') {
    return `Observations are for Nursery. ${rule.name} uses a score.`;
  }
  return null;
}

export function visibleToFamily(releasedAt: Date | null | undefined): boolean {
  return releasedAt != null;
}

/** A parent or pupil only receives progress that has been released. */
export function recordsForRole<T extends { releasedAt: Date | null }>(records: T[], role: string): T[] {
  if (role === 'PARENT' || role === 'STUDENT') return records.filter((record) => visibleToFamily(record.releasedAt));
  return records;
}

/** Changing a score or an observation hides it again until it is released. */
export function releaseClearedByEdit(): { releasedAt: null; releasedById: null } {
  return { releasedAt: null, releasedById: null };
}

/** The office can read every school. Releasing belongs to the teacher or that school's head. */
export function canReleaseProgress(role: string, ownsRecord: boolean, headOfSchool: boolean): string | null {
  if (role === 'ADMIN') return 'The office does not release progress. A teacher or the headteacher of that school does.';
  if (role === 'TEACHER' && ownsRecord) return null;
  if (role === 'HEAD' && headOfSchool) return null;
  if (role === 'TEACHER') return 'You can only release progress you recorded.';
  if (role === 'HEAD') return 'This pupil is not in your school.';
  return 'You cannot release this progress.';
}
