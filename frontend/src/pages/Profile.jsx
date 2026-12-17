import { useState } from 'react';
import toast from 'react-hot-toast';
import { KeyRound, Save } from 'lucide-react';
import { authApi } from '../api/services';
import { errorMessage } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { Avatar, Card, PageHeader } from '../components/ui/Card';
import Button from '../components/ui/Button';
import Badge from '../components/ui/Badge';
import { Field, Input, PasswordInput } from '../components/ui/Field';
import { fmtDate } from '../utils/format';

export default function Profile() {
  const { user, setUser } = useAuth();
  const [name, setName] = useState(user.name);
  const [saving, setSaving] = useState(false);
  const [pw, setPw] = useState({ currentPassword: '', newPassword: '', confirm: '' });
  const [pwErr, setPwErr] = useState('');
  const [pwSaving, setPwSaving] = useState(false);

  const saveProfile = async (e) => {
    e.preventDefault();
    if (name.trim().length < 2) return toast.error('Name must be at least 2 characters');
    setSaving(true);
    try {
      const res = await authApi.updateMe({ name: name.trim() });
      setUser(res.user);
      toast.success('Profile updated');
    } catch (err) { toast.error(errorMessage(err)); } finally { setSaving(false); }
  };

  const changePw = async (e) => {
    e.preventDefault();
    setPwErr('');
    if (pw.newPassword.length < 8 || !/\d/.test(pw.newPassword) || !/[A-Za-z]/.test(pw.newPassword)) return setPwErr('New password needs at least 8 characters, including a letter and a number');
    if (pw.newPassword !== pw.confirm) return setPwErr('Passwords do not match');
    setPwSaving(true);
    try {
      await authApi.changePassword({ currentPassword: pw.currentPassword, newPassword: pw.newPassword });
      setPw({ currentPassword: '', newPassword: '', confirm: '' });
      toast.success('Password changed');
    } catch (err) { setPwErr(errorMessage(err)); } finally { setPwSaving(false); }
  };

  return (
    <>
      <PageHeader title="Profile Settings" description="Manage your personal details and password." />
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-1">
          <div className="flex flex-col items-center text-center">
            <Avatar name={user.name} size="lg" />
            <h2 className="mt-3 font-semibold text-slate-900">{user.name}</h2>
            <p className="text-sm text-slate-500">{user.email}</p>
            <div className="mt-2">{user.role === 'hr' ? <Badge tone="violet">HR Admin</Badge> : <Badge>Employee</Badge>}</div>
          </div>
          <dl className="mt-6 divide-y divide-slate-100 text-sm">
            {[['Department', user.department], ['Designation', user.designation || '—'], ['Joined', fmtDate(user.joiningDate)]].map(([k, v]) => (
              <div key={k} className="flex justify-between py-2.5"><dt className="text-slate-500">{k}</dt><dd className="font-medium text-slate-900">{v}</dd></div>
            ))}
          </dl>
          <p className="mt-4 text-xs text-slate-400">Department, designation and role are managed by HR.</p>
        </Card>
        <div className="space-y-6 lg:col-span-2">
          <Card title="Personal information">
            <form onSubmit={saveProfile} className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Full name"><Input value={name} onChange={(e) => setName(e.target.value)} maxLength={100} /></Field>
                <Field label="Email" hint="Contact HR to change your email"><Input value={user.email} disabled /></Field>
              </div>
              <div className="flex justify-end"><Button type="submit" icon={Save} loading={saving} disabled={name.trim() === user.name}>Save changes</Button></div>
            </form>
          </Card>
          <Card title="Change password">
            <form onSubmit={changePw} className="space-y-4">
              {pwErr && <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">{pwErr}</div>}
              <Field label="Current password"><PasswordInput autoComplete="current-password" value={pw.currentPassword} onChange={(e) => setPw({ ...pw, currentPassword: e.target.value })} /></Field>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="New password"><PasswordInput autoComplete="new-password" value={pw.newPassword} onChange={(e) => setPw({ ...pw, newPassword: e.target.value })} /></Field>
                <Field label="Confirm new password"><PasswordInput autoComplete="new-password" value={pw.confirm} onChange={(e) => setPw({ ...pw, confirm: e.target.value })} /></Field>
              </div>
              <div className="flex justify-end"><Button type="submit" icon={KeyRound} loading={pwSaving} disabled={!pw.currentPassword || !pw.newPassword}>Update password</Button></div>
            </form>
          </Card>
        </div>
      </div>
    </>
  );
}
