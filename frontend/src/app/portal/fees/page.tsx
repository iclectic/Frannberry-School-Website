'use client';

import { useEffect, useState } from 'react';
import { apiFetch } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';

interface Invoice {
  id: string;
  invoiceNo: string;
  amount: number;
  amountPaid: number;
  status: string;
  dueDate: string;
  student?: {
    firstName?: string;
    lastName?: string;
    user?: { firstName: string; lastName: string } | null;
    school?: { name: string; phase: string } | null;
  };
  feeTemplate?: { name: string };
}

interface FeeTemplate {
  id: string;
  name: string;
  description?: string;
  amount: number;
  school?: { id: string; name: string; phase: string };
  term?: { name: string };
  class?: { name: string };
  dueDate?: string;
}

interface ChildFees {
  studentId: string;
  firstName: string;
  lastName: string;
  schoolName: string;
  phase: string;
  canSignIn: boolean;
  invoices: Invoice[];
}

interface SchoolOption {
  id: string | null;
  name: string;
  phase: string;
}

const STATUS_BADGE: Record<string, string> = {
  PAID: 'bg-green-100 text-green-800',
  PARTIAL: 'bg-yellow-100 text-yellow-800',
  UNPAID: 'bg-red-100 text-red-800',
  OVERDUE: 'bg-red-200 text-red-900',
};

function naira(amount: number) {
  return new Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN', maximumFractionDigits: 0 }).format(amount);
}

function dueDate(value: string) {
  return new Date(value).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Africa/Lagos' });
}

function pupilLabel(invoice: Invoice) {
  const student = invoice.student;
  const first = student?.firstName || student?.user?.firstName || '';
  const last = student?.lastName || student?.user?.lastName || '';
  return `${first} ${last}`.trim();
}

