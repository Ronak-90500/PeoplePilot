import { Link } from 'react-router-dom';
import { ArrowRight, Bot, CalendarPlus, CheckCircle2, Clock, FileText, XCircle } from 'lucide-react';
import { dashboardApi } from '../api/services';
import { useAsync } from '../hooks/useAsync';
import { Card, PageHeader, StatCard } from '../components/ui/Card';
import { EmptyState, ErrorState, Skeleton } from '../components/ui/States';
import { StatusBadge } from '../components/ui/Badge';
import { fmtDate, LEAVE_LABELS } from '../utils/format';
import { useAuth } from '../context/AuthContext';

const SUGGESTED = ['How many leaves can I take?', 'What is the work-from-home policy?', 'How do I apply for sick leave?'];

export default function EmployeeDashboard() {
  const { user } = useAuth();
  const { data, loading, error, reload } = useAsync(() => dashboardApi.employee(), []);
  if (error) return <ErrorState message={error} onRetry={reload} />;
  const s = data?.stats;
  const balances = data?.balances.filter((b) => ['casual', 'sick', 'earned'].includes(b.type) || b.used || b.pending);

  return (
    <>
      <PageHeader title={`Hi ${user.name.split(' ')[0]} 👋`} description={`${user.designation || 'Team member'} · ${user.department}`}
        actions={<Link to="/leaves?apply=1" className="inline-flex items-center gap-2 rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white shadow-sm hover:bg-brand-700"><CalendarPlus className="h-4 w-4" />Apply for leave</Link>} />

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {loading ? [0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-[118px]" />) : (
          <>
            <StatCard label="Pending requests" value={s.pending} icon={Clock} accent="amber" />
            <StatCard label="Approved" value={s.approved} icon={CheckCircle2} accent="green" />
            <StatCard label="Rejected" value={s.rejected} icon={XCircle} accent="red" />
            <StatCard label="Policies available" value={s.policies} icon={FileText} accent="blue" hint="Searchable by the AI assistant" />
          </>
        )}
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <Card title={`Leave balance · ${new Date().getFullYear()}`} description="Approved days used, pending days reserved" className="lg:col-span-2">
          {loading ? <Skeleton className="h-40" /> : (
            <div className="grid gap-4 sm:grid-cols-3">
              {balances.map((b) => {
                const pctUsed = Math.min(100, (b.used / b.allocated) * 100);
                const pctPending = Math.min(100 - pctUsed, (b.pending / b.allocated) * 100);
                return (
                  <div key={b.type} className="rounded-lg border border-slate-200 p-4">
                    <p className="text-sm font-medium text-slate-600">{b.label}</p>
                    <p className="mt-1 text-2xl font-semibold tabular-nums text-slate-900">{b.remaining}<span className="text-sm font-normal text-slate-500"> / {b.allocated} days left</span></p>
                    <div className="mt-3 flex h-2 gap-[2px] overflow-hidden rounded-full bg-slate-100">
                      <div className="bg-brand-600" style={{ width: `${pctUsed}%` }} />
                      <div className="bg-amber-400" style={{ width: `${pctPending}%` }} />
                    </div>
                    <p className="mt-2 text-xs text-slate-500">{b.used} used{b.pending ? ` · ${b.pending} pending` : ''}</p>
                  </div>
                );
              })}
            </div>
          )}
        </Card>

        <Card title="Ask the AI HR assistant" description="Answers come from your company’s policies">
          <div className="space-y-2">
            {SUGGESTED.map((q) => (
              <Link key={q} to={`/chat?q=${encodeURIComponent(q)}`} className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2.5 text-sm text-slate-700 hover:border-brand-300 hover:bg-brand-50">
                <span className="flex items-center gap-2"><Bot className="h-4 w-4 text-brand-600" />{q}</span><ArrowRight className="h-3.5 w-3.5 text-slate-400" />
              </Link>
            ))}
          </div>
        </Card>
      </div>

      <Card title="Recent leave requests" className="mt-6" bodyClassName="p-0" action={<Link to="/leaves" className="inline-flex items-center gap-1 text-xs font-medium text-brand-600 hover:text-brand-700">View all <ArrowRight className="h-3 w-3" /></Link>}>
        {loading ? <div className="p-5"><Skeleton className="h-24" /></div> : data.recentLeaves.length ? (
          <ul className="divide-y divide-slate-100">
            {data.recentLeaves.map((l) => (
              <li key={l._id} className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 text-sm">
                <div><p className="font-medium text-slate-900">{LEAVE_LABELS[l.leaveType]} leave · {l.days} day{l.days > 1 ? 's' : ''}</p><p className="text-xs text-slate-500">{fmtDate(l.startDate)} – {fmtDate(l.endDate)}</p></div>
                <StatusBadge status={l.status} />
              </li>
            ))}
          </ul>
        ) : <EmptyState title="No leave requests yet" description="When you apply for leave, it will show up here." />}
      </Card>
    </>
  );
}
