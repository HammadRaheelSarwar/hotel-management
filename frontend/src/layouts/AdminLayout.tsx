import React, { useState } from 'react';
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  Activity,
  Award,
  BarChart3,
  BedDouble,
  Bell,
  Briefcase,
  Building2,
  CalendarCheck,
  ChefHat,
  ClipboardList,
  Clock,
  CreditCard,
  DollarSign,
  FileSpreadsheet,
  FileText,
  Flower2,
  History,
  KeyRound,
  Layers,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  Receipt,
  Search,
  Settings,
  Shield,
  ShoppingCart,
  Sparkles,
  Store,
  Truck,
  UserCheck,
  Users,
  UtensilsCrossed,
  Wallet,
  Wrench,
  X,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { apiRequest } from '@/services/api';
import { useRealtimeSubscription } from '@/hooks/useRealtime';
import { cn } from '@/lib/utils';

interface NavGroup {
  label: string;
  items: Array<{
    label: string;
    to: string;
    icon: React.ComponentType<{ className?: string }>;
    perm?: string;
  }>;
}

const SIDEBAR_GROUPS: NavGroup[] = [
  {
    label: 'Overview',
    items: [
      { label: 'Dashboard', to: '/admin/dashboard', icon: LayoutDashboard, perm: 'dashboard:view' },
    ],
  },
  {
    label: 'Lodging & Front Office',
    items: [
      { label: 'Reservations', to: '/admin/reservations', icon: CalendarCheck, perm: 'reservations:read' },
      { label: 'Front Desk', to: '/admin/front-desk', icon: KeyRound, perm: 'front_desk:manage' },
      { label: 'Rooms', to: '/admin/rooms', icon: BedDouble, perm: 'rooms:read' },
      { label: 'Room Categories', to: '/admin/room-types', icon: Layers, perm: 'rooms:read' },
      { label: 'Guests', to: '/admin/guests', icon: Users, perm: 'guests:read' },
    ],
  },
  {
    label: 'Culinary & Dining',
    items: [
      { label: 'Restaurant', to: '/admin/restaurant', icon: Store, perm: 'restaurant:read' },
      { label: 'Food Menu', to: '/admin/menu', icon: UtensilsCrossed, perm: 'restaurant:read' },
      { label: 'POS Terminal', to: '/admin/pos', icon: ShoppingCart, perm: 'pos:operate' },
      { label: 'Kitchen Display', to: '/admin/kitchen', icon: ChefHat, perm: 'kitchen:operate' },
      { label: 'Restaurant Tables', to: '/admin/tables', icon: ClipboardList, perm: 'restaurant:read' },
      { label: 'Room Service', to: '/admin/room-service', icon: Bell, perm: 'room_service:read' },
    ],
  },
  {
    label: 'Operations & Staff',
    items: [
      { label: 'Housekeeping', to: '/admin/housekeeping', icon: Sparkles, perm: 'housekeeping:read' },
      { label: 'Maintenance', to: '/admin/maintenance', icon: Wrench, perm: 'maintenance:read' },
      { label: 'Employees', to: '/admin/employees', icon: UserCheck, perm: 'employees:read' },
      { label: 'Departments', to: '/admin/departments', icon: Building2, perm: 'employees:read' },
      { label: 'Shifts & Attendance', to: '/admin/attendance', icon: Clock, perm: 'employees:read' },
      { label: 'Payroll', to: '/admin/payroll', icon: Wallet, perm: 'payroll:manage' },
    ],
  },
  {
    label: 'Supply Chain',
    items: [
      { label: 'Inventory', to: '/admin/inventory', icon: Package, perm: 'inventory:read' },
      { label: 'Suppliers', to: '/admin/suppliers', icon: Truck, perm: 'inventory:read' },
      { label: 'Purchases', to: '/admin/purchases', icon: FileSpreadsheet, perm: 'inventory:read' },
    ],
  },
  {
    label: 'Finance & Analytics',
    items: [
      { label: 'Billing & Folios', to: '/admin/billing', icon: Receipt, perm: 'billing:read' },
      { label: 'Payments', to: '/admin/payments', icon: CreditCard, perm: 'billing:read' },
      { label: 'Expenses', to: '/admin/expenses', icon: DollarSign, perm: 'expenses:manage' },
      { label: 'Financial Reports', to: '/admin/reports?tab=financial', icon: FileText, perm: 'reports:financial' },
      { label: 'Reports & Analytics', to: '/admin/reports', icon: BarChart3, perm: 'reports:view' },
    ],
  },
  {
    label: 'Services & System',
    items: [
      { label: 'Spa & Services', to: '/admin/spa', icon: Flower2, perm: 'spa:manage' },
      { label: 'Events & Banquets', to: '/admin/events', icon: Briefcase, perm: 'events:manage' },
      { label: 'Reviews', to: '/admin/reviews', icon: Award, perm: 'reviews:manage' },
      { label: 'Notifications', to: '/admin/notifications', icon: Activity, perm: 'notifications:read' },
      { label: 'User Roles', to: '/admin/roles', icon: Shield, perm: 'roles:manage' },
      { label: 'Audit Logs', to: '/admin/audit-logs', icon: History, perm: 'audit_logs:read' },
      { label: 'Hotel Settings', to: '/admin/settings', icon: Settings, perm: 'settings:manage' },
    ],
  },
];

