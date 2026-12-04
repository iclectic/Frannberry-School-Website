export function progressAccessError(
  role: string,
  flags: { parentOfChild: boolean; ownPupil: boolean; teachesClass: boolean; headOfSchool: boolean },
): string | null {
  if (role === 'ADMIN') return null;
  if (role === 'PARENT' && flags.parentOfChild) return null;
  if (role === 'PARENT') return 'This child is not linked to you.';
  if (role === 'STUDENT' && flags.ownPupil) return null;
  if (role === 'STUDENT') return 'This progress is not yours.';
  if (role === 'TEACHER' && flags.teachesClass) return null;
  if (role === 'TEACHER') return 'You are not assigned to this pupil.';
  if (role === 'HEAD' && flags.headOfSchool) return null;
  if (role === 'HEAD') return 'This pupil is not in your school.';
  return 'You cannot view this progress.';
}

/** A parent or pupil sees only progress that has been released. */
export function rowsForViewer<T extends { releasedAt: Date | null }>(rows: T[], role: string): T[] {
  if (role === 'PARENT' || role === 'STUDENT') return rows.filter((row) => row.releasedAt != null);
  return rows;
}

export function percent(score: number, maxScore: number): number {
  if (maxScore <= 0) return 0;
  return Math.round((score / maxScore) * 1000) / 10;
}

export interface ScorePoint {
  termId: string;
  termName: string;
  subject: string;
  score: number;
  maxScore: number;
}

export function buildTrends(rows: ScorePoint[]) {
  const terms = new Map<string, { termName: string; subjects: Map<string, number[]> }>();
  for (const row of rows) {
    const term = terms.get(row.termId) ?? { termName: row.termName, subjects: new Map<string, number[]>() };
    const scores = term.subjects.get(row.subject) ?? [];
    scores.push(percent(row.score, row.maxScore));
    term.subjects.set(row.subject, scores);
    terms.set(row.termId, term);
  }
  return [...terms.entries()].map(([termId, term]) => {
    const subjectAverages: Record<string, number> = {};
    const averages: number[] = [];
    for (const [subject, scores] of term.subjects) {
      const average = round1(scores.reduce((sum, score) => sum + score, 0) / scores.length);
      subjectAverages[subject] = average;
      averages.push(average);
    }
    return {
      termId,
      termName: term.termName,
      subjectAverages,
      overallAverage: averages.length ? round1(averages.reduce((sum, score) => sum + score, 0) / averages.length) : 0,
    };
  });
}

export function buildComparison(mine: ScorePoint[], classmates: ScorePoint[]) {
  const mineBySubject = groupPercents(mine);
  const classBySubject = groupPercents(classmates);
  return [...mineBySubject.entries()].map(([subject, scores]) => ({
    subject,
    myAverage: round1(scores.reduce((sum, score) => sum + score, 0) / scores.length),
    classAverage: averageOf(classBySubject.get(subject) ?? []),
  }));
}

function groupPercents(rows: ScorePoint[]) {
  const grouped = new Map<string, number[]>();
  for (const row of rows) {
    const scores = grouped.get(row.subject) ?? [];
    scores.push(percent(row.score, row.maxScore));
    grouped.set(row.subject, scores);
  }
  return grouped;
}

function averageOf(scores: number[]) {
  if (scores.length === 0) return 0;
  return round1(scores.reduce((sum, score) => sum + score, 0) / scores.length);
}

function round1(value: number) {
  return Math.round(value * 10) / 10;
}
