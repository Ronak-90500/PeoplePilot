import { Bot, CalendarCheck, FileSearch } from 'lucide-react';
import Brand from '../components/Brand';

export default function AuthShell({ title, subtitle, children, footer }) {
  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <div className="relative hidden overflow-hidden bg-slate-900 p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <div className="absolute -right-24 -top-24 h-96 w-96 rounded-full bg-brand-600/30 blur-3xl" />
        <div className="absolute -bottom-32 -left-16 h-96 w-96 rounded-full bg-violet-600/20 blur-3xl" />
        <Brand tone="dark" size="lg" tagline="Your AI co-pilot for people operations" className="relative" />
        <div className="relative max-w-md">
          <h2 className="text-3xl font-semibold leading-tight">HR answers in seconds, not email threads.</h2>
          <p className="mt-3 text-slate-300">Employees get instant, policy-grounded answers and self-service leave. HR gets their time back.</p>
          <ul className="mt-8 space-y-4 text-sm text-slate-200">
            {[[Bot, 'AI assistant grounded in your own policy documents'], [CalendarCheck, 'Leave requests, approvals and balances in one place'], [FileSearch, 'Upload a PDF and it becomes searchable knowledge']].map(([Icon, t]) => (
              <li key={t} className="flex items-center gap-3"><span className="rounded-lg bg-white/10 p-2"><Icon className="h-4 w-4" /></span>{t}</li>
            ))}
          </ul>
        </div>
        <p className="relative text-xs text-slate-500">© {new Date().getFullYear()} PeoplePilot</p>
      </div>
      <div className="flex items-center justify-center px-4 py-12 sm:px-8">
        <div className="w-full max-w-sm">
          <Brand className="mb-8 lg:hidden" />
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">{title}</h1>
          <p className="mt-1 text-sm text-slate-500">{subtitle}</p>
          <div className="mt-8">{children}</div>
          {footer && <p className="mt-6 text-center text-sm text-slate-500">{footer}</p>}
        </div>
      </div>
    </div>
  );
}
