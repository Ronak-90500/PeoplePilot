import { Link } from 'react-router-dom';
import { Activity, ArrowRight, CheckCircle2, Clock, FileText, Users, XCircle } from 'lucide-react';
import { dashboardApi } from '../api/services';
import { useAsync } from '../hooks/useAsync';
import { Avatar, Card, PageHeader, StatCard } from '../components/ui/Card';
import { ChartFrame, DataTable, HBarChart, LegendItem, StackedBarChart } from '../components/ui/Charts';
import { EmptyState, ErrorState, Skeleton } from '../components/ui/States';
import Badge from '../components/ui/Badge';
import { fmtDate, LEAVE_LABELS, timeAgo } from '../utils/format';
import { useAuth } from '../context/AuthContext';

const STATUS_SERIES = [
  { key: 'approved', label: 'Approved', color: 'var(--color-status-good)' },
  { key: 'pending', label: 'Pending', color: 'var(--color-status-warning)' },
  { key: 'rejected', label: 'Rejected', color: 'var(--color-status-critical)' },
];

const ACTIVITY_ICON = { 'leave.approved': [CheckCircle2, 'text-emerald-600 bg-emerald-50'], 'leave.rejected': [XCircle, 'text-red-600 bg-red-50'], 'leave.created': [Clock, 'text-amber-600 bg-amber-50'], 'policy.uploaded': [FileText, 'text-blue-600 bg-blue-50'] };

export default function HRDashboard() {
  const { user } = useAuth();
  const { data, loading, error, reload } = useAsync(() => dashboardApi.hr(), []);

  if (error) return <ErrorState message={error} onRetry={reload} />;
  const s = data?.stats;

  return (
    <>
      <PageHeader title={`Good ${new Date().getHours() < 12 ? 'morning' : new Date().getHours() < 18 ? 'afternoon' : 'evening'}, ${user.name.split(' ')[0]}`} description="Here’s what’s happening across your organization today." />
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {loading ? [0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-[118px]" />) : (
          <>
            <StatCard label="Total employees" value={s.totalEmployees} icon={Users} accent="brand" hint={s.inactiveEmployees ? `${s.inactiveEmployees} deactivated` : 'All active'} />
            <StatCard label="Pending requests" value={s.pending} icon={Clock} accent="amber" hint="Awaiting your review" />
            <StatCard label="Approved leaves" value={s.approved} icon={CheckCircle2} accent="green" hint="All time" />
            <StatCard label="Rejected leaves" value={s.rejected} icon={XCircle} accent="red" hint="All time" />
          </>
        )}
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-5">
        <div className="lg:col-span-3">
          {loading ? <Skeleton className="h-[290px]" /> : (
            <ChartFrame title="Leave requests by month" description="Requests submitted in the last 6 months, by current status"
              legend={STATUS_SERIES.map((x) => <LegendItem key={x.key} color={x.color} label={x.label} />)}
              table={<DataTable columns={[{ key: 'label', label: 'Month' }, ...STATUS_SERIES]} rows={data.monthly} />}>
              <StackedBarChart data={data.monthly} series={STATUS_SERIES} height={200} />
            </ChartFrame>
          )}
        </div>
        <div className="lg:col-span-2">
          {loading ? <Skeleton className="h-[290px]" /> : (
            <ChartFrame title="Employees by department" description="Active employees"
              table={<DataTable columns={[{ key: 'label', label: 'Department' }, { key: 'value', label: 'Employees' }]} rows={data.departments.map((d) => ({ label: d.name, value: d.count }))} />}>
              {data.departments.length ? <HBarChart data={data.departments.map((d) => ({ label: d.name, value: d.count }))} /> : <EmptyState title="No employees yet" />}
            </ChartFrame>
          )}
        </div>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <Card title="Leave types" description="Requests and days, all time">
          {loading ? <Skeleton className="h-40" /> : data.leaveTypes.length ? (
            <ul className="divide-y divide-slate-100">
              {data.leaveTypes.map((t) => (
                <li key={t.type} className="flex items-center justify-between py-2.5 text-sm">
                  <span className="text-slate-700">{LEAVE_LABELS[t.type]}</span>
                  <span className="tabular-nums text-slate-500"><span className="font-medium text-slate-900">{t.count}</span> requests · {t.days} days</span>
                </li>
              ))}
            </ul>
          ) : <EmptyState title="No leave requests yet" />}
        </Card>

        <Card title="Recent activity" bodyClassName="p-0" action={<Activity className="h-4 w-4 text-slate-400" />}>
          {loading ? <div className="p-5"><Skeleton className="h-40" /></div> : data.activities.length ? (
            <ul className="divide-y divide-slate-100">
              {data.activities.slice(0, 6).map((a) => {
                const [Icon, cls] = ACTIVITY_ICON[a.type] || [Activity, 'text-slate-500 bg-slate-100'];
                return (
                  <li key={a._id} className="flex gap-3 px-5 py-3">
                    <span className={`mt-0.5 h-fit rounded-md p-1.5 ${cls}`}><Icon className="h-3.5 w-3.5" /></span>
                    <div className="min-w-0"><p className="text-sm text-slate-700">{a.message}</p><p className="text-xs text-slate-400">{timeAgo(a.createdAt)}</p></div>
                  </li>
                );
              })}
            </ul>
          ) : <EmptyState title="No activity yet" />}
        </Card>

        <Card title="Recently added employees" bodyClassName="p-0" action={<Link to="/employees" className="inline-flex items-center gap-1 text-xs font-medium text-brand-600 hover:text-brand-700">View all <ArrowRight className="h-3 w-3" /></Link>}>
          {loading ? <div className="p-5"><Skeleton className="h-40" /></div> : (
            <ul className="divide-y divide-slate-100">
              {data.recentEmployees.map((u) => (
                <li key={u._id} className="flex items-center gap-3 px-5 py-3">
                  <Avatar name={u.name} size="sm" />
                  <div className="min-w-0 flex-1"><p className="truncate text-sm font-medium text-slate-900">{u.name}</p><p className="truncate text-xs text-slate-500">{u.designation || '—'} · {u.department}</p></div>
                  {u.role === 'hr' ? <Badge tone="violet">HR</Badge> : <span className="text-xs text-slate-400">{fmtDate(u.joiningDate)}</span>}
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  );
}
