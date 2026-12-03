export function csvCell(value: string | number | boolean | null | undefined): string {
  const text = value == null ? '' : String(value);
  if (/[",\n]/.test(text)) return `"${text.replace(/"/g, '""')}"`;
  return text;
}

export interface PupilExportInput {
  firstName: string;
  lastName: string;
  admissionNo: string;
  phase: string | null;
  schoolName: string;
  className: string;
  hasLogin: boolean;
  email: string;
}

const phaseOrder: Record<string, number> = { NURSERY: 0, PRIMARY: 1, SECONDARY: 2 };

/** Nursery pupils are included and are never marked as able to sign in. */
export function pupilsCsv(pupils: PupilExportInput[]): string {
  const sorted = [...pupils].sort((a, b) => {
    const phase = (phaseOrder[a.phase ?? ''] ?? 9) - (phaseOrder[b.phase ?? ''] ?? 9);
    if (phase !== 0) return phase;
    return a.lastName.localeCompare(b.lastName) || a.firstName.localeCompare(b.firstName);
  });
  const header = ['Pupil', 'Admission number', 'School', 'Class', 'Can sign in', 'Email'];
  const lines = [header.map(csvCell).join(',')];
  for (const pupil of sorted) {
    const canSignIn = pupil.phase === 'NURSERY' || !pupil.hasLogin ? 'no' : 'yes';
    lines.push([
      `${pupil.firstName} ${pupil.lastName}`.trim(),
      pupil.admissionNo,
      pupil.schoolName,
      pupil.className,
      canSignIn,
      pupil.phase === 'NURSERY' ? '' : pupil.email,
    ].map(csvCell).join(','));
  }
  return lines.join('\n');
}
