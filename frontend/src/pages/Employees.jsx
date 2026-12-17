import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { Copy, Pencil, Search, UserCheck, UserMinus, UserPlus, Users, Trash2 } from 'lucide-react';
import { employeeApi } from '../api/services';
import { errorMessage } from '../api/client';
import { useAsync, useDebounced } from '../hooks/useAsync';
import { useAuth } from '../context/AuthContext';
import { Avatar, Card, PageHeader } from '../components/ui/Card';
import Button from '../components/ui/Button';
import Badge from '../components/ui/Badge';
import Modal, { ConfirmDialog } from '../components/ui/Modal';
import { Field, Input, Select, PasswordInput } from '../components/ui/Field';
import { EmptyState, ErrorState, PageLoader } from '../components/ui/States';
import { DEPARTMENTS, fmtDate, todayISO } from '../utils/format';

function EmployeeForm({ open, onClose, employee, onSaved }) {
  const editing = Boolean(employee);
  const blank = { name: '', email: '', department: 'Engineering', designation: '', joiningDate: todayISO(), role: 'employee', password: '' };
  const [form, setForm] = useState(blank);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [tempPassword, setTempPassword] = useState('');

  useEffect(() => {
    if (!open) return;
    setErrors({}); setTempPassword('');
    setForm(employee ? { ...blank, ...employee, joiningDate: employee.joiningDate?.slice(0, 10) || '', password: '' } : blank);
  }, [open, employee]); // eslint-disable-line react-hooks/exhaustive-deps

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const submit = async (e) => {
    e?.preventDefault();
    const errs = {};
    if (form.name.trim().length < 2) errs.name = 'Name is required';
    if (!/^\S+@\S+\.\S+$/.test(form.email)) errs.email = 'Valid email is required';
    if (!form.department) errs.department = 'Department is required';
    if (!editing && form.password && form.password.length < 8) errs.password = 'At least 8 characters';
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setSaving(true);
    const body = { name: form.name.trim(), email: form.email.trim(), department: form.department, designation: form.designation.trim(), role: form.role, ...(form.joiningDate ? { joiningDate: form.joiningDate } : {}) };
    try {
      if (editing) {
        await employeeApi.update(employee._id, body);
        toast.success('Employee updated');
        onSaved(); onClose();
      } else {
        const res = await employeeApi.create({ ...body, ...(form.password ? { password: form.password } : {}) });
        toast.success('Employee added');
        onSaved();
        if (res.temporaryPassword) setTempPassword(res.temporaryPassword); else onClose();
      }
    } catch (err) {
      setErrors({ form: errorMessage(err) });
    } finally { setSaving(false); }
  };

  if (tempPassword) {
    return (
      <Modal open={open} onClose={onClose} title="Employee added" size="sm" footer={<Button onClick={onClose}>Done</Button>}>
        <p className="text-sm text-slate-600">Share this temporary password with <strong>{form.name}</strong> securely. It won’t be shown again; they can change it in Profile Settings.</p>
        <div className="mt-3 flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-sm">
          <span className="flex-1">{tempPassword}</span>
          <button className="rounded p-1 text-slate-500 hover:bg-slate-200" onClick={() => { navigator.clipboard?.writeText(tempPassword); toast.success('Copied'); }} aria-label="Copy password"><Copy className="h-4 w-4" /></button>
        </div>
      </Modal>
    );
  }

  return (
    <Modal open={open} onClose={onClose} title={editing ? 'Edit employee' : 'Add employee'}
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button onClick={submit} loading={saving}>{editing ? 'Save changes' : 'Add employee'}</Button></>}>
      <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2" noValidate>
        {errors.form && <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 sm:col-span-2" role="alert">{errors.form}</div>}
        <Field label="Full name" error={errors.name}><Input value={form.name} onChange={set('name')} /></Field>
        <Field label="Email" error={errors.email}><Input type="email" value={form.email} onChange={set('email')} /></Field>
        <Field label="Department" error={errors.department}><Select value={form.department} onChange={set('department')}>{DEPARTMENTS.map((d) => <option key={d}>{d}</option>)}</Select></Field>
        <Field label="Designation"><Input value={form.designation} onChange={set('designation')} placeholder="e.g. Software Engineer" /></Field>
        <Field label="Joining date"><Input type="date" value={form.joiningDate} onChange={set('joiningDate')} /></Field>
        <Field label="Role"><Select value={form.role} onChange={set('role')}><option value="employee">Employee</option><option value="hr">HR Admin</option></Select></Field>
        {!editing && <Field label="Initial password (optional)" error={errors.password} hint="Leave blank to generate a temporary password" className="sm:col-span-2"><PasswordInput value={form.password} onChange={set('password')} autoComplete="new-password" /></Field>}
      </form>
    </Modal>
  );
}

