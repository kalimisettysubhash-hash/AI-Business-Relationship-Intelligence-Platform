import React, { useEffect, useState } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Building2,
  MessageSquareText,
  CheckSquare,
  FileText,
  Sparkles,
  BrainCircuit,
  Settings,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Bell,
  Menu,
  X,
  AlertCircle,
  ChevronRight,
} from 'lucide-react';
import { api } from '../api/client';
import type { Insight, SystemStatus } from '../types';
import { Badge } from './ui/Badge';

const NAV_GROUPS = [
  {
    label: 'Workspace',
    items: [
      { to: '/', label: 'Overview', icon: LayoutDashboard },
      { to: '/customers', label: 'Customers', icon: Building2 },
      { to: '/interactions', label: 'Interactions', icon: MessageSquareText },
      { to: '/commitments', label: 'Commitments', icon: CheckSquare },
    ],
  },
  {
    label: 'Intelligence',
    items: [
      { to: '/briefings', label: 'Meeting Briefings', icon: FileText },
      { to: '/insights', label: 'AI Insights', icon: Sparkles },
      { to: '/memory', label: 'Memory Center', icon: BrainCircuit },
    ],
  },
  {
    label: 'System',
    items: [{ to: '/settings', label: 'Settings', icon: Settings }],
  },
];

const ROUTE_TITLES: Record<string, string> = {
  '/': 'Command Center',
  '/customers': 'Customers',
  '/interactions': 'Interactions',
  '/commitments': 'Commitments',
  '/briefings': 'Meeting Briefings',
  '/insights': 'AI Insights',
  '/memory': 'Memory Center',
  '/settings': 'Settings',
};

export function Layout({ children }: { children: React.ReactNode }) {
  const [collapsed, setCollapsed] = useState(false);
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
    <div className="min-h-screen flex bg-[#F9FAFB] text-[#0B1324]">
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/25 backdrop-blur-[1px] lg:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed lg:sticky top-0 left-0 z-40 h-screen bg-white border-r border-slate-200/90 flex flex-col transition-all duration-200 ${
          collapsed ? 'w-[68px]' : 'w-60'
        } ${mobileOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}`}
      >
        {/* Brand */}
        <div className="h-14 px-3.5 flex items-center justify-between border-b border-slate-100 shrink-0">
          <button
            type="button"
            onClick={() => navigate('/')}
            className="flex items-center gap-2.5 overflow-hidden text-left"
          >
            <div className="w-8 h-8 rounded-lg bg-[#0B1324] flex items-center justify-center text-white shrink-0 shadow-xs">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path
                  d="M6 19V5h6.5a4.5 4.5 0 0 1 0 9H6"
                  stroke="currentColor"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <circle cx="17.5" cy="17.5" r="2.5" fill="#6366F1" />
              </svg>
            </div>
            {!collapsed && (
              <div className="leading-tight min-w-0">
                <div className="font-semibold text-[13px] tracking-tight text-slate-900">PROMISE</div>
                <div className="text-[10px] text-slate-500 truncate">Relationships. Remembered.</div>
              </div>
            )}
          </button>
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            className="hidden lg:flex p-1.5 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? <PanelLeftOpen className="w-3.5 h-3.5" /> : <PanelLeftClose className="w-3.5 h-3.5" />}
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
        <nav className="flex-1 px-2.5 py-3 space-y-5 overflow-y-auto">
          {NAV_GROUPS.map((group) => (
            <div key={group.label}>
              {!collapsed && (
                <div className="px-2.5 mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  {group.label}
                </div>
              )}
              <div className="space-y-0.5">
                {group.items.map(({ to, label, icon: Icon }) => (
                  <NavLink
                    key={to}
                    to={to}
                    end={to === '/'}
                    onClick={() => setMobileOpen(false)}
                    title={collapsed ? label : undefined}
                    className={({ isActive }) =>
                      `group relative flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-[13px] font-medium transition-all ${
                        isActive
                          ? 'bg-indigo-50/80 text-indigo-700'
                          : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/70'
                      }`
                    }
                  >
                    {({ isActive }) => (
                      <>
                        {isActive && (
                          <span className="absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-r-full bg-indigo-600" />
                        )}
                        <Icon
                          className={`w-4 h-4 shrink-0 ${
                            isActive ? 'text-indigo-600' : 'text-slate-400 group-hover:text-slate-600'
                          }`}
                        />
                        {!collapsed && <span className="truncate">{label}</span>}
                      </>
                    )}
                  </NavLink>
                ))}
              </div>
            </div>
          ))}
        </nav>

        {/* System Status Footer */}
        {!collapsed && status && (
          <div className="p-3 border-t border-slate-100">
            <button
              type="button"
              onClick={() => navigate('/memory')}
              className="w-full text-left p-2.5 rounded-lg bg-slate-50/90 hover:bg-slate-100/80 border border-slate-200/70 transition-colors space-y-1.5"
            >
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-medium text-slate-600">Hindsight</span>
                <Badge dot variant={status.hindsight.connected ? 'emerald' : 'amber'}>
                  {status.hindsight.connected ? status.hindsight.mode : 'Demo'}
                </Badge>
              </div>
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-medium text-slate-600">LLM Engine</span>
                <Badge dot variant={status.llm.configured ? 'indigo' : 'amber'}>
                  {status.llm.configured ? 'Groq' : 'Demo'}
                </Badge>
              </div>
            </button>
          </div>
        )}
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Navigation Bar */}
        <header className="sticky top-0 z-30 h-14 bg-white/90 backdrop-blur-md border-b border-slate-200/80 px-4 lg:px-8 flex items-center justify-between gap-4">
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
              <span className="font-medium text-slate-400">PROMISE</span>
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
                placeholder="Search accounts, contacts..."
                className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200/90 rounded-lg placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100 transition-all"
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
                <div className="w-7 h-7 rounded-full bg-indigo-600 text-white font-semibold text-[11px] flex items-center justify-center">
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
        <main className="flex-1 px-4 py-6 lg:px-8 lg:py-7 max-w-[1360px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
