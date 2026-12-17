import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { CalendarDays, CalendarPlus, Check, Search, Undo2, X } from 'lucide-react';
import { leaveApi } from '../api/services';
import { errorMessage } from '../api/client';
import { useAsync, useDebounced } from '../hooks/useAsync';
import { useAuth } from '../context/AuthContext';
import { Avatar, Card, PageHeader, Tabs } from '../components/ui/Card';
import Button from '../components/ui/Button';
import Modal, { ConfirmDialog } from '../components/ui/Modal';
import { Field, Input, Select, Textarea } from '../components/ui/Field';
import { StatusBadge } from '../components/ui/Badge';
import { EmptyState, ErrorState, PageLoader } from '../components/ui/States';
import { daysBetween, DEPARTMENTS, fmtDate, LEAVE_LABELS, todayISO } from '../utils/format';

/* ------------------------------ Apply modal ------------------------------ */
function ApplyLeaveModal({ open, onClose, onCreated, balances }) {
  const empty = { leaveType: 'casual', startDate: '', endDate: '', reason: '' };
  const [form, setForm] = useState(empty);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  useEffect(() => { if (open) { setForm(empty); setErrors({}); } }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const days = form.startDate && form.endDate && form.endDate >= form.startDate ? daysBetween(form.startDate, form.endDate) : 0;
  const bal = balances?.find((b) => b.type === form.leaveType);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value, ...(k === 'startDate' && (!f.endDate || f.endDate < e.target.value) ? { endDate: e.target.value } : {}) }));

  const validate = () => {
    const e = {};
    if (!form.startDate) e.startDate = 'Choose a start date';
    else if (form.startDate < todayISO()) e.startDate = 'Start date cannot be in the past';
    if (!form.endDate) e.endDate = 'Choose an end date';
    else if (form.startDate && form.endDate < form.startDate) e.endDate = 'End date must be on or after the start date';
    if (form.startDate && form.endDate && form.startDate.slice(0, 4) !== form.endDate.slice(0, 4)) e.endDate = 'A request cannot span two calendar years';
    if (form.reason.trim().length < 5) e.reason = 'Please give a short reason (at least 5 characters)';
    if (bal && days > bal.remaining && form.startDate.slice(0, 4) === String(new Date().getFullYear())) e.endDate = `Only ${Math.max(0, bal.remaining)} ${bal.label.toLowerCase()} day(s) remaining`;
    setErrors(e);
    return !Object.keys(e).length;
  };

  const submit = async (e) => {
    e.preventDefault();
    if (!validate()) return;
    setSaving(true);
    try {
      await leaveApi.create({ ...form, reason: form.reason.trim() });
      toast.success('Leave request submitted');
      onCreated();
      onClose();
    } catch (err) {
      setErrors({ form: errorMessage(err) });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title="Apply for leave" description="Your request will be sent to HR for approval."
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button onClick={submit} loading={saving} disabled={saving}>Submit request</Button></>}>
      <form onSubmit={submit} className="space-y-4" noValidate>
        {errors.form && <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">{errors.form}</div>}
        <Field label="Leave type" hint={bal ? `${bal.remaining} of ${bal.allocated} days remaining this year` : undefined}>
          <Select value={form.leaveType} onChange={set('leaveType')}>{Object.entries(LEAVE_LABELS).map(([k, v]) => <option key={k} value={k}>{v} leave</option>)}</Select>
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Start date" error={errors.startDate}><Input type="date" min={todayISO()} value={form.startDate} onChange={set('startDate')} /></Field>
          <Field label="End date" error={errors.endDate}><Input type="date" min={form.startDate || todayISO()} value={form.endDate} onChange={set('endDate')} /></Field>
        </div>
        {days > 0 && <p className="rounded-lg bg-brand-50 px-3 py-2 text-sm text-brand-700">Duration: <strong>{days} day{days > 1 ? 's' : ''}</strong></p>}
        <Field label="Reason" error={errors.reason}><Textarea value={form.reason} onChange={set('reason')} maxLength={1000} placeholder="Briefly describe the reason for your leave" /></Field>
      </form>
    </Modal>
  );
}

