import React, { useEffect, useState } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Building2,
  MessageSquareText,
  BrainCircuit,
  Settings,
  Search,
  Bell,
  Menu,
  X,
  AlertCircle,
  ChevronRight,
  History,
  LogOut,
} from 'lucide-react';
import { api } from '../api/client';
import type { Insight, SystemStatus } from '../types';

const NAV_ITEMS = [
  { to: '/overview', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/', label: 'AI Chat', icon: MessageSquareText },
  { to: '/customers', label: 'Customers', icon: Building2 },
  { to: '/memory', label: 'Memory Center', icon: BrainCircuit },
  { to: '/interactions', label: 'Conversation History', icon: History },
  { to: '/settings', label: 'Settings', icon: Settings },
];

const ROUTE_TITLES: Record<string, string> = {
  '/': 'AI Support Chat',
  '/overview': 'Dashboard',
  '/customers': 'Customers',
  '/interactions': 'Conversation History',
  '/commitments': 'Commitments',
  '/briefings': 'Meeting Briefings',
  '/insights': 'AI Insights',
  '/memory': 'Memory Center',
  '/settings': 'Settings',
};

export function Layout({ children }: { children: React.ReactNode }) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [alerts, setAlerts] = useState<Insight[]>([]);
  const [status, setStatus] = useState<SystemStatus | null>(null);
  const [user, setUser] = useState<{ name: string; email: string; role: string; avatar_initials: string }>({
    name: 'Alex Rivera',
    email: 'alex.rivera@promise-intel.io',
    role: 'VP of Strategic Accounts',
    avatar_initials: 'AR',
  });

  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    api
      .get<{ insights: Insight[] }>('/insights?severity=high')
      .then((res) => setAlerts(res.insights.slice(0, 6)))
      .catch(() => {});
    api
      .get<{ hindsight: SystemStatus['hindsight']; llm: SystemStatus['llm']; user?: typeof user }>('/settings')
      .then((res) => {
        setStatus({ hindsight: res.hindsight, llm: res.llm });
        if (res.user) setUser(res.user);
      })
      .catch(() => {});
  }, []);

  const handleGlobalSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchQuery.trim();
    if (!q) return;
    navigate(`/customers?search=${encodeURIComponent(q)}`);
  };

  const currentSectionTitle =
    location.pathname.startsWith('/customers/')
      ? 'Customer Profile'
      : ROUTE_TITLES[location.pathname] || 'PROMISE';

  return (
    <div className="min-h-screen flex bg-[#F5F7FF] text-[#17213D]">
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/25 backdrop-blur-[1px] lg:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed lg:sticky top-0 left-0 z-40 h-screen w-62 bg-[#111A3A] text-white flex flex-col transition-transform duration-200 ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        {/* Brand */}
        <div className="h-17 px-4 flex items-center justify-between border-b border-white/10 shrink-0">
          <button
            type="button"
            onClick={() => navigate('/')}
            className="flex items-center gap-2.5 overflow-hidden text-left"
          >
            <div className="w-8 h-8 rounded-xl bg-[#5D4BFF] flex items-center justify-center text-white shrink-0 shadow-sm">
              <svg width="21" height="21" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path d="M20 11.5a7.5 7.5 0 0 1-7.5 7.5H6l-3 2v-9.5A7.5 7.5 0 0 1 10.5 4h2A7.5 7.5 0 0 1 20 11.5Z" stroke="currentColor" strokeWidth="2.4" strokeLinejoin="round" />
              </svg>
            </div>
            <div className="leading-tight min-w-0">
                <div className="font-semibold text-[13px] tracking-tight text-white">SupportMind AI</div>
                <div className="text-[10px] text-slate-400 truncate">Remember. Support. Grow.</div>
              </div>
          </button>
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="lg:hidden p-1.5 rounded-md text-slate-400 hover:text-slate-700"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Navigation Groups */}
        <nav className="flex-1 px-3 py-5 overflow-y-auto">
          <div className="space-y-1">
            {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
              <NavLink
                key={to}
                to={to}
                end={to === '/'}
                onClick={() => setMobileOpen(false)}
                className={({ isActive }) =>
                  `group relative flex items-center gap-3 px-3 py-2.5 rounded-lg text-[12px] font-medium transition-all ${
                    isActive
                      ? 'bg-[#5D4BFF] text-white shadow-[0_5px_16px_rgba(74,61,232,0.28)]'
                      : 'text-slate-300 hover:text-white hover:bg-white/10'
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-white' : 'text-slate-400 group-hover:text-white'}`} />
                    <span className="truncate">{label}</span>
                  </>
                )}
              </NavLink>
            ))}
          </div>
        </nav>

        <div className="px-4 pb-4 mt-auto">
          {status && (
            <button type="button" onClick={() => navigate('/memory')} className="w-full text-left p-3 mb-3 rounded-xl bg-white/6 border border-white/10 hover:bg-white/10 transition-colors">
              <div className="flex items-center justify-between text-[10px]">
                <span className="font-medium text-slate-300">Memory status</span>
                <span className={`flex items-center gap-1 ${status.hindsight.connected ? 'text-emerald-300' : 'text-amber-300'}`}>
                  <span className={`w-1.5 h-1.5 rounded-full ${status.hindsight.connected ? 'bg-emerald-400' : 'bg-amber-400'}`} />
                  {status.hindsight.connected ? 'Connected' : 'Demo mode'}
                </span>
              </div>
            </button>
          )}
          <div className="flex items-center gap-2.5 border-t border-white/10 pt-3">
            <div className="w-8 h-8 rounded-full bg-[#5748DF] text-white font-semibold text-[10px] flex items-center justify-center shrink-0">
              {user.avatar_initials}
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-[11px] font-medium text-white truncate">{user.name}</div>
              <div className="text-[9px] text-slate-400 truncate">{user.email}</div>
            </div>
            <button type="button" onClick={() => { void api.logout().catch(() => {}).finally(() => window.location.reload()); }} className="p-1.5 rounded-md text-slate-400 hover:text-white hover:bg-white/10" aria-label="Sign out" title="Sign out">
              <LogOut className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Navigation Bar */}
        <header className="sticky top-0 z-30 h-14 bg-white/85 backdrop-blur-md border-b border-[#e7eafd] px-4 lg:px-7 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-1.5 rounded-lg text-slate-500 hover:bg-slate-100"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="hidden sm:flex items-center gap-1.5 text-xs text-slate-500">
              <span className="font-medium text-slate-400">SupportMind AI</span>
              <ChevronRight className="w-3.5 h-3.5 text-slate-300" />
              <span className="font-semibold text-slate-800">{currentSectionTitle}</span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 flex-1 justify-end max-w-xl">
            <form onSubmit={handleGlobalSearch} className="relative flex-1 max-w-xs">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search customers, issues..."
                className="w-full pl-8 pr-3 py-1.5 text-xs bg-[#F5F6FC] border border-transparent rounded-lg placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-indigo-300 focus:ring-2 focus:ring-indigo-100 transition-all"
              />
            </form>

            {/* Notifications */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setNotifOpen((o) => !o);
                  setProfileOpen(false);
                }}
                className="relative p-2 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition-colors"
                aria-label="Notifications"
              >
                <Bell className="w-4 h-4" />
                {alerts.length > 0 && (
                  <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-rose-500 ring-2 ring-white" />
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 bg-white rounded-xl border border-slate-200 shadow-xl p-3 z-50">
                  <div className="flex items-center justify-between pb-2 mb-2 border-b border-slate-100">
                    <span className="text-xs font-semibold text-slate-900">Priority Alerts</span>
                    <button
                      type="button"
                      onClick={() => {
                        setNotifOpen(false);
                        navigate('/insights');
                      }}
                      className="text-[11px] text-indigo-600 hover:text-indigo-700 font-medium"
                    >
                      View all insights
                    </button>
                  </div>
                  {alerts.length === 0 ? (
                    <p className="text-xs text-slate-500 py-4 text-center">No high-priority alerts.</p>
                  ) : (
                    <div className="space-y-1.5 max-h-64 overflow-y-auto">
                      {alerts.map((a) => (
                        <button
                          key={a.id}
                          type="button"
                          onClick={() => {
                            setNotifOpen(false);
                            if (a.customer_id) navigate(`/customers/${a.customer_id}`);
                            else navigate('/insights');
                          }}
                          className="w-full text-left p-2 rounded-lg hover:bg-slate-50 transition-colors flex items-start gap-2"
                        >
                          <AlertCircle className="w-3.5 h-3.5 text-rose-500 shrink-0 mt-0.5" />
                          <div>
                            <div className="text-xs font-medium text-slate-900">{a.title}</div>
                            <div className="text-[11px] text-slate-500 line-clamp-2">{a.description}</div>
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Profile */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setProfileOpen((o) => !o);
                  setNotifOpen(false);
                }}
                className="flex items-center gap-2 pl-1.5 pr-2 py-1 rounded-lg hover:bg-slate-100 transition-colors"
              >
                <div className="w-7 h-7 rounded-full bg-[#18234B] text-white font-semibold text-[11px] flex items-center justify-center">
                  {user.avatar_initials}
                </div>
                <div className="hidden md:block text-left leading-tight">
                  <div className="text-xs font-medium text-slate-900">{user.name}</div>
                </div>
              </button>

              {profileOpen && (
                <div className="absolute right-0 mt-2 w-56 bg-white rounded-xl border border-slate-200 shadow-xl p-2 z-50">
                  <div className="px-2.5 py-2 border-b border-slate-100">
                    <div className="text-xs font-semibold text-slate-900">{user.name}</div>
                    <div className="text-[11px] text-slate-500">{user.role}</div>
                    <div className="text-[10px] text-slate-400 truncate mt-0.5">{user.email}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setProfileOpen(false);
                      navigate('/settings');
                    }}
                    className="w-full text-left px-2.5 py-2 text-xs text-slate-700 hover:bg-slate-50 rounded-lg mt-1"
                  >
                    Workspace & API Settings
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setProfileOpen(false);
                      navigate('/memory');
                    }}
                    className="w-full text-left px-2.5 py-2 text-xs text-slate-700 hover:bg-slate-50 rounded-lg"
                  >
                    Hindsight Memory Center
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Main Viewport */}
        <main className={`flex-1 min-w-0 w-full mx-auto ${location.pathname === '/' ? 'flex flex-col max-w-none p-0 overflow-hidden' : 'max-w-340 px-4 py-6 lg:px-8 lg:py-7'}`}>
          {children}
        </main>
      </div>
    </div>
  );
}
