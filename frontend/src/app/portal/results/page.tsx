'use client';

import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '@/lib/auth-context';
import { apiFetch } from '@/lib/api';

type ProgressItem = {
  id: string;
  kind: 'score' | 'observation';
  pupilName: string;
  schoolName: string | null;
  phase: string | null;
  subject?: string | null;
  term?: string | null;
  score?: number;
  maxScore?: number;
  comment?: string | null;
  area?: string;
  note?: string;
  released: boolean;
};

type FamilyGroup = {
  pupilId: string;
  pupilName: string;
  schoolName: string | null;
  phase: string | null;
  keyStage: string | null;
  kind: 'results' | 'observations';
  items: ProgressItem[];
};

type PupilOption = {
  pupilId: string;
  pupilName: string;
  phase: string | null;
  classId?: string | null;
};

type ScoreEntry = {
  pupils: PupilOption[];
  subjects: { subjectId: string; name: string; classId: string }[];
  terms: { id: string; name: string }[];
  assessmentTypes: string[];
};

export default function PortalResultsPage() {
  const { user, token } = useAuth();
  const [groups, setGroups] = useState<FamilyGroup[] | null>(null);
  const [items, setItems] = useState<ProgressItem[] | null>(null);
  const [pupils, setPupils] = useState<PupilOption[]>([]);
  const [areas, setAreas] = useState<string[]>([]);
  const [entry, setEntry] = useState<ScoreEntry | null>(null);
  const [scorePupilId, setScorePupilId] = useState('');
  const [subjectId, setSubjectId] = useState('');
  const [termId, setTermId] = useState('');
  const [assessmentType, setAssessmentType] = useState('TEST');
  const [score, setScore] = useState('');
  const [comment, setComment] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState('');
  const [pupilId, setPupilId] = useState('');
  const [area, setArea] = useState('Communication and Language');
  const [note, setNote] = useState('');

  const staff = user?.role === 'TEACHER' || user?.role === 'HEAD' || user?.role === 'ADMIN';

  const load = useCallback(async () => {
    if (!token || !user) return;
    setLoading(true);
    setError('');
    try {
      if (staff) {
        const data = await apiFetch<{ items: ProgressItem[]; pupils: PupilOption[]; areas: string[]; entry: ScoreEntry | null }>('/results/teaching', { token });
        setItems(data.items ?? []);
        setPupils(data.pupils ?? []);
        setAreas(data.areas ?? []);
        setEntry(data.entry ?? null);
        setGroups(null);
      } else {
        const data = await apiFetch<{ groups: FamilyGroup[] }>('/results/family', { token });
        setGroups(data.groups ?? []);
        setItems(null);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load progress.');
      setGroups([]);
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, [token, user, staff]);

  useEffect(() => {
    load();
  }, [load]);

  async function release(item: ProgressItem) {
    if (!token) return;
    setBusyId(item.id);
    setError('');
    try {
      const path = item.kind === 'observation' ? `/results/observations/${item.id}/release` : `/results/${item.id}/release`;
      await apiFetch(path, { token, method: 'POST' });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not release this progress.');
    } finally {
      setBusyId('');
    }
  }

  async function recordObservation(event: React.FormEvent) {
    event.preventDefault();
    if (!token || !pupilId) return;
    setBusyId('new');
    setError('');
    try {
      await apiFetch('/results/observations', {
        token,
        method: 'POST',
        body: JSON.stringify({ studentId: pupilId, area, note }),
      });
      setNote('');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not record the observation.');
    } finally {
      setBusyId('');
    }
  }

  const nurseryPupils = pupils.filter((pupil) => pupil.phase === 'NURSERY');
  const scoreClassId = entry?.pupils.find((pupil) => pupil.pupilId === scorePupilId)?.classId;
  const scoreSubjects = (entry?.subjects ?? []).filter((subject) => !scoreClassId || subject.classId === scoreClassId);

  async function recordScore(event: React.FormEvent) {
    event.preventDefault();
    if (!token) return;
    setBusyId('score');
    setError('');
    try {
      await apiFetch('/results', {
        token,
        method: 'POST',
        body: JSON.stringify({
          studentId: scorePupilId,
          subjectId,
          termId,
          assessmentType,
          score: Number(score),
          comment: comment || undefined,
        }),
      });
      setScore('');
      setComment('');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save the score.');
    } finally {
      setBusyId('');
    }
  }

  return (
    <div className="min-w-0">
      <h1 className="mb-2 text-2xl font-bold text-gray-900">Results</h1>
      <p className="mb-6 max-w-2xl text-sm text-gray-600">
        {staff
          ? 'Saving progress does not show it to the family. Release it when it is ready. Nursery progress is an observation, not a score.'
          : 'You see progress after the school releases it. Nursery progress is an observation, not a score.'}
      </p>

      {error && <p className="mb-4 text-sm text-red-700">{error}</p>}

      {user?.role === 'TEACHER' && entry && (
        <form onSubmit={recordScore} className="mb-6 max-w-xl space-y-3 rounded-xl border border-gray-200 bg-white p-4">
          <h2 className="text-sm font-semibold text-gray-900">Enter a score</h2>
          <label className="block text-sm text-gray-700">
            Pupil
            <select className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2" value={scorePupilId} onChange={(event) => { setScorePupilId(event.target.value); setSubjectId(''); }} required>
              <option value="">Choose a pupil</option>
              {entry.pupils.map((pupil) => (
                <option key={pupil.pupilId} value={pupil.pupilId}>{pupil.pupilName}</option>
              ))}
            </select>
          </label>
          <label className="block text-sm text-gray-700">
            Subject
            <select className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2" value={subjectId} onChange={(event) => setSubjectId(event.target.value)} required>
              <option value="">Choose a subject</option>
              {scoreSubjects.map((subject) => (
                <option key={`${subject.classId}-${subject.subjectId}`} value={subject.subjectId}>{subject.name}</option>
              ))}
            </select>
          </label>
          <label className="block text-sm text-gray-700">
            Term
            <select className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2" value={termId} onChange={(event) => setTermId(event.target.value)} required>
              <option value="">Choose a term</option>
              {entry.terms.map((term) => (
                <option key={term.id} value={term.id}>{term.name}</option>
              ))}
            </select>
          </label>
          <label className="block text-sm text-gray-700">
            Assessment
            <select className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2" value={assessmentType} onChange={(event) => setAssessmentType(event.target.value)}>
              {entry.assessmentTypes.map((type) => (
                <option key={type} value={type}>{type}</option>
              ))}
            </select>
          </label>
          <label className="block text-sm text-gray-700">
            Score
            <input className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2" type="number" min={0} max={100} value={score} onChange={(event) => setScore(event.target.value)} required />
          </label>
          <label className="block text-sm text-gray-700">
            Comment
            <textarea className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2" rows={2} value={comment} onChange={(event) => setComment(event.target.value)} />
          </label>
          <button type="submit" disabled={busyId === 'score'} className="rounded-lg bg-gray-900 px-3 py-2 text-sm font-medium text-white disabled:opacity-50">Save score</button>
        </form>
      )}

      {staff && user?.role !== 'ADMIN' && nurseryPupils.length > 0 && (
        <form onSubmit={recordObservation} className="mb-6 max-w-xl space-y-3 rounded-xl border border-gray-200 bg-white p-4">
          <h2 className="text-sm font-semibold text-gray-900">Record a Nursery observation</h2>
          <label className="block text-sm text-gray-700">
            Pupil
            <select className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2" value={pupilId} onChange={(event) => setPupilId(event.target.value)} required>
              <option value="">Choose a pupil</option>
              {nurseryPupils.map((pupil) => (
                <option key={pupil.pupilId} value={pupil.pupilId}>{pupil.pupilName}</option>
              ))}
            </select>
          </label>
          <label className="block text-sm text-gray-700">
            Area
            <select className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2" value={area} onChange={(event) => setArea(event.target.value)}>
              {(areas.length ? areas : ['Communication and Language']).map((item) => (
                <option key={item} value={item}>{item}</option>
              ))}
            </select>
          </label>
          <label className="block text-sm text-gray-700">
            Observation
            <textarea className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2" rows={3} value={note} onChange={(event) => setNote(event.target.value)} required />
          </label>
          <button type="submit" disabled={busyId === 'new'} className="rounded-lg bg-gray-900 px-3 py-2 text-sm font-medium text-white disabled:opacity-50">
            Save observation
          </button>
        </form>
      )}

      {loading ? (
        <p className="text-sm text-gray-500">Loading…</p>
      ) : groups ? (
        <div className="space-y-6">
          {groups.map((group) => (
            <section key={group.pupilId} className="min-w-0 rounded-xl border border-gray-200 bg-white p-4">
              <h2 className="text-base font-semibold text-gray-900">
                {group.pupilName}
                {group.schoolName ? ` · ${group.schoolName}` : ''}
                {group.keyStage ? ` · ${group.keyStage}` : ''}
              </h2>
              <p className="mb-3 text-sm text-gray-500">{group.kind === 'observations' ? 'Observations' : 'Scores'}</p>
              {group.items.length === 0 ? (
                <p className="text-sm text-gray-500">Nothing has been released for this child yet.</p>
              ) : (
                <ul className="space-y-3">
                  {group.items.map((item) => (
                    <li key={item.id} className="min-w-0 border-t border-gray-100 pt-3 text-sm text-gray-700">
                      {item.kind === 'observation' ? (
                        <>
                          <p className="font-medium text-gray-900">{item.area}</p>
                          <p className="mt-1 break-words">{item.note}</p>
                        </>
                      ) : (
                        <>
                          <p className="font-medium text-gray-900">{item.subject} · {item.score}/{item.maxScore}</p>
                          <p className="text-gray-500">{item.term}</p>
                          {item.comment && <p className="mt-1 break-words">{item.comment}</p>}
                        </>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          ))}
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-gray-200 bg-white">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-gray-500">Pupil</th>
                  <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-gray-500">Progress</th>
                  <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-gray-500">Status</th>
                  <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-gray-500"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {(items ?? []).length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-4 py-3 text-sm text-gray-500">No progress recorded.</td>
                  </tr>
                ) : (items ?? []).map((item) => (
                  <tr key={item.id}>
                    <td className="px-4 py-3 text-sm text-gray-900">{item.pupilName}<div className="text-xs text-gray-500">{item.schoolName}</div></td>
                    <td className="max-w-xs px-4 py-3 text-sm text-gray-700">
                      {item.kind === 'observation' ? (
                        <span className="break-words">{item.area}: {item.note}</span>
                      ) : (
                        <span>{item.subject} {item.score}/{item.maxScore}{item.comment ? ` — ${item.comment}` : ''}</span>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-sm text-gray-600">{item.released ? 'Released' : 'Not released'}</td>
                    <td className="whitespace-nowrap px-4 py-3 text-sm">
                      {!item.released && user?.role !== 'ADMIN' && (
                        <button type="button" onClick={() => release(item)} disabled={busyId === item.id} className="rounded-lg border border-gray-300 px-3 py-1 text-sm font-medium text-gray-900 disabled:opacity-50">
                          Release
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
