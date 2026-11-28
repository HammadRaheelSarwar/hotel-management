import { useQuery } from '@tanstack/react-query';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import {
  BedDouble,
  CalendarCheck,
  CreditCard,
  DollarSign,
  AlertTriangle,
  Sparkles,
  Users,
  Utensils,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { apiRequest } from '@/services/api';
import { formatCurrency, formatDate } from '@/lib/utils';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge, Skeleton } from '@/components/ui/badge';

interface DashboardData {
  kpis: {
    totalRooms: number;
    availableRooms: number;
    occupiedRooms: number;
    reservedRooms: number;
    maintenanceRooms: number;
    todaysCheckIns: number;
    todaysCheckOuts: number;
    totalGuests: number;
    totalReservations: number;
    todaysRevenue: number;
    monthlyRevenue: number;
    outstandingPayments: number;
    restaurantOrders: number;
    restaurantRevenue: number;
    occupancyPercentage: number;
  };
  charts: {
    revenueTrend: Array<{ date: string; collected_revenue: string; transactions: number }>;
    departmentRevenue: Array<{ department: string; revenue: string }>;
    paymentMethods: Array<{ method: string; amount: string; count: number }>;
  };
  widgets: {
    recentBookings: Array<{ id: string; reservation_number: string; guest_name: string; status: string; check_in_date: string; total_amount: string }>;
    upcomingArrivals: Array<{ id: string; reservation_number: string; guest_name: string; room_number: string | null; check_in_date: string }>;
    upcomingDepartures: Array<{ id: string; reservation_number: string; guest_name: string; room_number: string | null; balance_due: string }>;
    recentTransactions: Array<{ id: string; payment_reference: string; guest_name: string; amount: string; payment_method: string }>;
    pendingRoomService: Array<{ id: string; room_number: string; items_summary: string; status: string }>;
    pendingHousekeeping: Array<{ id: string; room_number: string; task_type: string; status: string }>;
    lowStockAlerts: Array<{ id: string; sku: string; name: string; current_stock: string; reorder_level: string; unit: string }>;
    maintenanceAlerts: Array<{ id: string; request_number: string; room_number: string | null; location: string; priority: string }>;
  };
}

const CHART_COLORS = ['#C4A16A', '#292522', '#514238', '#8D8983', '#A4824E'];