export default function FeesPage() {
  const { user, token } = useAuth();
  const role = user?.role || '';
  const [tab, setTab] = useState<'invoices' | 'templates'>('invoices');
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [parentData, setParentData] = useState<ChildFees[]>([]);
  const [templates, setTemplates] = useState<FeeTemplate[]>([]);
  const [schools, setSchools] = useState<SchoolOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedInvoice, setSelectedInvoice] = useState<Invoice | null>(null);
  const [showPayment, setShowPayment] = useState(false);
  const [payForm, setPayForm] = useState({ amount: '', method: 'BANK_TRANSFER', reference: '', note: '' });
  const [showTemplate, setShowTemplate] = useState(false);
  const [tplForm, setTplForm] = useState({ name: '', description: '', amount: '', dueDate: '', schoolId: '' });

  useEffect(() => {
    if (!token || !role) return;
    let cancelled = false;
    setLoading(true);
    setError('');
    const load = async () => {
      try {
        if (role === 'ADMIN' || role === 'HEAD') {
          if (role === 'ADMIN' && tab === 'templates') {
            const [data, phases] = await Promise.all([
              apiFetch('/fees/templates', { token }),
              apiFetch('/school/phases'),
            ]);
            if (!cancelled) {
              setTemplates(data);
              setSchools((phases.schools || []).filter((school: SchoolOption) => school.id));
            }
          } else {
            const data = await apiFetch('/fees/invoices', { token });
            if (!cancelled) setInvoices(data);
          }
        } else {
          const data = await apiFetch('/fees/my', { token });
          if (cancelled) return;
          if (role === 'PARENT') setParentData(data);
          else setInvoices(data);
        }
      } catch (err: any) {
        if (!cancelled) setError(err.message || 'Fees could not be loaded.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    load();
    return () => { cancelled = true; };
  }, [token, role, tab]);

  async function reload() {
    if (!token) return;
    if (role === 'PARENT') setParentData(await apiFetch('/fees/my', { token }));
    else if (role === 'ADMIN' && tab === 'templates') setTemplates(await apiFetch('/fees/templates', { token }));
    else setInvoices(await apiFetch(role === 'STUDENT' ? '/fees/my' : '/fees/invoices', { token }));
  }

  async function handleRecordPayment(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedInvoice || !token) return;
    setError('');
    try {
      await apiFetch('/fees/payments', {
        method: 'POST',
        token,
        body: JSON.stringify({
          invoiceId: selectedInvoice.id,
          amount: Number(payForm.amount),
          method: payForm.method,
          reference: payForm.reference || undefined,
          note: payForm.note || undefined,
        }),
      });
      setShowPayment(false);
      setPayForm({ amount: '', method: 'BANK_TRANSFER', reference: '', note: '' });
      setSelectedInvoice(null);
      await reload();
    } catch (err: any) {
      setError(err.message || 'The payment was not recorded.');
    }
  }

  async function handleCreateTemplate(e: React.FormEvent) {
    e.preventDefault();
    if (!token) return;
    setError('');
    try {
      await apiFetch('/fees/templates', {
        method: 'POST',
        token,
        body: JSON.stringify({
          name: tplForm.name,
          description: tplForm.description || undefined,
          amount: Number(tplForm.amount),
          schoolId: tplForm.schoolId,
          dueDate: tplForm.dueDate || undefined,
        }),
      });
      setShowTemplate(false);
      setTplForm({ name: '', description: '', amount: '', dueDate: '', schoolId: '' });
      await reload();
    } catch (err: any) {
      setError(err.message || 'The fee was not created.');
    }
  }

  async function handleGenerate(templateId: string) {
    if (!token) return;
    setError('');
    try {
      const res = await apiFetch('/fees/invoices/generate', {
        method: 'POST',
        token,
        body: JSON.stringify({ feeTemplateId: templateId }),
      });
      setTab('invoices');
      setError('');
      alert(`Generated ${res.generated} invoice(s) for this school.`);
    } catch (err: any) {
      setError(err.message || 'Invoices were not generated.');
    }
  }

  function renderInvoiceTable(list: Invoice[], showPupil: boolean) {
    if (list.length === 0) return <p className="py-8 text-center text-sm text-gray-500">No invoices for this school.</p>;
    return (
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 text-left">
            <tr>
              <th className="px-4 py-3 font-medium text-gray-600">Invoice</th>
              {showPupil && <th className="px-4 py-3 font-medium text-gray-600">Pupil</th>}
              <th className="px-4 py-3 font-medium text-gray-600">Fee</th>
              <th className="px-4 py-3 font-medium text-gray-600">Amount</th>
              <th className="px-4 py-3 font-medium text-gray-600">Paid</th>
              <th className="px-4 py-3 font-medium text-gray-600">Balance</th>
              <th className="px-4 py-3 font-medium text-gray-600">Due</th>
              <th className="px-4 py-3 font-medium text-gray-600">Status</th>
              {role === 'ADMIN' && <th className="px-4 py-3 font-medium text-gray-600">Actions</th>}
            </tr>
          </thead>
          <tbody className="divide-y">
            {list.map((invoice) => (
              <tr key={invoice.id}>
                <td className="px-4 py-3 font-mono text-xs">{invoice.invoiceNo}</td>
                {showPupil && (
                  <td className="px-4 py-3">
                    {pupilLabel(invoice)}
                    {invoice.student?.school?.name ? <span className="block text-xs text-gray-500">{invoice.student.school.name}</span> : null}
                  </td>
                )}
                <td className="px-4 py-3">{invoice.feeTemplate?.name}</td>
                <td className="px-4 py-3 font-medium">{naira(invoice.amount)}</td>
                <td className="px-4 py-3 text-green-700">{naira(invoice.amountPaid)}</td>
                <td className="px-4 py-3 text-red-700">{naira(invoice.amount - invoice.amountPaid)}</td>
                <td className="px-4 py-3">{dueDate(invoice.dueDate)}</td>
                <td className="px-4 py-3">
                  <span className={`rounded-full px-2 py-1 text-xs font-medium ${STATUS_BADGE[invoice.status] || 'bg-gray-100'}`}>{invoice.status}</span>
                </td>
                {role === 'ADMIN' && (
                  <td className="px-4 py-3">
                    {invoice.status !== 'PAID' && (
                      <button
                        onClick={() => {
                          setSelectedInvoice(invoice);
                          setShowPayment(true);
                          setPayForm({ ...payForm, amount: String(invoice.amount - invoice.amountPaid) });
                        }}
                        className="rounded bg-green-700 px-3 py-1 text-xs text-white hover:bg-green-800"
                      >
                        Record payment
                      </button>
                    )}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }

  return (
    <div>
      <h1 className="mb-2 text-2xl font-bold text-gray-900">Fees</h1>
      <p className="mb-6 text-sm text-gray-600">
        Fees are in naira and belong to one school. The office records payments.
      </p>
      {error && <p className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}

      {role === 'ADMIN' && (
        <div className="mb-6 flex gap-2">
          <button onClick={() => setTab('invoices')} className={`rounded-lg px-4 py-2 text-sm font-medium ${tab === 'invoices' ? 'bg-brand-700 text-white' : 'bg-gray-100 text-gray-700'}`}>Invoices</button>
          <button onClick={() => setTab('templates')} className={`rounded-lg px-4 py-2 text-sm font-medium ${tab === 'templates' ? 'bg-brand-700 text-white' : 'bg-gray-100 text-gray-700'}`}>Fee templates</button>
        </div>
      )}

      {showPayment && selectedInvoice && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <form onSubmit={handleRecordPayment} className="w-full max-w-md space-y-4 rounded-xl bg-white p-6">
            <h3 className="text-lg font-semibold">Record payment — {selectedInvoice.invoiceNo}</h3>
            <div>
              <label className="mb-1 block text-sm font-medium text-gray-700">Amount (naira)</label>
              <input type="number" min="1" step="1" required className="w-full rounded-lg border px-3 py-2 text-sm" value={payForm.amount} onChange={(e) => setPayForm({ ...payForm, amount: e.target.value })} />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-gray-700">Method</label>
              <select className="w-full rounded-lg border px-3 py-2 text-sm" value={payForm.method} onChange={(e) => setPayForm({ ...payForm, method: e.target.value })}>
                {['CASH', 'BANK_TRANSFER', 'CARD', 'ONLINE', 'OTHER'].map((method) => <option key={method} value={method}>{method.replace('_', ' ')}</option>)}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-gray-700">Reference</label>
              <input className="w-full rounded-lg border px-3 py-2 text-sm" value={payForm.reference} onChange={(e) => setPayForm({ ...payForm, reference: e.target.value })} />
            </div>
            <div className="flex gap-3">
              <button type="submit" className="rounded-lg bg-green-700 px-6 py-2 text-sm font-medium text-white">Confirm payment</button>
              <button type="button" onClick={() => { setShowPayment(false); setSelectedInvoice(null); }} className="rounded-lg border px-4 py-2 text-sm">Cancel</button>
            </div>
          </form>
        </div>
      )}

      {loading ? (
        <div className="flex justify-center py-16"><div className="h-8 w-8 animate-spin rounded-full border-4 border-brand-700 border-t-transparent" /></div>
      ) : role === 'ADMIN' && tab === 'templates' ? (
        <div>
          <div className="mb-4 flex justify-end">
            <button onClick={() => setShowTemplate(!showTemplate)} className="rounded-lg bg-brand-700 px-4 py-2 text-sm text-white">New fee</button>
          </div>
          {showTemplate && (
            <form onSubmit={handleCreateTemplate} className="mb-6 grid grid-cols-1 gap-4 rounded-xl border bg-white p-6 md:grid-cols-2">
              <div>
                <label className="mb-1 block text-sm font-medium text-gray-700">School</label>
                <select required className="w-full rounded-lg border px-3 py-2 text-sm" value={tplForm.schoolId} onChange={(e) => setTplForm({ ...tplForm, schoolId: e.target.value })}>
                  <option value="">Choose a school</option>
                  {schools.map((school) => <option key={school.id || school.phase} value={school.id || ''}>{school.name}</option>)}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-sm font-medium text-gray-700">Name</label>
                <input required className="w-full rounded-lg border px-3 py-2 text-sm" value={tplForm.name} onChange={(e) => setTplForm({ ...tplForm, name: e.target.value })} />
              </div>
              <div>
                <label className="mb-1 block text-sm font-medium text-gray-700">Amount (naira)</label>
                <input type="number" min="1" step="1" required className="w-full rounded-lg border px-3 py-2 text-sm" value={tplForm.amount} onChange={(e) => setTplForm({ ...tplForm, amount: e.target.value })} />
              </div>
              <div>
                <label className="mb-1 block text-sm font-medium text-gray-700">Due date</label>
                <input type="date" className="w-full rounded-lg border px-3 py-2 text-sm" value={tplForm.dueDate} onChange={(e) => setTplForm({ ...tplForm, dueDate: e.target.value })} />
              </div>
              <div className="md:col-span-2">
                <label className="mb-1 block text-sm font-medium text-gray-700">Description</label>
                <input className="w-full rounded-lg border px-3 py-2 text-sm" value={tplForm.description} onChange={(e) => setTplForm({ ...tplForm, description: e.target.value })} />
              </div>
              <div className="flex gap-3 md:col-span-2">
                <button type="submit" className="rounded-lg bg-brand-700 px-6 py-2 text-sm font-medium text-white">Create fee</button>
                <button type="button" onClick={() => setShowTemplate(false)} className="rounded-lg border px-4 py-2 text-sm">Cancel</button>
              </div>
            </form>
          )}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {templates.map((template) => (
              <div key={template.id} className="rounded-xl border bg-white p-5">
                <p className="text-xs font-medium uppercase tracking-wide text-gray-400">{template.school?.name}</p>
                <h3 className="mb-1 font-semibold text-gray-900">{template.name}</h3>
                {template.description && <p className="mb-2 text-sm text-gray-500">{template.description}</p>}
                <p className="mb-2 text-2xl font-bold text-brand-800">{naira(template.amount)}</p>
                {template.class && <p className="text-xs text-gray-500">Class: {template.class.name}</p>}
                {template.dueDate && <p className="text-xs text-gray-500">Due: {dueDate(template.dueDate)}</p>}
                <button onClick={() => handleGenerate(template.id)} className="mt-3 w-full rounded-lg bg-green-700 px-4 py-1.5 text-sm text-white">
                  Generate invoices
                </button>
              </div>
            ))}
            {templates.length === 0 && <p className="col-span-full py-12 text-center text-gray-500">No fees yet.</p>}
          </div>
        </div>
      ) : role === 'PARENT' ? (
        <div className="space-y-6">
          {parentData.length === 0 ? (
            <p className="py-12 text-center text-gray-500">No fee records found.</p>
          ) : parentData.map((child) => (
            <div key={child.studentId}>
              <h2 className="mb-1 font-semibold text-gray-900">{child.firstName} {child.lastName}</h2>
              <p className="mb-3 text-sm text-gray-500">
                {child.schoolName}
                {child.canSignIn ? '' : ' · Cannot sign in'}
              </p>
              <div className="overflow-hidden rounded-xl border bg-white">
                {renderInvoiceTable(child.invoices || [], false)}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border bg-white">
          {renderInvoiceTable(invoices, role !== 'STUDENT')}
        </div>
      )}
    </div>
  );
}