/* ------------------------------ Employee view ------------------------------ */
function MyLeaves() {
  const [params, setParams] = useSearchParams();
  const [applyOpen, setApplyOpen] = useState(params.get('apply') === '1');
  const [withdraw, setWithdraw] = useState(null);
  const [busy, setBusy] = useState(false);
  const { data, loading, error, reload } = useAsync(() => leaveApi.mine(), []);

  useEffect(() => { if (params.get('apply')) setParams({}, { replace: true }); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const doWithdraw = async () => {
    setBusy(true);
    try {
      await leaveApi.cancel(withdraw._id);
      toast.success('Request withdrawn');
      reload({ silent: true });
    } catch (err) { toast.error(errorMessage(err)); } finally { setBusy(false); setWithdraw(null); }
  };

  if (error) return <ErrorState message={error} onRetry={reload} />;
  return (
    <>
      <div className="mb-4 flex justify-end"><Button icon={CalendarPlus} onClick={() => setApplyOpen(true)}>Apply for leave</Button></div>
      {loading ? <PageLoader /> : (
        <>
          <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {data.balances.map((b) => (
              <div key={b.type} className="card p-4">
                <p className="text-xs font-medium text-slate-500">{b.label}</p>
                <p className="mt-1 text-xl font-semibold tabular-nums text-slate-900">{b.remaining}<span className="text-xs font-normal text-slate-400"> / {b.allocated}</span></p>
                <p className="text-[11px] text-slate-400">{b.used} used{b.pending ? ` · ${b.pending} pending` : ''}</p>
              </div>
            ))}
          </div>
          <Card title="Leave history" bodyClassName="p-0">
            {data.leaves.length === 0 ? (
              <EmptyState icon={CalendarDays} title="No leave requests yet" description="Apply for leave and track its status here." action={<Button size="sm" icon={CalendarPlus} onClick={() => setApplyOpen(true)}>Apply for leave</Button>} />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-slate-50 text-left text-xs font-medium uppercase tracking-wide text-slate-500">
                    <tr><th className="px-5 py-3">Type</th><th className="px-5 py-3">Dates</th><th className="px-5 py-3">Days</th><th className="px-5 py-3">Reason</th><th className="px-5 py-3">Status</th><th className="px-5 py-3" /></tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.leaves.map((l) => (
                      <tr key={l._id} className="align-top hover:bg-slate-50/60">
                        <td className="px-5 py-3 font-medium text-slate-900">{LEAVE_LABELS[l.leaveType]}</td>
                        <td className="whitespace-nowrap px-5 py-3 text-slate-600">{fmtDate(l.startDate)} – {fmtDate(l.endDate)}</td>
                        <td className="px-5 py-3 tabular-nums text-slate-600">{l.days}</td>
                        <td className="max-w-xs px-5 py-3 text-slate-600">
                          <p className="line-clamp-2">{l.reason}</p>
                          {l.status === 'rejected' && l.rejectionReason && <p className="mt-1 text-xs text-red-600">HR: {l.rejectionReason}</p>}
                        </td>
                        <td className="px-5 py-3"><StatusBadge status={l.status} />{l.reviewedBy && <p className="mt-1 text-[11px] text-slate-400">by {l.reviewedBy.name}</p>}</td>
                        <td className="px-5 py-3 text-right">{l.status === 'pending' && <Button size="sm" variant="ghost" icon={Undo2} onClick={() => setWithdraw(l)}>Withdraw</Button>}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </>
      )}
      <ApplyLeaveModal open={applyOpen} onClose={() => setApplyOpen(false)} onCreated={() => reload({ silent: true })} balances={data?.balances} />
      <ConfirmDialog open={!!withdraw} onClose={() => setWithdraw(null)} onConfirm={doWithdraw} loading={busy} title="Withdraw request?" message="This removes your pending leave request." confirmLabel="Withdraw" />
    </>
  );
}

/* ------------------------------ HR review view ------------------------------ */
function AllRequests() {
  const { user } = useAuth();
  const [status, setStatus] = useState('pending');
  const [leaveType, setLeaveType] = useState('');
  const [department, setDepartment] = useState('');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const dq = useDebounced(q);
  const [reject, setReject] = useState(null);
  const [reason, setReason] = useState('');
  const [busyId, setBusyId] = useState(null);

  useEffect(() => setPage(1), [status, leaveType, department, dq]);
  const { data, loading, error, reload } = useAsync(
    () => leaveApi.list({ status: status || undefined, leaveType: leaveType || undefined, department: department || undefined, q: dq || undefined, page, limit: 15 }),
    [status, leaveType, department, dq, page]
  );

  const review = async (leave, newStatus, rejectionReason) => {
    setBusyId(leave._id);
    try {
      await leaveApi.setStatus(leave._id, { status: newStatus, ...(rejectionReason ? { rejectionReason } : {}) });
      toast.success(`Request ${newStatus}`);
      setReject(null); setReason('');
      reload({ silent: true });
    } catch (err) { toast.error(errorMessage(err)); } finally { setBusyId(null); }
  };

  return (
    <>
      <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <Tabs value={status} onChange={setStatus} tabs={[{ value: 'pending', label: 'Pending' }, { value: 'approved', label: 'Approved' }, { value: 'rejected', label: 'Rejected' }, { value: '', label: 'All' }]} />
        <div className="flex flex-wrap gap-2">
          <div className="relative"><Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" /><input className="input w-52 pl-9" placeholder="Search employee" value={q} onChange={(e) => setQ(e.target.value)} /></div>
          <select className="input w-40" value={leaveType} onChange={(e) => setLeaveType(e.target.value)} aria-label="Leave type"><option value="">All types</option>{Object.entries(LEAVE_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
          <select className="input w-44" value={department} onChange={(e) => setDepartment(e.target.value)} aria-label="Department"><option value="">All departments</option>{DEPARTMENTS.map((d) => <option key={d}>{d}</option>)}</select>
        </div>
      </div>
      <Card bodyClassName="p-0">
        {error ? <ErrorState message={error} onRetry={reload} /> : loading && !data ? <PageLoader /> : data.items.length === 0 ? (
          <EmptyState icon={CalendarDays} title={status === 'pending' ? 'No pending requests 🎉' : 'No requests found'} description={status === 'pending' ? 'You’re all caught up.' : 'Try adjusting the filters.'} />
        ) : (
          <div className={`overflow-x-auto transition-opacity ${loading ? 'opacity-60' : ''}`}>
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-left text-xs font-medium uppercase tracking-wide text-slate-500">
                <tr><th className="px-5 py-3">Employee</th><th className="px-5 py-3">Type</th><th className="px-5 py-3">Dates</th><th className="px-5 py-3">Reason</th><th className="px-5 py-3">Status</th><th className="px-5 py-3 text-right">Actions</th></tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.items.map((l) => {
                  const own = l.employeeId?._id === user._id;
                  return (
                    <tr key={l._id} className="align-top hover:bg-slate-50/60">
                      <td className="px-5 py-3">
                        <div className="flex items-center gap-3"><Avatar name={l.employeeId?.name} size="sm" /><div><p className="font-medium text-slate-900">{l.employeeId?.name || 'Deleted user'}</p><p className="text-xs text-slate-500">{l.employeeId?.department}</p></div></div>
                      </td>
                      <td className="px-5 py-3 text-slate-700">{LEAVE_LABELS[l.leaveType]}</td>
                      <td className="whitespace-nowrap px-5 py-3 text-slate-600">{fmtDate(l.startDate)} – {fmtDate(l.endDate)}<p className="text-xs text-slate-400">{l.days} day{l.days > 1 ? 's' : ''}</p></td>
                      <td className="max-w-xs px-5 py-3 text-slate-600"><p className="line-clamp-2">{l.reason}</p>{l.rejectionReason && <p className="mt-1 text-xs text-red-600">Rejected: {l.rejectionReason}</p>}</td>
                      <td className="px-5 py-3"><StatusBadge status={l.status} />{l.reviewedBy && <p className="mt-1 text-[11px] text-slate-400">by {l.reviewedBy.name}</p>}</td>
                      <td className="px-5 py-3">
                        {l.status === 'pending' && (own ? <p className="text-right text-xs text-slate-400">Your own request</p> : (
                          <div className="flex justify-end gap-2">
                            <Button size="sm" variant="success" icon={Check} loading={busyId === l._id} onClick={() => review(l, 'approved')}>Approve</Button>
                            <Button size="sm" variant="secondary" icon={X} disabled={busyId === l._id} onClick={() => { setReject(l); setReason(''); }}>Reject</Button>
                          </div>
                        ))}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        {data?.pages > 1 && (
          <div className="flex items-center justify-between border-t border-slate-100 px-5 py-3 text-sm text-slate-500">
            <span>Page {data.page} of {data.pages} · {data.total} requests</span>
            <div className="flex gap-2"><Button size="sm" variant="secondary" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</Button><Button size="sm" variant="secondary" disabled={page >= data.pages} onClick={() => setPage(page + 1)}>Next</Button></div>
          </div>
        )}
      </Card>

      <Modal open={!!reject} onClose={() => setReject(null)} title="Reject leave request" size="sm"
        description={reject ? `${reject.employeeId?.name} · ${LEAVE_LABELS[reject.leaveType]} · ${fmtDate(reject.startDate)} – ${fmtDate(reject.endDate)}` : ''}
        footer={<><Button variant="secondary" onClick={() => setReject(null)}>Cancel</Button><Button variant="danger" disabled={reason.trim().length < 3} loading={busyId === reject?._id} onClick={() => review(reject, 'rejected', reason.trim())}>Reject request</Button></>}>
        <Field label="Reason for rejection" hint="The employee will see this message.">
          <Textarea value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} autoFocus placeholder="e.g. Team is at minimum staffing that week" />
        </Field>
      </Modal>
    </>
  );
}

export default function Leaves() {
  const { isHR } = useAuth();
  const [tab, setTab] = useState('requests');
  return (
    <>
      <PageHeader title="Leave Management" description={isHR ? 'Review and manage leave requests across the organization.' : 'Apply for leave, check your balance and track your requests.'}
        actions={isHR && <Tabs value={tab} onChange={setTab} tabs={[{ value: 'requests', label: 'Team requests' }, { value: 'mine', label: 'My leaves' }]} />} />
      {isHR && tab === 'requests' ? <AllRequests /> : <MyLeaves />}
    </>
  );
}
