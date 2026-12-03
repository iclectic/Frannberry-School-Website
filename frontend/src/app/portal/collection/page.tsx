'use client';

import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '@/lib/auth-context';
import { apiFetch } from '@/lib/api';

type Permission = {
  id: string;
  pupilId: string;
  pupilName: string;
  schoolName: string | null;
  adultName: string;
  relationship: string;
  phone: string | null;
};

type Pupil = { pupilId: string; pupilName: string; schoolName: string | null };

export default function CollectionPage() {
  const { user, token } = useAuth();
  const [items, setItems] = useState<Permission[]>([]);
  const [pupils, setPupils] = useState<Pupil[]>([]);
  const [pupilId, setPupilId] = useState('');
  const [adultName, setAdultName] = useState('');
  const [relationship, setRelationship] = useState('');
  const [phone, setPhone] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const isParent = user?.role === 'PARENT';

  const load = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError('');
    try {
      const data = await apiFetch<{ items: Permission[]; pupils: Pupil[] }>('/collection/permissions', { token });
      setItems(data.items ?? []);
      setPupils(data.pupils ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load collection permissions.');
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
      await apiFetch('/collection/permissions', {
        token,
        method: 'POST',
        body: JSON.stringify({ studentId: pupilId, adultName, relationship, phone: phone || undefined }),
      });
      setAdultName('');
      setRelationship('');
      setPhone('');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save this adult.');
    } finally {
      setBusy(false);
    }
  }

  async function remove(id: string) {
    if (!token) return;
    setError('');
    try {
      await apiFetch(`/collection/permissions/${id}`, { token, method: 'DELETE' });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not remove this adult.');
    }
  }

  const groups = new Map<string, { pupilName: string; schoolName: string | null; items: Permission[] }>();
  for (const item of items) {
    const group = groups.get(item.pupilId) ?? { pupilName: item.pupilName, schoolName: item.schoolName, items: [] };
    group.items.push(item);
    groups.set(item.pupilId, group);
  }

  return (
    <div className="min-w-0">
      <h1 className="mb-2 text-2xl font-bold text-gray-900">Collection</h1>
      <p className="mb-6 max-w-2xl text-sm text-gray-600">
        A parent names the adults who may collect their child. The child’s teacher and headteacher can see that list. Only a parent can change it.
      </p>
      {error && <p className="mb-4 text-sm text-red-700">{error}</p>}
      {isParent && (
        <form onSubmit={submit} className="mb-6 max-w-xl space-y-3 rounded-xl border border-gray-200 bg-white p-4">
          <h2 className="text-sm font-semibold text-gray-900">Add an adult</h2>
          <label className="block text-sm text-gray-700">
            Child
            <select className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2" value={pupilId} onChange={(event) => setPupilId(event.target.value)} required>
              <option value="">Choose a child</option>
              {pupils.map((pupil) => (
                <option key={pupil.pupilId} value={pupil.pupilId}>{pupil.pupilName}{pupil.schoolName ? ` · ${pupil.schoolName}` : ''}</option>
              ))}
            </select>
          </label>
          <label className="block text-sm text-gray-700">
            Name
            <input className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2" value={adultName} onChange={(event) => setAdultName(event.target.value)} required />
          </label>
          <label className="block text-sm text-gray-700">
            Relationship
            <input className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2" value={relationship} onChange={(event) => setRelationship(event.target.value)} required />
          </label>
          <label className="block text-sm text-gray-700">
            Phone
            <input className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2" value={phone} onChange={(event) => setPhone(event.target.value)} />
          </label>
          <button type="submit" disabled={busy} className="rounded-lg bg-gray-900 px-3 py-2 text-sm font-medium text-white disabled:opacity-50">Save</button>
        </form>
      )}
      {loading ? <p className="text-sm text-gray-500">Loading…</p> : error ? null : groups.size === 0 ? (
        <p className="text-sm text-gray-500">No collection permissions yet.</p>
      ) : (
        <div className="space-y-4">
          {[...groups.entries()].map(([pupilIdKey, group]) => (
            <section key={pupilIdKey} className="min-w-0 rounded-xl border border-gray-200 bg-white p-4">
              <h2 className="text-base font-semibold text-gray-900">{group.pupilName}{group.schoolName ? ` · ${group.schoolName}` : ''}</h2>
              <ul className="mt-3 space-y-2">
                {group.items.map((item) => (
                  <li key={item.id} className="flex min-w-0 flex-wrap items-center justify-between gap-2 border-t border-gray-100 pt-2 text-sm text-gray-700">
                    <span className="break-words">{item.adultName} · {item.relationship}{item.phone ? ` · ${item.phone}` : ''}</span>
                    {isParent && (
                      <button type="button" onClick={() => remove(item.id)} className="rounded-lg border border-gray-300 px-3 py-1 text-sm">Remove</button>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
