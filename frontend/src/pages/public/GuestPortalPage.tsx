import React, { useState } from 'react';
import { Link, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Bell, Calendar, CreditCard, Download, LogOut, Star, User, Utensils } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/contexts/AuthContext';
import { apiRequest, downloadFile } from '@/services/api';
import { formatCurrency, formatDate } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input, Label, Textarea } from '@/components/ui/input';

interface GuestReservation {
  id: string;
  reservation_number: string;
  status: string;
  check_in_date: string;
  check_out_date: string;
  nights: number;
  total_amount: string;
  paid_amount: string;
  balance_due: string;
  special_requests: string | null;
  rooms: Array<{ room_number: string | null; category_name: string }>;
}

interface GuestInvoice {
  id: string;
  invoice_number: string;
  issue_date: string;
  total_amount: string;
  paid_amount: string;
  balance_due: string;
  status: string;
  reservation_number: string | null;
}

interface GuestPayment {
  id: string;
  payment_reference: string;
  amount: string;
  payment_method: string;
  status: string;
  paid_at: string;
  reservation_number: string | null;
}

export function GuestPortalPage() {
  const { user, logout, refreshUser } = useAuth();
  const { pathname } = useLocation();
  const navigate = useNavigate();

  const { data: bookings = [], refetch: refetchBookings } = useQuery({
    queryKey: ['guest-bookings'],
    queryFn: () => apiRequest<GuestReservation[]>('/reservations'),
    enabled: Boolean(user),
  });

  const { data: invoices = [] } = useQuery({
    queryKey: ['guest-invoices'],
    queryFn: () => apiRequest<GuestInvoice[]>('/invoices'),
    enabled: Boolean(user),
  });

  const { data: payments = [] } = useQuery({
    queryKey: ['guest-payments'],
    queryFn: () => apiRequest<GuestPayment[]>('/payments'),
    enabled: Boolean(user),
  });

  const { data: roomServiceList = [], refetch: refetchRs } = useQuery({
    queryKey: ['guest-room-service'],
    queryFn: () => apiRequest<Array<{ id: string; category: string; items_summary: string; status: string; charge_amount: string; requested_at: string; room_number: string }>>('/room-service'),
    enabled: Boolean(user),
  });

  // Room service state
  const [rsCat, setRsCat] = useState<'food_beverage' | 'towels_toiletries' | 'cleaning' | 'laundry' | 'concierge'>('towels_toiletries');
  const [rsSummary, setRsSummary] = useState('');
  const [rsLoading, setRsLoading] = useState(false);

  // Profile & Review state
  const [profileName, setProfileName] = useState(user?.fullName || '');
  const [profilePhone, setProfilePhone] = useState(String(user?.profile?.phone || ''));
  const [profileAddress, setProfileAddress] = useState(String(user?.profile?.address || ''));
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewTitle, setReviewTitle] = useState('');
  const [reviewComment, setReviewComment] = useState('');

  if (!user) {
    return (
      <div className="max-w-xl mx-auto py-24 px-6 text-center space-y-4">
        <h1 className="font-serif text-4xl">Guest Portal Sign-In Required</h1>
        <Button asChild><Link to="/login">Sign In to Continue</Link></Button>
      </div>
    );
  }

  const activeBookings = bookings.filter((b) => ['pending', 'confirmed', 'checked_in'].includes(b.status));
  const pastBookings = bookings.filter((b) => ['checked_out', 'cancelled', 'no_show'].includes(b.status));

  const cancelBooking = async (id: string) => {
    try {
      await apiRequest(`/reservations/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: 'cancelled', cancellationReason: 'Guest online cancellation' }),
      });
      toast.success('Reservation cancelled');
      refetchBookings();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to cancel reservation');
    }
  };

  const modifyRequests = async (id: string) => {
    const note = window.prompt('Update your special requests for Concierge:');
    if (note === null) return;
    try {
      await apiRequest(`/reservations/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ specialRequests: note }),
      });
      toast.success('Preferences saved');
      refetchBookings();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Update failed');
    }
  };

  const submitRoomService = async (e: React.FormEvent) => {
    e.preventDefault();
    setRsLoading(true);
    try {
      await apiRequest('/room-service', {
        method: 'POST',
        body: JSON.stringify({
          category: rsCat === 'concierge' ? 'other' : rsCat,
          itemsSummary: rsSummary,
          priority: 'normal',
        }),
      });
      toast.success('Room service request dispatched to our butler team.');
      setRsSummary('');
      refetchRs();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to submit room service (active checked-in stay required)');
    } finally {
      setRsLoading(false);
    }
  };

  const saveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/auth/profile', {
        method: 'PUT',
        body: JSON.stringify({ fullName: profileName, phone: profilePhone, address: profileAddress }),
      });
      await refreshUser();
      toast.success('Guest profile updated.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Update failed');
    }
  };

  const submitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/reviews', {
        method: 'POST',
        body: JSON.stringify({ rating: reviewRating, title: reviewTitle, comment: reviewComment }),
      });
      toast.success('Thank you for sharing your review of Grand Horizon.');
      setReviewTitle('');
      setReviewComment('');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to post review');
    }
  };

  const navItems = [
    { label: 'Overview', to: '/my-account', icon: Calendar },
    { label: 'My Bookings', to: '/my-account/bookings', icon: Calendar },
    { label: 'Payments & Invoices', to: '/my-account/payments', icon: CreditCard },
    { label: 'Room Service', to: '/my-account/room-service', icon: Utensils },
    { label: 'Profile & Reviews', to: '/my-account/profile', icon: User },
  ];

  return (
    <div className="bg-[#F6F2EB] min-h-screen pb-20">
      <div className="bg-[#292522] text-white py-10 px-6 sm:px-8 border-b border-[#C4A16A]/30">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="text-[11px] uppercase tracking-[0.28em] text-[#C4A16A]">Private Resident Portal</p>
            <h1 className="font-serif text-4xl">Welcome, {user.fullName}</h1>
          </div>
          <Button
            variant="outlineLight"
            size="sm"
            onClick={() => {
              logout();
              navigate('/');
            }}
          >
            <LogOut className="w-3.5 h-3.5" /> Sign Out
          </Button>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-6 sm:px-8 pt-8 grid grid-cols-1 lg:grid-cols-12 gap-8">
        <aside className="lg:col-span-3 space-y-1.5">
          {navItems.map((n) => {
            const active = pathname === n.to;
            return (
              <Link
                key={n.to}
                to={n.to}
                className={`flex items-center gap-3 px-4 py-3 text-xs uppercase tracking-[0.14em] border transition-colors ${
                  active ? 'bg-[#292522] text-white border-[#292522]' : 'bg-white text-[#514238] border-[#E8DFD1] hover:border-[#C4A16A]'
                }`}
              >
                <n.icon className="w-4 h-4 text-[#C4A16A]" /> {n.label}
              </Link>
            );
          })}
          <Link
            to="/restaurant"
            className="flex items-center gap-3 px-4 py-3 text-xs uppercase tracking-[0.14em] bg-white text-[#514238] border border-[#E8DFD1] hover:border-[#C4A16A]"
          >
            <Bell className="w-4 h-4 text-[#C4A16A]" /> Reserve Dining Table
          </Link>
        </aside>

        <div className="lg:col-span-9">
          <Routes>
            <Route
              index
              element={
                <div className="space-y-6">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div className="bg-white border border-[#E8DFD1] p-6">
                      <p className="text-[10px] uppercase tracking-[0.2em] text-[#8D8983]">Upcoming Stays</p>
                      <p className="font-serif text-4xl text-[#292522] mt-1">{activeBookings.length}</p>
                    </div>
                    <div className="bg-white border border-[#E8DFD1] p-6">
                      <p className="text-[10px] uppercase tracking-[0.2em] text-[#8D8983]">Past Residences</p>
                      <p className="font-serif text-4xl text-[#292522] mt-1">{pastBookings.length}</p>
                    </div>
                    <div className="bg-white border border-[#E8DFD1] p-6">
                      <p className="text-[10px] uppercase tracking-[0.2em] text-[#8D8983]">Total Settled</p>
                      <p className="font-serif text-4xl text-[#292522] mt-1">
                        {formatCurrency(payments.reduce((s, p) => s + Number(p.amount), 0))}
                      </p>
                    </div>
                  </div>
                  <div className="bg-white border border-[#E8DFD1] p-6 space-y-4">
                    <div className="flex justify-between items-center">
                      <h2 className="font-serif text-2xl">Recent &amp; Active Reservations</h2>
                      <Button asChild size="sm"><Link to="/booking">New Booking</Link></Button>
                    </div>
                    {bookings.slice(0, 4).map((b) => (
                      <div key={b.id} className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#E8DFD1] pb-3 text-xs">
                        <div>
                          <p className="font-semibold text-[#292522]">{b.reservation_number} — {b.rooms[0]?.category_name}</p>
                          <p className="text-[#8D8983]">{formatDate(b.check_in_date)} &rarr; {formatDate(b.check_out_date)} ({b.nights} nights)</p>
                        </div>
                        <div className="flex items-center gap-3">
                          <Badge variant={b.status === 'checked_in' ? 'gold' : b.status === 'cancelled' ? 'danger' : 'default'}>
                            {b.status}
                          </Badge>
                          <span className="font-medium">{formatCurrency(b.total_amount)}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              }
            />

            <Route
              path="bookings"
              element={
                <div className="space-y-6">
                  <div className="flex justify-between items-center">
                    <h2 className="font-serif text-3xl text-[#292522]">Upcoming &amp; Past Reservations</h2>
                    <Button asChild size="sm"><Link to="/booking">Book Another Stay</Link></Button>
                  </div>
                  {bookings.map((b) => {
                    const inv = invoices.find((i) => i.reservation_number === b.reservation_number);
                    return (
                      <div key={b.id} className="bg-white border border-[#E8DFD1] p-6 space-y-4">
                        <div className="flex flex-wrap items-start justify-between gap-4">
                          <div>
                            <div className="flex items-center gap-3">
                              <h3 className="font-serif text-2xl text-[#292522]">{b.reservation_number}</h3>
                              <Badge variant={b.status === 'checked_in' ? 'gold' : b.status === 'cancelled' ? 'danger' : 'default'}>
                                {b.status}
                              </Badge>
                            </div>
                            <p className="text-xs text-[#514238] mt-1">
                              {b.rooms.map((r) => `${r.category_name}${r.room_number ? ` (#${r.room_number})` : ''}`).join(', ')}
                            </p>
                            <p className="text-xs text-[#8D8983]">
                              {formatDate(b.check_in_date)} to {formatDate(b.check_out_date)} ({b.nights} nights)
                            </p>
                          </div>
                          <div className="text-right text-xs">
                            <p className="font-serif text-2xl text-[#292522]">{formatCurrency(b.total_amount)}</p>
                            <p className="text-[#8D8983]">Paid: {formatCurrency(b.paid_amount)} • Balance: {formatCurrency(b.balance_due)}</p>
                          </div>
                        </div>
                        {b.special_requests && (
                          <p className="text-xs bg-[#F6F2EB] px-3 py-2 border border-[#E8DFD1] text-[#514238]">
                            Requests: {b.special_requests}
                          </p>
                        )}
                        <div className="flex flex-wrap gap-2 pt-2 border-t border-[#E8DFD1]">
                          {['pending', 'confirmed'].includes(b.status) && (
                            <>
                              <Button size="sm" variant="outline" onClick={() => modifyRequests(b.id)}>Modify Requests</Button>
                              <Button size="sm" variant="destructive" onClick={() => cancelBooking(b.id)}>Cancel Booking</Button>
                            </>
                          )}
                          {inv && (
                            <Button
                              size="sm"
                              variant="dark"
                              onClick={() => downloadFile(`/invoices/${inv.id}/pdf`, `${inv.invoice_number}.pdf`)}
                            >
                              <Download className="w-3.5 h-3.5" /> Download PDF Invoice
                            </Button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              }
            />

            <Route
              path="payments"
              element={
                <div className="space-y-6">
                  <h2 className="font-serif text-3xl text-[#292522]">Invoices &amp; Payments</h2>
                  <div className="bg-white border border-[#E8DFD1] p-6 space-y-4">
                    <h3 className="font-serif text-xl">Invoices</h3>
                    {invoices.length === 0 ? (
                      <p className="text-xs text-[#8D8983]">No invoices issued yet.</p>
                    ) : (
                      invoices.map((inv) => (
                        <div key={inv.id} className="flex items-center justify-between border-b border-[#E8DFD1] pb-3 text-xs">
                          <div>
                            <p className="font-semibold">{inv.invoice_number}</p>
                            <p className="text-[#8D8983]">Issued {formatDate(inv.issue_date)} • {inv.reservation_number}</p>
                          </div>
                          <div className="flex items-center gap-4">
                            <span>{formatCurrency(inv.total_amount)}</span>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => downloadFile(`/invoices/${inv.id}/pdf`, `${inv.invoice_number}.pdf`)}
                            >
                              <Download className="w-3.5 h-3.5" /> PDF
                            </Button>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                  <div className="bg-white border border-[#E8DFD1] p-6 space-y-3">
                    <h3 className="font-serif text-xl">Payment History</h3>
                    {payments.map((p) => (
                      <div key={p.id} className="flex justify-between text-xs border-b border-[#E8DFD1]/60 pb-2">
                        <span>{p.payment_reference} ({p.payment_method.replace('_', ' ')})</span>
                        <span className="font-semibold">{formatCurrency(p.amount)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              }
            />

            <Route
              path="room-service"
              element={
                <div className="space-y-6">
                  <h2 className="font-serif text-3xl text-[#292522]">In-Suite Room Service &amp; Butler Requests</h2>
                  <form onSubmit={submitRoomService} className="bg-white border border-[#E8DFD1] p-6 space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <Label>Request Category</Label>
                        <select
                          value={rsCat}
                          onChange={(e) => setRsCat(e.target.value as typeof rsCat)}
                          className="w-full h-10 border border-[#E8DFD1] bg-white px-3 text-sm mt-1"
                        >
                          <option value="towels_toiletries">Towels &amp; Toiletries</option>
                          <option value="food_beverage">Food &amp; Beverages</option>
                          <option value="cleaning">Housekeeping / Turndown</option>
                          <option value="laundry">Valet Laundry</option>
                          <option value="concierge">Concierge / Other</option>
                        </select>
                      </div>
                    </div>
                    <div>
                      <Label>Request Details</Label>
                      <Textarea
                        required
                        value={rsSummary}
                        onChange={(e) => setRsSummary(e.target.value)}
                        placeholder="Describe your request (e.g. Two espresso shots, extra feather pillows, suit pressing)..."
                        className="mt-1"
                      />
                    </div>
                    <Button type="submit" disabled={rsLoading}>
                      {rsLoading ? 'Dispatching...' : 'Send Room Service Request'}
                    </Button>
                  </form>

                  <div className="bg-white border border-[#E8DFD1] p-6 space-y-3">
                    <h3 className="font-serif text-xl">Your Requests</h3>
                    {roomServiceList.length === 0 ? (
                      <p className="text-xs text-[#8D8983]">No active room service requests.</p>
                    ) : (
                      roomServiceList.map((r) => (
                        <div key={r.id} className="flex justify-between items-center border-b border-[#E8DFD1] pb-2.5 text-xs">
                          <div>
                            <p className="font-medium">Room {r.room_number} — {r.items_summary}</p>
                            <p className="text-[#8D8983]">{r.category.replace('_', ' ')} • {formatDate(r.requested_at)}</p>
                          </div>
                          <Badge variant="gold">{r.status}</Badge>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              }
            />

            <Route
              path="profile"
              element={
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <form onSubmit={saveProfile} className="bg-white border border-[#E8DFD1] p-6 space-y-4">
                    <h2 className="font-serif text-2xl">Personal Information</h2>
                    <div>
                      <Label>Full Name</Label>
                      <Input value={profileName} onChange={(e) => setProfileName(e.target.value)} className="mt-1" />
                    </div>
                    <div>
                      <Label>Phone</Label>
                      <Input value={profilePhone} onChange={(e) => setProfilePhone(e.target.value)} className="mt-1" />
                    </div>
                    <div>
                      <Label>Address</Label>
                      <Input value={profileAddress} onChange={(e) => setProfileAddress(e.target.value)} className="mt-1" />
                    </div>
                    <Button type="submit">Save Profile</Button>
                  </form>

                  <form onSubmit={submitReview} className="bg-white border border-[#E8DFD1] p-6 space-y-4">
                    <h2 className="font-serif text-2xl flex items-center gap-2">
                      <Star className="w-5 h-5 text-[#C4A16A]" /> Submit Stay Review
                    </h2>
                    <div>
                      <Label>Rating</Label>
                      <select
                        value={reviewRating}
                        onChange={(e) => setReviewRating(Number(e.target.value))}
                        className="w-full h-10 border border-[#E8DFD1] bg-white px-3 text-sm mt-1"
                      >
                        {[5, 4, 3, 2, 1].map((n) => (
                          <option key={n} value={n}>{n} Stars</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <Label>Review Headline</Label>
                      <Input required value={reviewTitle} onChange={(e) => setReviewTitle(e.target.value)} className="mt-1" />
                    </div>
                    <div>
                      <Label>Your Reflection</Label>
                      <Textarea required value={reviewComment} onChange={(e) => setReviewComment(e.target.value)} className="mt-1" />
                    </div>
                    <Button type="submit" variant="dark">Publish Review</Button>
                  </form>
                </div>
              }
            />
          </Routes>
        </div>
      </div>
    </div>
  );
}
