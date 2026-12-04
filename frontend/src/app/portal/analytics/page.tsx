'use client';

import { useEffect, useState } from 'react';
import { apiFetch } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import {
  LineChart, Line, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer,
} from 'recharts';

interface PupilOption {
  studentId: string;
  firstName: string;
  lastName: string;
  schoolName: string;
  phase: string;
  canSignIn: boolean;
}

interface Trend {
  termName: string;
  overallAverage: number;
  subjectAverages: Record<string, number>;
}

interface Comparison {
  subject: string;
  myAverage: number;
  classAverage: number;
}

interface Progress {
  kind: 'observation' | 'scores';
  pupil: PupilOption | null;
  includesUnreleased: boolean;
  observations?: { area: string; note: string; released: boolean }[];
  trends?: Trend[];
  comparison?: Comparison[];
}

const CHART_COLOURS = ['#2563eb', '#dc2626', '#16a34a', '#9333ea', '#ea580c', '#0891b2'];

export default function AnalyticsPage() {
  const { user, token } = useAuth();
  const role = user?.role || '';
  const [pupils, setPupils] = useState<PupilOption[]>([]);
  const [selected, setSelected] = useState('');
  const [progress, setProgress] = useState<Progress | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!token || !role) return;
    let cancelled = false;
    setLoading(true);
    apiFetch('/analytics/pupils', { token })
      .then((rows: PupilOption[]) => {
        if (cancelled) return;
        setPupils(rows);
        setSelected(rows[0]?.studentId || '');
        if (rows.length === 0) setLoading(false);
      })
      .catch((err: any) => {
        if (!cancelled) {
          setError(err.message || 'Progress could not be loaded.');
          setLoading(false);
        }
      });
    return () => { cancelled = true; };
  }, [token, role]);

  useEffect(() => {
    if (!token || !selected) return;
    let cancelled = false;
    setLoading(true);
    setError('');
    apiFetch(`/analytics/student/${selected}`, { token })
      .then((data: Progress) => { if (!cancelled) setProgress(data); })
      .catch((err: any) => { if (!cancelled) setError(err.message || 'Progress could not be loaded.'); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [token, selected]);

  const trends = progress?.trends ?? [];
  const comparison = progress?.comparison ?? [];
  const allSubjects = Array.from(new Set(trends.flatMap((trend) => Object.keys(trend.subjectAverages))));
  const trendChartData = trends.map((trend) => ({
    term: trend.termName,
    Overall: trend.overallAverage,
    ...trend.subjectAverages,
  }));

  return (
    <div className="min-w-0 max-w-full">
      <h1 className="mb-2 text-2xl font-bold text-gray-900">Progress</h1>
      <p className="mb-6 text-sm text-gray-600">
        A family sees progress after it is released. Nursery progress is an observation, not a score.
      </p>
      {error && <p className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}

      {pupils.length > 1 && (
        <div className="mb-6">
          <label htmlFor="pupil" className="mb-1 block text-sm font-medium text-gray-700">Pupil</label>
          <select id="pupil" className="rounded-lg border px-3 py-2 text-sm" value={selected} onChange={(e) => setSelected(e.target.value)}>
            {pupils.map((pupil) => (
              <option key={pupil.studentId} value={pupil.studentId}>
                {pupil.firstName} {pupil.lastName} · {pupil.schoolName}{pupil.canSignIn ? '' : ' · Cannot sign in'}
              </option>
            ))}
          </select>
        </div>
      )}

      {loading ? (
        <div className="flex justify-center py-16"><div className="h-8 w-8 animate-spin rounded-full border-4 border-brand-700 border-t-transparent" /></div>
      ) : progress?.kind === 'observation' ? (
        <div className="rounded-xl border bg-white p-6">
          <h2 className="mb-1 text-lg font-semibold text-gray-900">{progress.pupil?.firstName} {progress.pupil?.lastName}</h2>
          <p className="mb-4 text-sm text-gray-500">{progress.pupil?.schoolName} · Cannot sign in. Nursery progress is an observation, not a score.</p>
          {(progress.observations ?? []).length === 0 ? (
            <p className="py-8 text-center text-gray-500">No released observation yet.</p>
          ) : (
            <div className="space-y-4">
              {progress.observations?.map((item) => (
                <div key={item.area} className="rounded-lg bg-gray-50 p-4">
                  <p className="text-sm font-semibold text-gray-800">{item.area}</p>
                  <p className="mt-1 text-sm text-gray-700">{item.note}</p>
                  {!item.released && <p className="mt-2 text-xs text-amber-700">Not released to the family.</p>}
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-8">
          {progress?.includesUnreleased && (
            <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800">This includes progress the family has not seen yet.</p>
          )}
          <div className="min-w-0 max-w-full overflow-hidden rounded-xl border bg-white p-6">
            <h2 className="mb-4 text-lg font-semibold text-gray-800">Released scores</h2>
            {trendChartData.length === 0 ? (
              <p className="py-8 text-center text-gray-500">No released progress yet.</p>
            ) : (
              <ResponsiveContainer width="100%" height={320}>
                <LineChart data={trendChartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                  <XAxis dataKey="term" tick={{ fontSize: 12 }} />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 12 }} />
                  <Tooltip />
                  <Legend />
                  <Line type="monotone" dataKey="Overall" stroke="#1e40af" strokeWidth={3} dot={{ r: 5 }} />
                  {allSubjects.map((subject, index) => (
                    <Line key={subject} type="monotone" dataKey={subject} stroke={CHART_COLOURS[index % CHART_COLOURS.length]} strokeWidth={2} strokeDasharray="5 5" dot={{ r: 3 }} />
                  ))}
                </LineChart>
              </ResponsiveContainer>
            )}
          </div>

          <div className="min-w-0 max-w-full overflow-hidden rounded-xl border bg-white p-6">
            <h2 className="mb-4 text-lg font-semibold text-gray-800">Score against the class</h2>
            {comparison.length === 0 ? (
              <p className="py-8 text-center text-gray-500">No released progress yet.</p>
            ) : (
              <ResponsiveContainer width="100%" height={320}>
                <BarChart data={comparison} barGap={8}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                  <XAxis dataKey="subject" tick={{ fontSize: 12 }} />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 12 }} />
                  <Tooltip />
                  <Legend />
                  <Bar dataKey="myAverage" name="This pupil" fill="#2563eb" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="classAverage" name="Class" fill="#9ca3af" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
