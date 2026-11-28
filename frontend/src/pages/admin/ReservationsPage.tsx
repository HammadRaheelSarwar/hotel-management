import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Calendar, Eye, Plus, Search } from 'lucide-react';
import { toast } from 'sonner';
import { apiRequest } from '@/services/api';
import { formatCurrency, formatDate } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input, Label } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';

interface ReservationRow {
  id: string;
  reservation_number: string;
  status: string;
  source: string;
  booking_type: string;
  check_in_date: string;
  check_out_date: string;
  nights: number;
  total_amount: string;
  paid_amount: string;
  balance_due: string;
  guest_name: string;
  guest_email: string;
  special_requests?: string | null;
  rooms: Array<{ room_number: string | null; category_name: string }>;
}

export function ReservationsPage() {
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [page, setPage] = useState(1);
  const pageSize = 15;
  const [detailRes, setDetailRes] = useState<ReservationRow | null>(null);
  const [newOpen, setNewOpen] = useState(false);

  const today = new Date().toISOString().slice(0, 10);
  const next3 = new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10);
  const [form, setForm] = useState({
    roomTypeId: '',
    checkInDate: today,
    checkOutDate: next3,
    adults: 2,
    children: 0,
    source: 'reception' as 'reception' | 'walk_in' | 'corporate' | 'group',
    fullName: '',
    email: '',
    phone: '',
    discountPercentOverride: 0,
    advancePaymentAmount: 0,
  });

  const { data: reservations = [], refetch } = useQuery({
    queryKey: ['admin-reservations', status, search],
    queryFn: () => {
      const qs = new URLSearchParams();
      if (status) qs.set('status', status);
      if (search) qs.set('search', search);
      return apiRequest<ReservationRow[]>(`/reservations?${qs.toString()}`);
    },
  });

  const { data: roomTypes = [] } = useQuery({
    queryKey: ['admin-room-types'],
    queryFn: () => apiRequest<Array<{ id: string; name: string; base_price: string }>>('/room-types'),
  });

  const { data: calendar } = useQuery({
    queryKey: ['admin-room-calendar'],
    queryFn: () =>
      apiRequest<{
        rooms: Array<{ id: string; room_number: string; category_name: string; status: string }>;
        bookings: Array<{ id: string; room_id: string; reservation_number: string; guest_name: string; check_in_date: string; check_out_date: string; status: string }>;
      }>('/rooms/calendar'),
  });

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/reservations', {
        method: 'POST',
        body: JSON.stringify({
          roomTypeId: form.roomTypeId || roomTypes[0]?.id,
          checkInDate: form.checkInDate,
          checkOutDate: form.checkOutDate,
          adults: form.adults,
          children: form.children,
          source: form.source,
          bookingType: form.source === 'corporate' ? 'corporate' : form.source === 'group' ? 'group' : 'individual',
          discountPercentOverride: form.discountPercentOverride || undefined,
          advancePaymentAmount: form.advancePaymentAmount || undefined,
          advancePaymentMethod: 'credit_card',
          guest: { fullName: form.fullName, email: form.email, phone: form.phone },
        }),
      });
      toast.success('Reservation created');
      setNewOpen(false);
      refetch();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to create booking');
    }
  };

  const updateStatus = async (id: string, nextStatus: string) => {
    try {
      await apiRequest(`/reservations/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus }),
      });
      toast.success(`Reservation marked ${nextStatus}`);
      refetch();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Update failed');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-[10px] uppercase tracking-[0.26em] text-[#C4A16A]">Bookings &amp; Availability</p>
          <h1 className="font-serif text-4xl text-[#292522]">Reservations</h1>
        </div>
        <Button onClick={() => setNewOpen(true)}>
          <Plus className="w-4 h-4" /> New Reception Booking
        </Button>
      </div>

      <Tabs defaultValue="list">
        <TabsList>
          <TabsTrigger value="list">All Reservations ({reservations.length})</TabsTrigger>
          <TabsTrigger value="calendar"><Calendar className="w-3.5 h-3.5 inline mr-1.5" /> Room Availability Calendar</TabsTrigger>
        </TabsList>

        <TabsContent value="list" className="space-y-4">
          <div className="bg-white border border-[#E8DFD1] p-4 flex flex-wrap items-center gap-3">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-4 h-4 text-[#8D8983] absolute left-3 top-3" />
              <Input value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} placeholder="Search by reservation # or guest..." className="pl-9" />
            </div>
            <select value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }} className="h-10 border border-[#E8DFD1] bg-white px-3 text-xs">
              <option value="">All Statuses</option>
              <option value="pending">Pending</option>
              <option value="confirmed">Confirmed</option>
              <option value="checked_in">Checked In</option>
              <option value="checked_out">Checked Out</option>
              <option value="cancelled">Cancelled</option>
            </select>
            <Input type="date" value={fromDate} onChange={(e) => { setFromDate(e.target.value); setPage(1); }} className="w-38 text-xs" aria-label="Check-in from" />
            <Input type="date" value={toDate} onChange={(e) => { setToDate(e.target.value); setPage(1); }} className="w-38 text-xs" aria-label="Check-in to" />
            {(fromDate || toDate || status || search) && (
              <Button size="sm" variant="ghost" onClick={() => { setSearch(''); setStatus(''); setFromDate(''); setToDate(''); setPage(1); }}>
                Reset
              </Button>
            )}
          </div>

          {(() => {
            const filteredRes = reservations.filter((r) => {
              const ci = String(r.check_in_date).slice(0, 10);
              if (fromDate && ci < fromDate) return false;
              if (toDate && ci > toDate) return false;
              return true;
            });
            const totalPages = Math.max(1, Math.ceil(filteredRes.length / pageSize));
            const safePage = Math.min(page, totalPages);
            const slice = filteredRes.slice((safePage - 1) * pageSize, safePage * pageSize);

            return (
              <div className="bg-white border border-[#E8DFD1]">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Booking #</TableHead>
                      <TableHead>Guest</TableHead>
                      <TableHead>Room</TableHead>
                      <TableHead>Dates</TableHead>
                      <TableHead>Total / Bal</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {slice.map((r) => (
                      <TableRow key={r.id}>
                        <TableCell className="font-semibold">{r.reservation_number}</TableCell>
                        <TableCell>
                          <div>{r.guest_name}</div>
                          <div className="text-[11px] text-[#8D8983]">{r.source}</div>
                        </TableCell>
                        <TableCell>{r.rooms.map((rm) => `${rm.category_name} #${rm.room_number || 'TBD'}`).join(', ')}</TableCell>
                        <TableCell className="text-xs">
                          {formatDate(r.check_in_date)} &rarr; {formatDate(r.check_out_date)}
                        </TableCell>
                        <TableCell className="text-xs">
                          <div className="font-medium">{formatCurrency(r.total_amount)}</div>
                          <div className="text-[#8D8983]">Bal: {formatCurrency(r.balance_due)}</div>
                        </TableCell>
                        <TableCell>
                          <Badge variant={r.status === 'checked_in' ? 'gold' : r.status === 'cancelled' ? 'danger' : 'default'}>
                            {r.status}
                          </Badge>
                        </TableCell>
                        <TableCell className="space-x-1.5 whitespace-nowrap">
                          <Button size="sm" variant="ghost" onClick={() => setDetailRes(r)}>
                            <Eye className="w-3.5 h-3.5" /> View
                          </Button>
                          {r.status === 'pending' && (
                            <Button size="sm" variant="outline" onClick={() => updateStatus(r.id, 'confirmed')}>Confirm</Button>
                          )}
                          {['pending', 'confirmed'].includes(r.status) && (
                            <Button size="sm" variant="destructive" onClick={() => updateStatus(r.id, 'cancelled')}>Cancel</Button>
                          )}
                        </TableCell>
                      </TableRow>
                    ))}
                    {slice.length === 0 && (
                      <TableRow><TableCell colSpan={7} className="text-center py-8 text-xs text-[#8D8983]">No matching reservations found.</TableCell></TableRow>
                    )}
                  </TableBody>
                </Table>
                <div className="flex items-center justify-between px-4 py-3 border-t border-[#E8DFD1] text-xs text-[#514238]">
                  <span>Showing {slice.length} of {filteredRes.length} reservations (Page {safePage} of {totalPages})</span>
                  <div className="flex gap-2">
                    <Button size="sm" variant="outline" disabled={safePage <= 1} onClick={() => setPage(safePage - 1)}>Previous</Button>
                    <Button size="sm" variant="outline" disabled={safePage >= totalPages} onClick={() => setPage(safePage + 1)}>Next</Button>
                  </div>
                </div>
              </div>
            );
          })()}

          <Dialog open={Boolean(detailRes)} onOpenChange={(o) => !o && setDetailRes(null)}>
            <DialogContent>
              <DialogHeader><DialogTitle>Reservation Details — {detailRes?.reservation_number}</DialogTitle></DialogHeader>
              {detailRes && (
                <div className="space-y-3 text-xs">
                  <div className="grid grid-cols-2 gap-3 bg-[#F6F2EB] p-4 border border-[#E8DFD1]">
                    <div><span className="text-[#8D8983]">Guest:</span> <strong className="block">{detailRes.guest_name}</strong></div>
                    <div><span className="text-[#8D8983]">Email:</span> <strong className="block">{detailRes.guest_email}</strong></div>
                    <div><span className="text-[#8D8983]">Check-In:</span> <strong className="block">{formatDate(detailRes.check_in_date)}</strong></div>
                    <div><span className="text-[#8D8983]">Check-Out:</span> <strong className="block">{formatDate(detailRes.check_out_date)} ({detailRes.nights} nights)</strong></div>
                    <div><span className="text-[#8D8983]">Total:</span> <strong className="block">{formatCurrency(detailRes.total_amount)}</strong></div>
                    <div><span className="text-[#8D8983]">Paid / Balance:</span> <strong className="block">{formatCurrency(detailRes.paid_amount)} / {formatCurrency(detailRes.balance_due)}</strong></div>
                    <div><span className="text-[#8D8983]">Source / Type:</span> <strong className="block">{detailRes.source} / {detailRes.booking_type}</strong></div>
                    <div><span className="text-[#8D8983]">Status:</span> <Badge variant="gold">{detailRes.status}</Badge></div>
                  </div>
                  <div>
                    <p className="font-semibold text-[#292522] mb-1">Rooms Assigned:</p>
                    <p>{detailRes.rooms.map((rm) => `${rm.category_name} (#${rm.room_number || 'Unassigned'})`).join(', ')}</p>
                  </div>
                  {detailRes.special_requests && (
                    <div><p className="font-semibold text-[#292522] mb-1">Special Requests:</p><p>{detailRes.special_requests}</p></div>
                  )}
                </div>
              )}
            </DialogContent>
          </Dialog>
        </TabsContent>

        <TabsContent value="calendar">
          <div className="bg-white border border-[#E8DFD1] p-6 space-y-4">
            <h2 className="font-serif text-2xl">Room-by-Room Active &amp; Upcoming Schedule</h2>
            <div className="space-y-2 max-h-[600px] overflow-y-auto">
              {(calendar?.rooms || []).map((rm) => {
                const roomBookings = (calendar?.bookings || []).filter((b) => b.room_id === rm.id);
                return (
                  <div key={rm.id} className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#E8DFD1] py-2.5 text-xs">
                    <div className="w-48 shrink-0">
                      <span className="font-semibold text-[#292522]">Room {rm.room_number}</span>
                      <span className="text-[#8D8983] ml-2">({rm.category_name})</span>
                    </div>
                    <div className="flex-1 flex flex-wrap gap-2">
                      {roomBookings.length === 0 ? (
                        <span className="text-emerald-700 text-[11px]">Open in next 14 days</span>
                      ) : (
                        roomBookings.map((b) => (
                          <span key={b.id} className="px-2.5 py-1 bg-[#F6F2EB] border border-[#C4A16A]/50 text-[#292522]">
                            {b.reservation_number}: {b.guest_name} ({String(b.check_in_date).slice(5, 10)} to {String(b.check_out_date).slice(5, 10)}) [{b.status}]
                          </span>
                        ))
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </TabsContent>
      </Tabs>

      <Dialog open={newOpen} onOpenChange={setNewOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Create Reception / Walk-In Booking</DialogTitle></DialogHeader>
          <form onSubmit={handleCreate} className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Category</Label>
                <select
                  value={form.roomTypeId || roomTypes[0]?.id || ''}
                  onChange={(e) => setForm({ ...form, roomTypeId: e.target.value })}
                  className="w-full h-10 border border-[#E8DFD1] bg-white px-3 text-sm mt-1"
                >
                  {roomTypes.map((rt) => (
                    <option key={rt.id} value={rt.id}>{rt.name} ({formatCurrency(rt.base_price)})</option>
                  ))}
                </select>
              </div>
              <div>
                <Label>Booking Source</Label>
                <select
                  value={form.source}
                  onChange={(e) => setForm({ ...form, source: e.target.value as typeof form.source })}
                  className="w-full h-10 border border-[#E8DFD1] bg-white px-3 text-sm mt-1"
                >
                  <option value="reception">Reception Desk</option>
                  <option value="walk_in">Walk-In</option>
                  <option value="corporate">Corporate</option>
                  <option value="group">Group</option>
                </select>
              </div>
              <div>
                <Label>Check-In</Label>
                <Input type="date" required value={form.checkInDate} onChange={(e) => setForm({ ...form, checkInDate: e.target.value })} className="mt-1" />
              </div>
              <div>
                <Label>Check-Out</Label>
                <Input type="date" required value={form.checkOutDate} onChange={(e) => setForm({ ...form, checkOutDate: e.target.value })} className="mt-1" />
              </div>
              <div>
                <Label>Guest Name</Label>
                <Input required value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} className="mt-1" />
              </div>
              <div>
                <Label>Guest Email</Label>
                <Input type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="mt-1" />
              </div>
              <div>
                <Label>Phone</Label>
                <Input required value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="mt-1" />
              </div>
              <div>
                <Label>Advance Deposit ($)</Label>
                <Input type="number" min={0} value={form.advancePaymentAmount} onChange={(e) => setForm({ ...form, advancePaymentAmount: Number(e.target.value) })} className="mt-1" />
              </div>
            </div>
            <Button type="submit" className="w-full">Confirm &amp; Lock Room</Button>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
