import { useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Bot, CalendarDays, FileText, LayoutDashboard, LogOut, Menu, Settings, Users, X } from 'lucide-react';
import Brand from '../Brand';
import { useAuth } from '../../context/AuthContext';
import { Avatar } from '../ui/Card';

const NAV = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/chat', label: 'AI HR Assistant', icon: Bot },
  { to: '/leaves', label: 'Leave Management', icon: CalendarDays },
  { to: '/policies', label: 'Company Policies', icon: FileText },
  { to: '/employees', label: 'Employees', icon: Users, hrOnly: true },
  { to: '/profile', label: 'Profile Settings', icon: Settings },
];

function Sidebar({ onNavigate }) {
  const { user, isHR, logout } = useAuth();
  const navigate = useNavigate();
  return (
    <div className="flex h-full flex-col bg-slate-900 text-slate-300">
      <div className="px-5 py-5">
        <Brand tone="dark" tagline={isHR ? 'HR Admin workspace' : 'Employee workspace'} />
      </div>
      <nav className="flex-1 space-y-0.5 px-3 py-2">
        <p className="px-3 pb-2 pt-1 text-[11px] font-semibold uppercase tracking-wider text-slate-500">Menu</p>
        {NAV.filter((n) => !n.hrOnly || isHR).map(({ to, label, icon: Icon, end }) => (
          <NavLink key={to} to={to} end={end} onClick={onNavigate}
            className={({ isActive }) => `flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${isActive ? 'bg-white/10 text-white' : 'hover:bg-white/5 hover:text-white'}`}>
            <Icon className="h-[18px] w-[18px]" />{label}
          </NavLink>
        ))}
      </nav>
      <div className="border-t border-white/10 p-3">
        <div className="flex items-center gap-3 rounded-lg px-2 py-2">
          <Avatar name={user?.name} size="sm" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium text-white">{user?.name}</p>
            <p className="truncate text-xs text-slate-400">{user?.email}</p>
          </div>
          <button onClick={() => { logout(); navigate('/login'); }} className="rounded-md p-1.5 text-slate-400 hover:bg-white/10 hover:text-white" title="Sign out" aria-label="Sign out"><LogOut className="h-4 w-4" /></button>
        </div>
      </div>
    </div>
  );
}

export default function AppLayout() {
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();
  const isChat = pathname.startsWith('/chat');
  return (
    <div className="min-h-screen">
      <aside className="fixed inset-y-0 left-0 hidden w-64 lg:block"><Sidebar /></aside>
      {open && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-slate-900/50" onClick={() => setOpen(false)} />
          <aside className="relative h-full w-64"><Sidebar onNavigate={() => setOpen(false)} /></aside>
          <button className="absolute left-[17rem] top-4 rounded-md bg-white/10 p-1.5 text-white" onClick={() => setOpen(false)} aria-label="Close menu"><X className="h-5 w-5" /></button>
        </div>
      )}
      <div className="lg:pl-64">
        <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-slate-200 bg-white/80 px-4 backdrop-blur lg:hidden">
          <button onClick={() => setOpen(true)} className="rounded-md p-1.5 text-slate-600 hover:bg-slate-100" aria-label="Open menu"><Menu className="h-5 w-5" /></button>
          <Brand size="sm" />
        </header>
        <main className={isChat ? '' : 'mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8 lg:py-8'}><Outlet /></main>
      </div>
    </div>
  );
}
