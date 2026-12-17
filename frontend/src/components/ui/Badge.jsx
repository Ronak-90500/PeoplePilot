import { CheckCircle2, Clock, XCircle } from 'lucide-react';

const TONES = {
  gray: 'bg-slate-100 text-slate-700 ring-slate-200',
  blue: 'bg-blue-50 text-blue-700 ring-blue-200',
  green: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  amber: 'bg-amber-50 text-amber-800 ring-amber-200',
  red: 'bg-red-50 text-red-700 ring-red-200',
  violet: 'bg-violet-50 text-violet-700 ring-violet-200',
};

export default function Badge({ tone = 'gray', children, icon: Icon }) {
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${TONES[tone]}`}>
      {Icon && <Icon className="h-3 w-3" />}
      {children}
    </span>
  );
}

const STATUS = {
  pending: { tone: 'amber', icon: Clock, label: 'Pending' },
  approved: { tone: 'green', icon: CheckCircle2, label: 'Approved' },
  rejected: { tone: 'red', icon: XCircle, label: 'Rejected' },
};
export const StatusBadge = ({ status }) => {
  const s = STATUS[status] || { tone: 'gray', label: status };
  return <Badge tone={s.tone} icon={s.icon}>{s.label}</Badge>;
};