export function AdminLayout() {
  const { user, logout, hasPermission } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [notifOpen, setNotifOpen] = useState(false);

  useRealtimeSubscription([
    { channel: 'notifications', queryKeys: [['admin-notifications']] },
    { channel: 'reservations', queryKeys: [['admin-dashboard'], ['admin-reservations']] },
    { channel: 'rooms', queryKeys: [['admin-dashboard'], ['admin-rooms']] },
    { channel: 'kitchen_orders', queryKeys: [['admin-kitchen']] },
  ]);

  const { data: notifications = [], refetch: refetchNotifs } = useQuery({
    queryKey: ['admin-notifications'],
    queryFn: () =>
      apiRequest<Array<{ id: string; title: string; message: string; is_read: boolean; link: string | null; created_at: string }>>(
        '/notifications'
      ),
    enabled: Boolean(user),
  });

  const { data: searchResults } = useQuery({
    queryKey: ['admin-global-search', searchTerm],
    queryFn: () =>
      apiRequest<{
        reservations: Array<{ id: string; reservation_number: string; guest_name: string }>;
        guests: Array<{ id: string; full_name: string; email: string }>;
        rooms: Array<{ id: string; room_number: string; category_name: string }>;
      }>(`/search?q=${encodeURIComponent(searchTerm)}`),
    enabled: searchTerm.trim().length >= 2,
  });

  const unreadCount = notifications.filter((n) => !n.is_read).length;

  const markAllRead = async () => {
    await apiRequest('/notifications/read-all', { method: 'POST' });
    refetchNotifs();
  };

  return (
    <div className="min-h-screen flex bg-[#F6F2EB] text-[#292522]">
      {/* Mobile backdrop */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-40 bg-black/50 lg:hidden" onClick={() => setSidebarOpen(false)} />
      )}

      {/* Sidebar */}
      <aside
        className={cn(
          'fixed lg:sticky top-0 left-0 z-50 h-screen w-64 bg-[#292522] text-[#E8DFD1] flex flex-col border-r border-[#C4A16A]/25 transition-transform duration-200',
          sidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        )}
      >
        <div className="px-5 py-5 border-b border-white/10 flex items-center justify-between">
          <Link to="/" className="block">
            <span className="text-[9px] uppercase tracking-[0.32em] text-[#C4A16A] block">Hotel ERP</span>
            <span className="font-serif text-xl tracking-wider text-white">GRAND HORIZON</span>
          </Link>
          <button type="button" className="lg:hidden text-white" onClick={() => setSidebarOpen(false)}>
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
          {SIDEBAR_GROUPS.map((grp) => {
            const visibleItems = grp.items.filter((it) => !it.perm || hasPermission(it.perm));
            if (visibleItems.length === 0) return null;
            return (
              <div key={grp.label}>
                <p className="px-3 mb-1.5 text-[9px] font-semibold uppercase tracking-[0.22em] text-[#8D8983]">
                  {grp.label}
                </p>
                <div className="space-y-0.5">
                  {visibleItems.map((it) => {
                    const currentFull = `${location.pathname}${location.search}`;
                    const active = it.to.includes('?') ? currentFull === it.to : location.pathname === it.to;
                    return (
                      <Link
                        key={it.to + it.label}
                        to={it.to}
                        onClick={() => setSidebarOpen(false)}
                        className={cn(
                          'flex items-center gap-3 px-3 py-2 text-xs transition-colors border-l-2',
                          active
                            ? 'bg-[#514238]/60 text-white border-[#C4A16A] font-medium'
                            : 'text-[#E8DFD1]/75 border-transparent hover:bg-white/5 hover:text-white'
                        )}
                      >
                        <it.icon className={cn('w-4 h-4 shrink-0', active ? 'text-[#C4A16A]' : 'text-[#8D8983]')} />
                        <span className="truncate">{it.label}</span>
                      </Link>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </nav>

        <div className="p-4 border-t border-white/10 text-xs">
          <Link
            to="/"
            className="block text-center py-2 border border-[#C4A16A]/40 text-[#C4A16A] text-[10px] uppercase tracking-[0.18em] hover:bg-[#C4A16A] hover:text-white transition-colors"
          >
            Public Website &rarr;
          </Link>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Topbar */}
        <header className="sticky top-0 z-30 h-16 bg-white border-b border-[#E8DFD1] px-4 sm:px-6 flex items-center justify-between gap-4 no-print">
          <div className="flex items-center gap-3 flex-1 max-w-md">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 border border-[#E8DFD1] text-[#292522]"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-[#8D8983] absolute left-3 top-2.5" />
              <input
                type="search"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Global search: reservation, guest, room..."
                className="w-full h-9 pl-9 pr-3 bg-[#F6F2EB] border border-[#E8DFD1] text-xs focus:border-[#C4A16A] focus:outline-none"
              />
              {searchTerm.trim().length >= 2 && searchResults && (
                <div className="absolute top-10 left-0 right-0 bg-white border border-[#C4A16A]/40 shadow-luxury z-50 p-3 space-y-2 text-xs max-h-80 overflow-y-auto">
                  {searchResults.reservations.map((r) => (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => {
                        setSearchTerm('');
                        navigate('/admin/reservations');
                      }}
                      className="block w-full text-left px-2 py-1.5 hover:bg-[#F6F2EB]"
                    >
                      <span className="font-semibold text-[#292522]">{r.reservation_number}</span> — {r.guest_name}
                    </button>
                  ))}
                  {searchResults.rooms.map((rm) => (
                    <button
                      key={rm.id}
                      type="button"
                      onClick={() => {
                        setSearchTerm('');
                        navigate('/admin/rooms');
                      }}
                      className="block w-full text-left px-2 py-1.5 hover:bg-[#F6F2EB]"
                    >
                      Room <span className="font-semibold">{rm.room_number}</span> ({rm.category_name})
                    </button>
                  ))}
                  {searchResults.guests.map((g) => (
                    <button
                      key={g.id}
                      type="button"
                      onClick={() => {
                        setSearchTerm('');
                        navigate('/admin/guests');
                      }}
                      className="block w-full text-left px-2 py-1.5 hover:bg-[#F6F2EB]"
                    >
                      Guest: <span className="font-semibold">{g.full_name}</span> ({g.email})
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center gap-4">
            <div className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen((v) => !v)}
                className="relative p-2 border border-[#E8DFD1] hover:border-[#C4A16A] transition-colors"
                aria-label="Notifications"
              >
                <Bell className="w-4 h-4 text-[#514238]" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1.5 -right-1.5 bg-[#C4A16A] text-white text-[9px] font-bold px-1.5 py-0.5 rounded-full">
                    {unreadCount}
                  </span>
                )}
              </button>
              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 bg-white border border-[#E8DFD1] shadow-luxury z-50 p-4 space-y-3">
                  <div className="flex items-center justify-between border-b border-[#E8DFD1] pb-2">
                    <span className="text-[11px] font-semibold uppercase tracking-[0.16em]">Alerts</span>
                    <button type="button" onClick={markAllRead} className="text-[10px] text-[#C4A16A] hover:underline">
                      Mark all read
                    </button>
                  </div>
                  <div className="space-y-2 max-h-72 overflow-y-auto">
                    {notifications.slice(0, 6).map((n) => (
                      <Link
                        key={n.id}
                        to={n.link || '/admin/notifications'}
                        onClick={() => setNotifOpen(false)}
                        className={cn(
                          'block p-2.5 border text-xs',
                          n.is_read ? 'border-[#E8DFD1] bg-white' : 'border-[#C4A16A]/50 bg-[#F6F2EB]'
                        )}
                      >
                        <p className="font-semibold text-[#292522]">{n.title}</p>
                        <p className="text-[#8D8983] text-[11px] mt-0.5">{n.message}</p>
                      </Link>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="hidden sm:block text-right">
              <p className="text-xs font-semibold text-[#292522]">{user?.fullName}</p>
              <p className="text-[10px] uppercase tracking-wider text-[#C4A16A]">
                {user?.roles.join(', ').replace(/_/g, ' ')}
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                logout();
                navigate('/login');
              }}
              className="p-2 border border-[#E8DFD1] text-[#514238] hover:text-rose-700 hover:border-rose-300"
              title="Logout"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1600px] w-full mx-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
