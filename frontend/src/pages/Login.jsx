import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { LogIn } from 'lucide-react';
import AuthShell from './AuthShell';
import Button from '../components/ui/Button';
import { Field, Input, PasswordInput } from '../components/ui/Field';
import { useAuth } from '../context/AuthContext';
import { errorMessage } from '../api/client';

const DEMO = [
  { label: 'HR Admin', email: 'hr@acme.com' },
  { label: 'Employee', email: 'employee@acme.com' },
];

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [form, setForm] = useState({ email: '', password: '' });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    if (!form.email || !form.password) return setError('Enter your email and password');
    setLoading(true);
    try {
      const user = await login(form);
      toast.success(`Welcome back, ${user.name.split(' ')[0]}!`);
      navigate(location.state?.from?.pathname || '/', { replace: true });
    } catch (err) {
      setError(errorMessage(err, 'Login failed'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell title="Sign in" subtitle="Welcome back. Sign in to your workspace." footer={<>New employee? <Link to="/signup" className="font-medium text-brand-600 hover:text-brand-700">Create an account</Link></>}>
      <form onSubmit={submit} className="space-y-4" noValidate>
        {error && <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">{error}</div>}
        <Field label="Work email"><Input type="email" autoComplete="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="you@company.com" autoFocus /></Field>
        <Field label="Password"><PasswordInput autoComplete="current-password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} placeholder="••••••••" /></Field>
        <Button type="submit" loading={loading} icon={LogIn} className="w-full" size="lg">Sign in</Button>
      </form>
      <div className="mt-6 rounded-lg border border-dashed border-slate-300 bg-white p-3">
        <p className="text-xs font-medium text-slate-500">Demo accounts (password <code className="rounded bg-slate-100 px-1">Password123</code>)</p>
        <div className="mt-2 flex gap-2">
          {DEMO.map((d) => (
            <button key={d.email} type="button" onClick={() => setForm({ email: d.email, password: 'Password123' })} className="flex-1 rounded-md border border-slate-200 px-2 py-1.5 text-xs font-medium text-slate-700 hover:border-brand-300 hover:bg-brand-50">{d.label}</button>
          ))}
        </div>
      </div>
    </AuthShell>
  );
}
