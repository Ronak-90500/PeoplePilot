import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import AuthShell from './AuthShell';
import Button from '../components/ui/Button';
import { Field, Input, Select, PasswordInput } from '../components/ui/Field';
import { useAuth } from '../context/AuthContext';
import { errorMessage } from '../api/client';
import { DEPARTMENTS } from '../utils/format';

export default function Signup() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ name: '', email: '', password: '', department: 'Engineering', designation: '' });
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(false);
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const validate = () => {
    const e = {};
    if (form.name.trim().length < 2) e.name = 'Enter your full name';
    if (!/^\S+@\S+\.\S+$/.test(form.email)) e.email = 'Enter a valid email';
    if (form.password.length < 8 || !/\d/.test(form.password) || !/[A-Za-z]/.test(form.password)) e.password = 'At least 8 characters with a letter and a number';
    setErrors(e);
    return !Object.keys(e).length;
  };

  const submit = async (e) => {
    e.preventDefault();
    if (!validate()) return;
    setLoading(true);
    try {
      await register(form);
      toast.success('Account created');
      navigate('/', { replace: true });
    } catch (err) {
      setErrors({ form: errorMessage(err, 'Sign-up failed') });
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell title="Create your account" subtitle="Employee self-service sign-up. HR admin accounts are created by your HR team." footer={<>Already have an account? <Link to="/login" className="font-medium text-brand-600 hover:text-brand-700">Sign in</Link></>}>
      <form onSubmit={submit} className="space-y-4" noValidate>
        {errors.form && <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">{errors.form}</div>}
        <Field label="Full name" error={errors.name}><Input value={form.name} onChange={set('name')} autoComplete="name" autoFocus /></Field>
        <Field label="Work email" error={errors.email}><Input type="email" value={form.email} onChange={set('email')} autoComplete="email" /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Department"><Select value={form.department} onChange={set('department')}>{DEPARTMENTS.map((d) => <option key={d}>{d}</option>)}</Select></Field>
          <Field label="Designation"><Input value={form.designation} onChange={set('designation')} placeholder="e.g. Analyst" /></Field>
        </div>
        <Field label="Password" error={errors.password} hint="At least 8 characters with a letter and a number"><PasswordInput value={form.password} onChange={set('password')} autoComplete="new-password" /></Field>
        <Button type="submit" loading={loading} className="w-full" size="lg">Create account</Button>
      </form>
    </AuthShell>
  );
}