export default function Employees() {
  const { user } = useAuth();
  const [q, setQ] = useState('');
  const [department, setDepartment] = useState('');
  const [status, setStatus] = useState('active');
  const [page, setPage] = useState(1);
  const dq = useDebounced(q);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [confirm, setConfirm] = useState(null); // { user, action: 'deactivate' | 'delete' }
  const [busy, setBusy] = useState(false);

  useEffect(() => setPage(1), [dq, department, status]);
  const { data, loading, error, reload } = useAsync(() => employeeApi.list({ q: dq || undefined, department: department || undefined, status, page, limit: 15 }), [dq, department, status, page]);

  const act = async () => {
    setBusy(true);
    const { user: u, action } = confirm;
    try {
      if (action === 'deactivate') await employeeApi.remove(u._id);
      else if (action === 'delete') await employeeApi.remove(u._id, true);
      else await employeeApi.update(u._id, { isActive: true });
      toast.success({ deactivate: 'Employee deactivated', delete: 'Employee deleted', activate: 'Employee reactivated' }[action]);
      reload({ silent: true });
    } catch (err) { toast.error(errorMessage(err)); } finally { setBusy(false); setConfirm(null); }
  };

  const depts = [...new Set([...DEPARTMENTS, ...(data?.departments || [])])].sort();

  return (
    <>
      <PageHeader title="Employees" description="Add, edit and manage employee records." actions={<Button icon={UserPlus} onClick={() => { setEditing(null); setFormOpen(true); }}>Add employee</Button>} />
      <div className="mb-4 flex flex-wrap gap-2">
        <div className="relative min-w-[220px] flex-1 sm:max-w-xs"><Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" /><input className="input pl-9" placeholder="Search name, email, designation" value={q} onChange={(e) => setQ(e.target.value)} /></div>
        <select className="input w-48" value={department} onChange={(e) => setDepartment(e.target.value)} aria-label="Department"><option value="">All departments</option>{depts.map((d) => <option key={d}>{d}</option>)}</select>
        <select className="input w-36" value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Status"><option value="active">Active</option><option value="inactive">Deactivated</option><option value="all">All</option></select>
      </div>
      <Card bodyClassName="p-0">
        {error ? <ErrorState message={error} onRetry={reload} /> : loading && !data ? <PageLoader /> : data.items.length === 0 ? (
          <EmptyState icon={Users} title="No employees found" description={q || department ? 'Try a different search or filter.' : 'Add your first employee to get started.'} />
        ) : (
          <div className={`overflow-x-auto transition-opacity ${loading ? 'opacity-60' : ''}`}>
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-left text-xs font-medium uppercase tracking-wide text-slate-500">
                <tr><th className="px-5 py-3">Employee</th><th className="px-5 py-3">Department</th><th className="px-5 py-3">Designation</th><th className="px-5 py-3">Joined</th><th className="px-5 py-3">Role</th><th className="px-5 py-3 text-right">Actions</th></tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.items.map((u) => (
                  <tr key={u._id} className={`hover:bg-slate-50/60 ${u.isActive ? '' : 'opacity-60'}`}>
                    <td className="px-5 py-3"><div className="flex items-center gap-3"><Avatar name={u.name} size="sm" /><div className="min-w-0"><p className="font-medium text-slate-900">{u.name}{u._id === user._id && <span className="ml-1.5 text-xs font-normal text-slate-400">(you)</span>}</p><p className="truncate text-xs text-slate-500">{u.email}</p></div></div></td>
                    <td className="px-5 py-3 text-slate-600">{u.department}</td>
                    <td className="px-5 py-3 text-slate-600">{u.designation || '—'}</td>
                    <td className="whitespace-nowrap px-5 py-3 text-slate-600">{fmtDate(u.joiningDate)}</td>
                    <td className="px-5 py-3">{u.role === 'hr' ? <Badge tone="violet">HR Admin</Badge> : <Badge>Employee</Badge>}{!u.isActive && <span className="ml-1.5"><Badge tone="red">Inactive</Badge></span>}</td>
                    <td className="px-5 py-3">
                      <div className="flex justify-end gap-1">
                        <button title="Edit" aria-label={`Edit ${u.name}`} onClick={() => { setEditing(u); setFormOpen(true); }} className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"><Pencil className="h-4 w-4" /></button>
                        {u._id !== user._id && (u.isActive
                          ? <button title="Deactivate" aria-label={`Deactivate ${u.name}`} onClick={() => setConfirm({ user: u, action: 'deactivate' })} className="rounded-md p-1.5 text-slate-400 hover:bg-amber-50 hover:text-amber-600"><UserMinus className="h-4 w-4" /></button>
                          : <button title="Reactivate" aria-label={`Reactivate ${u.name}`} onClick={() => setConfirm({ user: u, action: 'activate' })} className="rounded-md p-1.5 text-slate-400 hover:bg-emerald-50 hover:text-emerald-600"><UserCheck className="h-4 w-4" /></button>)}
                        {u._id !== user._id && <button title="Delete permanently" aria-label={`Delete ${u.name}`} onClick={() => setConfirm({ user: u, action: 'delete' })} className="rounded-md p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"><Trash2 className="h-4 w-4" /></button>}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {data && data.total > 0 && (
          <div className="flex items-center justify-between border-t border-slate-100 px-5 py-3 text-sm text-slate-500">
            <span>{data.total} employee{data.total > 1 ? 's' : ''}{data.pages > 1 ? ` · page ${data.page} of ${data.pages}` : ''}</span>
            {data.pages > 1 && <div className="flex gap-2"><Button size="sm" variant="secondary" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</Button><Button size="sm" variant="secondary" disabled={page >= data.pages} onClick={() => setPage(page + 1)}>Next</Button></div>}
          </div>
        )}
      </Card>
      <EmployeeForm open={formOpen} onClose={() => setFormOpen(false)} employee={editing} onSaved={() => reload({ silent: true })} />
      <ConfirmDialog open={!!confirm} onClose={() => setConfirm(null)} onConfirm={act} loading={busy}
        variant={confirm?.action === 'activate' ? 'primary' : 'danger'}
        title={{ deactivate: 'Deactivate employee?', delete: 'Delete employee permanently?', activate: 'Reactivate employee?' }[confirm?.action]}
        confirmLabel={{ deactivate: 'Deactivate', delete: 'Delete permanently', activate: 'Reactivate' }[confirm?.action]}
        message={{
          deactivate: `${confirm?.user.name} will no longer be able to sign in. Their records are kept and you can reactivate them later.`,
          delete: `This permanently deletes ${confirm?.user.name} along with their leave requests and chat history. This cannot be undone.`,
          activate: `${confirm?.user.name} will be able to sign in again.`,
        }[confirm?.action]} />
    </>
  );
}
