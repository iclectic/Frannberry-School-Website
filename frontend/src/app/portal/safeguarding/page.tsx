'use client';

import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '@/lib/auth-context';
import { apiFetch } from '@/lib/api';

type Note = {
  id: string;
  pupilName: string;
  schoolName: string | null;
  body: string;
  recordedByName: string;
  recordedAt: string;
};

type Pupil = { pupilId: string; pupilName: string; schoolName: string | null };

export default function SafeguardingPage() {
  const { user, token } = useAuth();
  const [items, setItems] = useState<Note[]>([]);
  const [pupils, setPupils] = useState<Pupil[]>([]);
  const [pupilId, setPupilId] = useState('');
  const [body, setBody] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const canWrite = user?.role === 'TEACHER' || user?.role === 'HEAD';

  const load = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError('');
    try {
      const data = await apiFetch<{ items: Note[]; pupils: Pupil[] }>('/safeguarding/notes', { token });
      setItems(data.items ?? []);
      setPupils(data.pupils ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load safeguarding notes.');
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => { load(); }, [load]);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!token) return;
    setBusy(true);
    setError('');
    try {
      await apiFetch('/safeguarding/notes', { token, method: 'POST', body: JSON.stringify({ studentId: pupilId, body }) });
      setBody('');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save the note.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-w-0">
      <h1 className="mb-2 text-2xl font-bold text-gray-900">Safeguarding</h1>
      <p className="mb-6 max-w-2xl text-sm text-gray-600">
        A safeguarding note stays with the school. It is not shown to the family. A teacher sees the notes they wrote. The headteacher sees their school. The office can read every school and does not write notes.
      </p>
      {error && <p className="mb-4 text-sm text-red-700">{error}</p>}
      {canWrite && (
        <form onSubmit={submit} className="mb-6 max-w-xl space-y-3 rounded-xl border border-gray-200 bg-white p-4">
          <h2 className="text-sm font-semibold text-gray-900">Record a note</h2>
          <label className="block text-sm text-gray-700">
            Pupil
            <select className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2" value={pupilId} onChange={(event) => setPupilId(event.target.value)} required>
              <option value="">Choose a pupil</option>
              {pupils.map((pupil) => (
                <option key={pupil.pupilId} value={pupil.pupilId}>{pupil.pupilName}{pupil.schoolName ? ` · ${pupil.schoolName}` : ''}</option>
              ))}
            </select>
          </label>
          <label className="block text-sm text-gray-700">
            Note
            <textarea className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2" rows={4} value={body} onChange={(event) => setBody(event.target.value)} required />
          </label>
          <button type="submit" disabled={busy} className="rounded-lg bg-gray-900 px-3 py-2 text-sm font-medium text-white disabled:opacity-50">Save note</button>
        </form>
      )}
      {loading ? <p className="text-sm text-gray-500">Loading…</p> : error ? null : items.length === 0 ? (
        <p className="text-sm text-gray-500">No safeguarding notes to show.</p>
      ) : (
        <ul className="space-y-3">
          {items.map((note) => (
            <li key={note.id} className="min-w-0 rounded-xl border border-gray-200 bg-white p-4">
              <p className="text-sm font-semibold text-gray-900">{note.pupilName}{note.schoolName ? ` · ${note.schoolName}` : ''}</p>
              <p className="mt-2 break-words text-sm text-gray-700">{note.body}</p>
              <p className="mt-2 text-xs text-gray-500">Recorded by {note.recordedByName}</p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