export function DashboardPage() {
  const { data, isLoading } = useQuery({
    queryKey: ['admin-dashboard'],
    queryFn: () => apiRequest<DashboardData>('/reports/dashboard'),
  });

  if (isLoading || !data) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
          {Array.from({ length: 10 }).map((_, i) => (
            <Skeleton key={i} className="h-28 w-full" />
          ))}
        </div>
        <Skeleton className="h-80 w-full" />
      </div>
    );
  }

  const k = data.kpis;
  const kpiCards = [
    { label: 'Total Rooms', value: k.totalRooms, sub: `${k.occupancyPercentage}% Occupancy`, icon: BedDouble },
    { label: 'Available Rooms', value: k.availableRooms, sub: 'Clean & Ready', icon: BedDouble },
    { label: 'Occupied Rooms', value: k.occupiedRooms, sub: `${k.reservedRooms} Reserved`, icon: Users },
    { label: 'Maintenance Hold', value: k.maintenanceRooms, sub: 'Engineering', icon: AlertTriangle },
    { label: "Today's Check-Ins", value: k.todaysCheckIns, sub: `${k.todaysCheckOuts} Check-Outs`, icon: CalendarCheck },
    { label: 'Total Guests', value: k.totalGuests, sub: `${k.totalReservations} Reservations`, icon: Users },
    { label: "Today's Revenue", value: formatCurrency(k.todaysRevenue), sub: 'Collected Today', icon: DollarSign },
    { label: 'Monthly Revenue', value: formatCurrency(k.monthlyRevenue), sub: 'Collected MTD', icon: CreditCard },
    { label: 'Outstanding Balances', value: formatCurrency(k.outstandingPayments), sub: 'Open Folios', icon: CreditCard },
    { label: 'Restaurant Sales', value: formatCurrency(k.restaurantRevenue), sub: `${k.restaurantOrders} Orders`, icon: Utensils },
  ];

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-[10px] uppercase tracking-[0.26em] text-[#C4A16A]">Executive Telemetry</p>
          <h1 className="font-serif text-4xl text-[#292522]">Hotel Operations Dashboard</h1>
        </div>
        <div className="flex gap-2">
          <Link to="/admin/front-desk" className="px-4 py-2 bg-[#292522] text-white text-[11px] uppercase tracking-[0.16em] hover:bg-[#514238]">
            Front Desk
          </Link>
          <Link to="/admin/pos" className="px-4 py-2 bg-[#C4A16A] text-white text-[11px] uppercase tracking-[0.16em] hover:bg-[#A4824E]">
            Open POS
          </Link>
        </div>
      </div>

      {/* KPI Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
        {kpiCards.map((c) => (
          <Card key={c.label} className="p-4 space-y-2">
            <div className="flex items-center justify-between text-[#8D8983]">
              <span className="text-[10px] uppercase tracking-[0.16em]">{c.label}</span>
              <c.icon className="w-4 h-4 text-[#C4A16A]" />
            </div>
            <p className="font-serif text-2xl sm:text-3xl text-[#292522]">{c.value}</p>
            <p className="text-[11px] text-[#8D8983]">{c.sub}</p>
          </Card>
        ))}
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <Card className="lg:col-span-6">
          <CardHeader><CardTitle>Collected Revenue Trend (30 Days)</CardTitle></CardHeader>
          <CardContent className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data.charts.revenueTrend.map((r) => ({ ...r, collected: Number(r.collected_revenue) }))}>
                <XAxis dataKey="date" tick={{ fontSize: 10 }} />
                <YAxis tick={{ fontSize: 10 }} />
                <Tooltip />
                <Area type="monotone" dataKey="collected" stroke="#C4A16A" fill="#C4A16A" fillOpacity={0.25} />
              </AreaChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card className="lg:col-span-3">
          <CardHeader><CardTitle>Revenue by Department</CardTitle></CardHeader>
          <CardContent className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.charts.departmentRevenue.map((d) => ({ ...d, revenue: Number(d.revenue) }))}>
                <XAxis dataKey="department" tick={{ fontSize: 10 }} />
                <YAxis tick={{ fontSize: 10 }} />
                <Tooltip />
                <Bar dataKey="revenue" fill="#292522" />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card className="lg:col-span-3">
          <CardHeader><CardTitle>Payment Methods</CardTitle></CardHeader>
          <CardContent className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={data.charts.paymentMethods.map((m) => ({ name: m.method.replace('_', ' '), value: Number(m.amount) }))}
                  dataKey="value"
                  nameKey="name"
                  outerRadius={78}
                >
                  {data.charts.paymentMethods.map((_, i) => (
                    <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>

      {/* Operational Widgets Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
        <Card>
          <CardHeader className="py-4"><CardTitle className="text-base">Upcoming Arrivals</CardTitle></CardHeader>
          <CardContent className="space-y-2.5 text-xs">
            {data.widgets.upcomingArrivals.map((a) => (
              <div key={a.id} className="flex justify-between border-b border-[#E8DFD1]/60 pb-2">
                <div>
                  <p className="font-medium">{a.guest_name}</p>
                  <p className="text-[#8D8983]">{a.reservation_number} • Rm {a.room_number || 'TBD'}</p>
                </div>
                <span className="text-[#514238]">{formatDate(a.check_in_date)}</span>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="py-4"><CardTitle className="text-base">In-House Departures</CardTitle></CardHeader>
          <CardContent className="space-y-2.5 text-xs">
            {data.widgets.upcomingDepartures.map((d) => (
              <div key={d.id} className="flex justify-between border-b border-[#E8DFD1]/60 pb-2">
                <div>
                  <p className="font-medium">{d.guest_name}</p>
                  <p className="text-[#8D8983]">Rm {d.room_number} • {d.reservation_number}</p>
                </div>
                <span className="font-semibold text-[#C4A16A]">{formatCurrency(d.balance_due)}</span>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="py-4"><CardTitle className="text-base">Housekeeping &amp; Room Service</CardTitle></CardHeader>
          <CardContent className="space-y-2.5 text-xs">
            {data.widgets.pendingHousekeeping.slice(0, 3).map((hk) => (
              <div key={hk.id} className="flex justify-between items-center border-b border-[#E8DFD1]/60 pb-2">
                <span><Sparkles className="w-3 h-3 inline mr-1 text-[#C4A16A]" /> Rm {hk.room_number} ({hk.task_type})</span>
                <Badge variant="warning">{hk.status}</Badge>
              </div>
            ))}
            {data.widgets.pendingRoomService.slice(0, 3).map((rs) => (
              <div key={rs.id} className="flex justify-between items-center border-b border-[#E8DFD1]/60 pb-2">
                <span className="truncate pr-2">Rm {rs.room_number}: {rs.items_summary}</span>
                <Badge variant="gold">{rs.status}</Badge>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="py-4"><CardTitle className="text-base">Inventory &amp; Maintenance Alerts</CardTitle></CardHeader>
          <CardContent className="space-y-2.5 text-xs">
            {data.widgets.lowStockAlerts.slice(0, 3).map((item) => (
              <div key={item.id} className="flex justify-between items-center border-b border-[#E8DFD1]/60 pb-2">
                <span className="truncate">{item.name}</span>
                <Badge variant="danger">{item.current_stock} {item.unit}</Badge>
              </div>
            ))}
            {data.widgets.maintenanceAlerts.slice(0, 3).map((m) => (
              <div key={m.id} className="flex justify-between items-center border-b border-[#E8DFD1]/60 pb-2">
                <span className="truncate">{m.location}</span>
                <Badge variant="warning">{m.priority}</Badge>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
