import React, { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Award, Bell, Briefcase, Flower2, History, Plus, Settings, Shield } from 'lucide-react';
import { toast } from 'sonner';
import { apiRequest } from '@/services/api';
import { formatCurrency, formatDate } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input, Label } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';

export function SpaAdminPage() {
  const { data: appointments = [], refetch } = useQuery({
    queryKey: ['admin-spa-appts'],
    queryFn: () =>
      apiRequest<Array<{ id: string; appointment_number: string; service_name: string; customer_name: string; appointment_date: string; start_time: string; price_snapshot: string; status: string }>>(
        '/spa/appointments'
      ),
  });
  const { data: services = [] } = useQuery({
    queryKey: ['spa-services'],
    queryFn: () => apiRequest<Array<{ id: string; name: string; category: string; duration_minutes: number; price: string }>>('/spa/services'),
  });

  const updateAppt = async (id: string, status: string) => {
    await apiRequest(`/spa/appointments/${id}`, { method: 'PATCH', body: JSON.stringify({ status }) });
    toast.success(`Appointment ${status}`);
    refetch();
  };

  return (
    <div className="space-y-6">
      <div>
        <p className="text-[10px] uppercase tracking-[0.26em] text-[#C4A16A]">Thermal Wellness</p>
        <h1 className="font-serif text-4xl text-[#292522] flex items-center gap-2"><Flower2 className="w-7 h-7 text-[#C4A16A]" /> Spa Appointments &amp; Services</h1>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        {services.map((s) => (
          <div key={s.id} className="bg-white border border-[#E8DFD1] p-4 space-y-1">
            <p className="text-[10px] uppercase tracking-wider text-[#C4A16A]">{s.category}</p>
            <p className="font-serif text-xl">{s.name}</p>
            <p className="text-xs text-[#8D8983]">{s.duration_minutes} mins • {formatCurrency(s.price)}</p>
          </div>
        ))}
      </div>
      <div className="bg-white border border-[#E8DFD1]">
        <Table>
          <TableHeader><TableRow><TableHead>Ref</TableHead><TableHead>Guest</TableHead><TableHead>Treatment</TableHead><TableHead>Date / Time</TableHead><TableHead>Fee</TableHead><TableHead>Status</TableHead></TableRow></TableHeader>
          <TableBody>
            {appointments.map((a) => (
              <TableRow key={a.id}>
                <TableCell className="font-mono text-xs">{a.appointment_number}</TableCell>
                <TableCell>{a.customer_name}</TableCell>
                <TableCell>{a.service_name}</TableCell>
                <TableCell className="text-xs">{formatDate(a.appointment_date)} at {String(a.start_time).slice(0, 5)}</TableCell>
                <TableCell>{formatCurrency(a.price_snapshot)}</TableCell>
                <TableCell>
                  <select value={a.status} onChange={(e) => updateAppt(a.id, e.target.value)} className="h-8 border border-[#E8DFD1] bg-[#F6F2EB] px-2 text-xs">
                    <option value="booked">Booked</option>
                    <option value="confirmed">Confirmed</option>
                    <option value="in_progress">In Progress</option>
                    <option value="completed">Completed</option>
                    <option value="cancelled">Cancelled</option>
                  </select>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}

export function EventsAdminPage() {
  const { data, refetch } = useQuery({
    queryKey: ['admin-events'],
    queryFn: () =>
      apiRequest<{
        halls: Array<{ id: string; name: string; capacity: number; area_sqm: number; base_rate: string }>;
        bookings: Array<{ id: string; booking_number: string; hall_name: string; organizer_name: string; event_type: string; event_date: string; guest_count: number; total_amount: string; status: string }>;
      }>('/events'),
  });
  const [newOpen, setNewOpen] = useState(false);
  const [form, setForm] = useState({ hallId: '', organizerName: '', organizerEmail: '', organizerPhone: '', eventType: 'corporate', packageName: 'Executive Summit', eventDate: new Date(Date.now() + 20 * 86400000).toISOString().slice(0, 10), startTime: '18:00', endTime: '23:00', guestCount: 100, totalAmount: 9500 });

  const addEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/events/bookings', {
        method: 'POST',
        body: JSON.stringify({ ...form, hallId: form.hallId || data?.halls[0]?.id }),
      });
      toast.success('Banquet booking confirmed');
      setNewOpen(false);
      refetch();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to book hall');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <p className="text-[10px] uppercase tracking-[0.26em] text-[#C4A16A]">Galas &amp; Conferences</p>
          <h1 className="font-serif text-4xl text-[#292522] flex items-center gap-2"><Briefcase className="w-7 h-7 text-[#C4A16A]" /> Events &amp; Banquets</h1>
        </div>
        <Button onClick={() => setNewOpen(true)}><Plus className="w-4 h-4" /> Book Event Hall</Button>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {(data?.halls || []).map((h) => (
          <div key={h.id} className="bg-white border border-[#E8DFD1] p-5 flex justify-between items-center">
            <div>
              <h2 className="font-serif text-2xl">{h.name}</h2>
              <p className="text-xs text-[#8D8983]">Capacity {h.capacity} guests • {h.area_sqm} m&sup2;</p>
            </div>
            <span className="font-serif text-xl text-[#C4A16A]">{formatCurrency(h.base_rate)}</span>
          </div>
        ))}
      </div>
      <div className="bg-white border border-[#E8DFD1]">
        <Table>
          <TableHeader><TableRow><TableHead>Ref</TableHead><TableHead>Organizer</TableHead><TableHead>Hall</TableHead><TableHead>Date</TableHead><TableHead>Guests</TableHead><TableHead>Total</TableHead><TableHead>Status</TableHead></TableRow></TableHeader>
          <TableBody>
            {(data?.bookings || []).map((b) => (
              <TableRow key={b.id}>
                <TableCell className="font-mono text-xs">{b.booking_number}</TableCell>
                <TableCell className="font-medium">{b.organizer_name} <span className="text-xs text-[#8D8983]">({b.event_type})</span></TableCell>
                <TableCell>{b.hall_name}</TableCell>
                <TableCell className="text-xs">{formatDate(b.event_date)}</TableCell>
                <TableCell>{b.guest_count}</TableCell>
                <TableCell className="font-semibold">{formatCurrency(b.total_amount)}</TableCell>
                <TableCell><Badge variant="gold">{b.status}</Badge></TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      <Dialog open={newOpen} onOpenChange={setNewOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Schedule Banquet / Corporate Event</DialogTitle></DialogHeader>
          <form onSubmit={addEvent} className="space-y-4">
            <div>
              <Label>Event Hall</Label>
              <select value={form.hallId || data?.halls[0]?.id || ''} onChange={(e) => setForm({ ...form, hallId: e.target.value })} className="w-full h-10 border border-[#E8DFD1] bg-white px-2 text-xs mt-1">
                {(data?.halls || []).map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div><Label>Organizer Name</Label><Input required value={form.organizerName} onChange={(e) => setForm({ ...form, organizerName: e.target.value })} className="mt-1" /></div>
              <div><Label>Email</Label><Input type="email" required value={form.organizerEmail} onChange={(e) => setForm({ ...form, organizerEmail: e.target.value })} className="mt-1" /></div>
              <div><Label>Phone</Label><Input required value={form.organizerPhone} onChange={(e) => setForm({ ...form, organizerPhone: e.target.value })} className="mt-1" /></div>
              <div><Label>Event Date</Label><Input type="date" required value={form.eventDate} onChange={(e) => setForm({ ...form, eventDate: e.target.value })} className="mt-1" /></div>
              <div><Label>Guest Count</Label><Input type="number" value={form.guestCount} onChange={(e) => setForm({ ...form, guestCount: Number(e.target.value) })} className="mt-1" /></div>
              <div><Label>Total Contract ($)</Label><Input type="number" value={form.totalAmount} onChange={(e) => setForm({ ...form, totalAmount: Number(e.target.value) })} className="mt-1" /></div>
            </div>
            <Button type="submit" className="w-full">Confirm Event Booking</Button>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export function ReviewsAdminPage() {
  const { data: reviews = [], refetch } = useQuery({
    queryKey: ['admin-reviews'],
    queryFn: () => apiRequest<Array<{ id: string; reviewer_name: string; rating: number; title: string; comment: string; is_published: boolean; is_featured?: boolean; staff_reply: string | null }>>('/reviews'),
  });

  const replyReview = async (id: string) => {
    const reply = window.prompt('Enter management response:');
    if (!reply) return;
    await apiRequest(`/reviews/${id}`, { method: 'PATCH', body: JSON.stringify({ staffReply: reply }) });
    toast.success('Reply published');
    refetch();
  };

  const toggleReview = async (id: string, patch: { isPublished?: boolean; isFeatured?: boolean }, msg: string) => {
    await apiRequest(`/reviews/${id}`, { method: 'PATCH', body: JSON.stringify(patch) });
    toast.success(msg);
    refetch();
  };

  return (
    <div className="space-y-6">
      <div>
        <p className="text-[10px] uppercase tracking-[0.26em] text-[#C4A16A]">Guest Reputation</p>
        <h1 className="font-serif text-4xl text-[#292522] flex items-center gap-2"><Award className="w-7 h-7 text-[#C4A16A]" /> Customer Reviews ({reviews.length})</h1>
      </div>
      <div className="space-y-4">
        {reviews.map((r) => (
          <div key={r.id} className="bg-white border border-[#E8DFD1] p-6 space-y-2">
            <div className="flex flex-wrap justify-between items-center gap-2">
              <div className="flex items-center gap-2">
                <h2 className="font-serif text-2xl">{r.title} ({r.rating}/5 ★)</h2>
                <Badge variant={r.is_published ? 'success' : 'danger'}>{r.is_published ? 'Published' : 'Hidden'}</Badge>
                {r.is_featured && <Badge variant="gold">Featured</Badge>}
              </div>
              <div className="flex flex-wrap gap-2">
                <Button size="sm" variant="outline" onClick={() => toggleReview(r.id, { isPublished: !r.is_published }, r.is_published ? 'Review hidden' : 'Review published')}>
                  {r.is_published ? 'Hide' : 'Publish'}
                </Button>
                <Button size="sm" variant="outline" onClick={() => toggleReview(r.id, { isFeatured: !r.is_featured }, r.is_featured ? 'Unfeatured' : 'Marked featured')}>
                  {r.is_featured ? 'Unfeature' : 'Feature'}
                </Button>
                <Button size="sm" variant="outline" onClick={() => replyReview(r.id)}>Reply</Button>
              </div>
            </div>
            <p className="text-xs text-[#514238]">{r.comment}</p>
            <p className="text-[11px] text-[#8D8983]">By {r.reviewer_name}</p>
            {r.staff_reply && <p className="text-xs bg-[#F6F2EB] p-3 border border-[#E8DFD1] text-[#292522]">Management Reply: {r.staff_reply}</p>}
          </div>
        ))}
      </div>
    </div>
  );
}

export function NotificationsAdminPage() {
  const { data: list = [], refetch } = useQuery({
    queryKey: ['admin-notifications'],
    queryFn: () => apiRequest<Array<{ id: string; title: string; message: string; type: string; is_read: boolean; created_at: string }>>('/notifications'),
  });

  const markAll = async () => {
    await apiRequest('/notifications/read-all', { method: 'POST' });
    toast.success('All notifications marked read');
    refetch();
  };

  const markOne = async (id: string) => {
    await apiRequest(`/notifications/${id}/read`, { method: 'PATCH' });
    refetch();
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <p className="text-[10px] uppercase tracking-[0.26em] text-[#C4A16A]">System Alerts</p>
          <h1 className="font-serif text-4xl text-[#292522] flex items-center gap-2"><Bell className="w-7 h-7 text-[#C4A16A]" /> Notification Center ({list.length})</h1>
        </div>
        <Button variant="outline" onClick={markAll}>Mark All Read</Button>
      </div>
      <div className="space-y-3">
        {list.map((n) => (
          <div key={n.id} className={`border p-4 flex justify-between items-center gap-3 ${n.is_read ? 'bg-white border-[#E8DFD1]' : 'bg-[#F6F2EB] border-[#C4A16A]'}`}>
            <div>
              <p className="font-semibold text-sm">{n.title}</p>
              <p className="text-xs text-[#514238]">{n.message}</p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <Badge variant={n.is_read ? 'default' : 'gold'}>{n.type}</Badge>
              {!n.is_read && (
                <Button size="sm" variant="outline" onClick={() => markOne(n.id)}>Mark Read</Button>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function RolesAdminPage() {
  const { data, refetch } = useQuery({
    queryKey: ['admin-roles'],
    queryFn: () =>
      apiRequest<{
        roles: Array<{ id: string; name: string; slug: string; description: string; permissions: Array<{ id: string; code: string; name: string }> }>;
        allPermissions: Array<{ id: string; code: string; module: string; name: string }>;
      }>('/roles'),
  });

  const [selectedRoleId, setSelectedRoleId] = useState('');
  const activeRole = (data?.roles || []).find((r) => r.id === selectedRoleId) || data?.roles[0];

  const togglePerm = async (permId: string) => {
    if (!activeRole) return;
    if (activeRole.slug === 'super_admin') {
      toast.error('Super Admin permissions are immutable');
      return;
    }
    const currentIds = new Set(activeRole.permissions.map((p) => p.id));
    if (currentIds.has(permId)) currentIds.delete(permId);
    else currentIds.add(permId);

    await apiRequest(`/roles/${activeRole.id}/permissions`, {
      method: 'PUT',
      body: JSON.stringify({ permissionIds: Array.from(currentIds) }),
    });
    toast.success(`Updated permissions for ${activeRole.name}`);
    refetch();
  };

  return (
    <div className="space-y-6">
      <div>
        <p className="text-[10px] uppercase tracking-[0.26em] text-[#C4A16A]">Security &amp; RBAC</p>
        <h1 className="font-serif text-4xl text-[#292522] flex items-center gap-2"><Shield className="w-7 h-7 text-[#C4A16A]" /> Roles &amp; Permissions Matrix</h1>
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-4 space-y-1.5">
          {(data?.roles || []).map((r) => (
            <button
              key={r.id}
              type="button"
              onClick={() => setSelectedRoleId(r.id)}
              className={`w-full text-left px-4 py-3 border text-xs flex justify-between items-center ${
                activeRole?.id === r.id ? 'bg-[#292522] text-white border-[#292522]' : 'bg-white text-[#292522] border-[#E8DFD1]'
              }`}
            >
              <span className="font-semibold">{r.name}</span>
              <span className="opacity-70">{r.permissions.length} perms</span>
            </button>
          ))}
        </div>
        <div className="lg:col-span-8 bg-white border border-[#E8DFD1] p-6 space-y-4">
          {activeRole && (
            <>
              <div>
                <h2 className="font-serif text-3xl">{activeRole.name}</h2>
                <p className="text-xs text-[#8D8983]">{activeRole.description}</p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {(data?.allPermissions || []).map((perm) => {
                  const checked = activeRole.permissions.some((p) => p.id === perm.id);
                  return (
                    <label key={perm.id} className="flex items-center gap-2.5 border border-[#E8DFD1] px-3 py-2 text-xs cursor-pointer hover:bg-[#F6F2EB]">
                      <input
                        type="checkbox"
                        checked={checked}
                        disabled={activeRole.slug === 'super_admin'}
                        onChange={() => togglePerm(perm.id)}
                        className="accent-[#C4A16A]"
                      />
                      <div>
                        <p className="font-medium text-[#292522]">{perm.name}</p>
                        <p className="text-[10px] font-mono text-[#8D8983]">{perm.code}</p>
                      </div>
                    </label>
                  );
                })}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

export function AuditLogsAdminPage() {
  const { data: logs = [] } = useQuery({
    queryKey: ['admin-audit-logs'],
    queryFn: () =>
      apiRequest<Array<{ id: string; actor_name: string | null; action: string; entity_type: string; entity_id: string; created_at: string }>>(
        '/audit-logs'
      ),
  });

  return (
    <div className="space-y-6">
      <div>
        <p className="text-[10px] uppercase tracking-[0.26em] text-[#C4A16A]">Security Compliance</p>
        <h1 className="font-serif text-4xl text-[#292522] flex items-center gap-2"><History className="w-7 h-7 text-[#C4A16A]" /> Audit Logs</h1>
      </div>
      <div className="bg-white border border-[#E8DFD1]">
        <Table>
          <TableHeader><TableRow><TableHead>Timestamp</TableHead><TableHead>Actor</TableHead><TableHead>Action</TableHead><TableHead>Entity</TableHead><TableHead>Entity ID</TableHead></TableRow></TableHeader>
          <TableBody>
            {logs.map((l) => (
              <TableRow key={l.id}>
                <TableCell className="text-xs">{new Date(l.created_at).toLocaleString()}</TableCell>
                <TableCell className="text-xs font-medium">{l.actor_name || 'System / Guest'}</TableCell>
                <TableCell><Badge variant="gold">{l.action}</Badge></TableCell>
                <TableCell className="text-xs">{l.entity_type}</TableCell>
                <TableCell className="font-mono text-[11px] text-[#8D8983]">{l.entity_id}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}

export function SettingsAdminPage() {
  const { data, refetch } = useQuery({
    queryKey: ['admin-settings'],
    queryFn: () =>
      apiRequest<{
        hotel: { name: string; tagline: string; email: string; phone: string; address: string };
        settings: { tax_rate: string; service_charge_rate: string; early_check_in_fee: string; late_check_out_fee: string; deposit_percentage: string; cancellation_window_hours: number };
      }>('/settings'),
  });

  const [form, setForm] = useState({
    hotelName: '',
    tagline: '',
    email: '',
    phone: '',
    address: '',
    taxRate: 12,
    serviceChargeRate: 5,
    earlyCheckInFee: 75,
    lateCheckOutFee: 95,
    depositPercentage: 25,
    cancellationWindowHours: 48,
  });

  useEffect(() => {
    if (data) {
      setForm({
        hotelName: data.hotel.name,
        tagline: data.hotel.tagline,
        email: data.hotel.email,
        phone: data.hotel.phone,
        address: data.hotel.address || '',
        taxRate: Number(data.settings.tax_rate),
        serviceChargeRate: Number(data.settings.service_charge_rate),
        earlyCheckInFee: Number(data.settings.early_check_in_fee),
        lateCheckOutFee: Number(data.settings.late_check_out_fee),
        depositPercentage: Number(data.settings.deposit_percentage),
        cancellationWindowHours: data.settings.cancellation_window_hours,
      });
    }
  }, [data]);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiRequest('/settings', { method: 'PUT', body: JSON.stringify(form) });
    toast.success('Hotel operational settings saved');
    refetch();
  };

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <p className="text-[10px] uppercase tracking-[0.26em] text-[#C4A16A]">Property Configuration</p>
        <h1 className="font-serif text-4xl text-[#292522] flex items-center gap-2"><Settings className="w-7 h-7 text-[#C4A16A]" /> Hotel Settings</h1>
      </div>
      <form onSubmit={save} className="bg-white border border-[#E8DFD1] p-7 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div><Label>Hotel Name</Label><Input value={form.hotelName} onChange={(e) => setForm({ ...form, hotelName: e.target.value })} className="mt-1" /></div>
          <div><Label>Tagline</Label><Input value={form.tagline} onChange={(e) => setForm({ ...form, tagline: e.target.value })} className="mt-1" /></div>
          <div><Label>Concierge Email</Label><Input value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="mt-1" /></div>
          <div><Label>Phone</Label><Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="mt-1" /></div>
          <div className="sm:col-span-2"><Label>Street Address</Label><Input value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} className="mt-1" /></div>
          <div><Label>Hospitality Tax (%)</Label><Input type="number" step="0.5" value={form.taxRate} onChange={(e) => setForm({ ...form, taxRate: Number(e.target.value) })} className="mt-1" /></div>
          <div><Label>Service Charge (%)</Label><Input type="number" step="0.5" value={form.serviceChargeRate} onChange={(e) => setForm({ ...form, serviceChargeRate: Number(e.target.value) })} className="mt-1" /></div>
          <div><Label>Early Check-In Fee ($)</Label><Input type="number" value={form.earlyCheckInFee} onChange={(e) => setForm({ ...form, earlyCheckInFee: Number(e.target.value) })} className="mt-1" /></div>
          <div><Label>Late Check-Out Fee ($)</Label><Input type="number" value={form.lateCheckOutFee} onChange={(e) => setForm({ ...form, lateCheckOutFee: Number(e.target.value) })} className="mt-1" /></div>
          <div><Label>Required Deposit (%)</Label><Input type="number" value={form.depositPercentage} onChange={(e) => setForm({ ...form, depositPercentage: Number(e.target.value) })} className="mt-1" /></div>
          <div><Label>Cancellation Window (Hours)</Label><Input type="number" value={form.cancellationWindowHours} onChange={(e) => setForm({ ...form, cancellationWindowHours: Number(e.target.value) })} className="mt-1" /></div>
        </div>
        <Button type="submit">Save Configuration</Button>
      </form>
    </div>
  );
}
