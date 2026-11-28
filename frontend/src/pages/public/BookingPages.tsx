import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Calendar, CheckCircle2, ShieldCheck, Users } from 'lucide-react';
import { toast } from 'sonner';
import { apiRequest } from '@/services/api';
import { useAuth } from '@/contexts/AuthContext';
import { formatCurrency, formatDate } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input, Label, Textarea } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/badge';

function offsetDate(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

interface AvailCategory {
  id: string;
  name: string;
  slug: string;
  short_description: string;
  image_url: string;
  bed_configuration: string;
  size_sqm: number;
  max_adults: number;
  max_children: number;
  available_rooms_count: number;
  effective_nightly_rate: number;
  estimated_subtotal: number;
  nights: number;
  season_name: string | null;
}

export function BookingPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { user } = useAuth();

  const [checkIn, setCheckIn] = useState(searchParams.get('checkIn') || offsetDate(1));
  const [checkOut, setCheckOut] = useState(searchParams.get('checkOut') || offsetDate(4));
  const [adults, setAdults] = useState(Number(searchParams.get('adults') || 2));
  const [children, setChildren] = useState(Number(searchParams.get('children') || 0));
  const [roomsCount, setRoomsCount] = useState(Number(searchParams.get('rooms') || 1));
  const [selectedSlug, setSelectedSlug] = useState(searchParams.get('category') || '');
  const [promoCode, setPromoCode] = useState(searchParams.get('promo') || '');

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [country, setCountry] = useState('Switzerland');
  const [specialRequests, setSpecialRequests] = useState('');
  const [payDepositNow, setPayDepositNow] = useState(true);
  const [paymentMethod, setPaymentMethod] = useState<'online_payment' | 'credit_card' | 'bank_transfer'>('online_payment');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (user) {
      setFullName((prev) => prev || user.fullName);
      setEmail((prev) => prev || user.email);
    }
  }, [user]);

  const validDates = Boolean(checkIn && checkOut && new Date(checkOut) > new Date(checkIn));

  const { data: avail, isLoading } = useQuery({
    queryKey: ['booking-availability', checkIn, checkOut, adults, children, roomsCount],
    queryFn: () =>
      apiRequest<{ nights: number; categories: AvailCategory[] }>(
        `/availability?checkIn=${checkIn}&checkOut=${checkOut}&adults=${adults}&children=${children}&rooms=${roomsCount}`
      ),
    enabled: validDates,
  });

  const categories = avail?.categories || [];
  const selectedCategory =
    categories.find((c) => c.slug === selectedSlug) || categories[0] || null;

  const estimatedTax = selectedCategory ? Math.round(selectedCategory.estimated_subtotal * 0.12 * 100) / 100 : 0;
  const estimatedTotal = selectedCategory ? selectedCategory.estimated_subtotal + estimatedTax : 0;
  const depositAmount = Math.round(estimatedTotal * 0.25 * 100) / 100;

  const handleConfirmBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCategory) {
      toast.error('Please select an available room category');
      return;
    }
    setSubmitting(true);
    try {
      const result = await apiRequest<{
        reservation: {
          id: string;
          reservation_number: string;
          check_in_date: string;
          check_out_date: string;
          nights: number;
          total_amount: string;
          paid_amount: string;
          balance_due: string;
          status: string;
        };
        roomTypeName: string;
      }>('/reservations', {
        method: 'POST',
        body: JSON.stringify({
          roomTypeId: selectedCategory.id,
          roomsCount,
          checkInDate: checkIn,
          checkOutDate: checkOut,
          adults,
          children,
          source: 'website',
          promoCode: promoCode.trim() || undefined,
          specialRequests: specialRequests || undefined,
          advancePaymentAmount: payDepositNow ? depositAmount : 0,
          advancePaymentMethod: payDepositNow ? paymentMethod : undefined,
          guest: {
            fullName,
            email,
            phone,
            country,
          },
        }),
      });

      toast.success(`Reservation ${result.reservation.reservation_number} confirmed!`);
      navigate('/booking/confirmation', { state: result });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to complete booking');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="bg-[#F6F2EB] min-h-screen pb-20">
      <section className="bg-[#292522] text-white py-14 px-6 sm:px-8 border-b border-[#C4A16A]/30">
        <div className="max-w-7xl mx-auto">
          <p className="text-[11px] uppercase tracking-[0.3em] text-[#C4A16A] mb-2">Direct Best-Rate Guarantee</p>
          <h1 className="font-serif text-4xl sm:text-5xl">Reserve Your Residence</h1>
        </div>
      </section>

      <div className="max-w-7xl mx-auto px-6 sm:px-8 pt-10 space-y-8">
        {/* Live Availability Filter Bar */}
        <div className="bg-white border border-[#E8DFD1] p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          <div>
            <Label>Check-In</Label>
            <Input type="date" value={checkIn} min={offsetDate(0)} onChange={(e) => setCheckIn(e.target.value)} className="mt-1" />
          </div>
          <div>
            <Label>Check-Out</Label>
            <Input type="date" value={checkOut} min={checkIn} onChange={(e) => setCheckOut(e.target.value)} className="mt-1" />
          </div>
          <div>
            <Label>Adults</Label>
            <Input type="number" min={1} max={10} value={adults} onChange={(e) => setAdults(Number(e.target.value))} className="mt-1" />
          </div>
          <div>
            <Label>Children</Label>
            <Input type="number" min={0} max={8} value={children} onChange={(e) => setChildren(Number(e.target.value))} className="mt-1" />
          </div>
          <div>
            <Label>Rooms Needed</Label>
            <Input type="number" min={1} max={5} value={roomsCount} onChange={(e) => setRoomsCount(Number(e.target.value))} className="mt-1" />
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          {/* Room Selection */}
          <div className="lg:col-span-7 space-y-4">
            <h2 className="font-serif text-3xl text-[#292522]">
              Available Suites ({avail?.nights || 0} Nights)
            </h2>
            {isLoading ? (
              <div className="space-y-4">
                <Skeleton className="h-44 w-full" />
                <Skeleton className="h-44 w-full" />
              </div>
            ) : categories.length === 0 ? (
              <div className="bg-white border border-[#E8DFD1] p-10 text-center space-y-2">
                <p className="font-serif text-2xl text-[#292522]">No Suites Available for Selected Parameters</p>
                <p className="text-xs text-[#8D8983]">Try adjusting your dates, guest count, or number of rooms.</p>
              </div>
            ) : (
              categories.map((cat) => {
                const isSelected = selectedCategory?.id === cat.id;
                return (
                  <div
                    key={cat.id}
                    onClick={() => setSelectedSlug(cat.slug)}
                    className={`cursor-pointer bg-white border transition-all grid grid-cols-1 sm:grid-cols-12 overflow-hidden ${
                      isSelected ? 'border-[#C4A16A] shadow-luxury ring-1 ring-[#C4A16A]' : 'border-[#E8DFD1]'
                    }`}
                  >
                    <img src={cat.image_url} alt={cat.name} className="sm:col-span-4 w-full h-44 sm:h-full object-cover" />
                    <div className="sm:col-span-8 p-5 flex flex-col justify-between space-y-3">
                      <div>
                        <div className="flex justify-between items-start gap-2">
                          <div>
                            <h3 className="font-serif text-2xl text-[#292522]">{cat.name}</h3>
                            <p className="text-[11px] text-[#8D8983]">
                              {cat.bed_configuration} • {cat.size_sqm} m&sup2; • {cat.available_rooms_count} left
                            </p>
                          </div>
                          <div className="text-right">
                            <p className="font-serif text-2xl text-[#292522]">{formatCurrency(cat.effective_nightly_rate)}</p>
                            <p className="text-[10px] uppercase tracking-wider text-[#8D8983]">per night</p>
                          </div>
                        </div>
                        <p className="text-xs text-[#514238] mt-2">{cat.short_description}</p>
                      </div>
                      <div className="flex items-center justify-between pt-2 border-t border-[#E8DFD1] text-xs">
                        <span className="text-[#514238]">
                          <Users className="w-3.5 h-3.5 inline mr-1 text-[#C4A16A]" />
                          Max {cat.max_adults} Adults, {cat.max_children} Children
                        </span>
                        <span className={`font-semibold uppercase tracking-wider text-[11px] ${isSelected ? 'text-[#C4A16A]' : 'text-[#514238]'}`}>
                          {isSelected ? 'Selected ✓' : 'Select Suite'}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Guest Details & Checkout Summary */}
          <div className="lg:col-span-5">
            <form onSubmit={handleConfirmBooking} className="bg-white border border-[#C4A16A]/50 p-7 space-y-5 sticky top-24 shadow-luxury">
              <h2 className="font-serif text-3xl text-[#292522]">Guest &amp; Stay Summary</h2>

              {selectedCategory && (
                <div className="bg-[#F6F2EB] border border-[#E8DFD1] p-4 space-y-1.5 text-xs">
                  <div className="flex justify-between font-medium text-[#292522]">
                    <span>{roomsCount}x {selectedCategory.name}</span>
                    <span>{selectedCategory.nights} Nights</span>
                  </div>
                  <div className="flex justify-between text-[#514238]">
                    <span>Accommodation Subtotal</span>
                    <span>{formatCurrency(selectedCategory.estimated_subtotal)}</span>
                  </div>
                  <div className="flex justify-between text-[#514238]">
                    <span>Hospitality Tax (12%)</span>
                    <span>{formatCurrency(estimatedTax)}</span>
                  </div>
                  <div className="flex justify-between font-semibold text-sm text-[#292522] pt-2 border-t border-[#E8DFD1]">
                    <span>Estimated Total</span>
                    <span>{formatCurrency(estimatedTotal)}</span>
                  </div>
                  {promoCode && (
                    <p className="text-[11px] text-[#C4A16A]">Promo code {promoCode.toUpperCase()} will be validated server-side.</p>
                  )}
                </div>
              )}

              <div className="space-y-3">
                <div>
                  <Label>Primary Guest Full Name</Label>
                  <Input required value={fullName} onChange={(e) => setFullName(e.target.value)} className="mt-1" />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <Label>Email</Label>
                    <Input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="mt-1" />
                  </div>
                  <div>
                    <Label>Phone</Label>
                    <Input required value={phone} onChange={(e) => setPhone(e.target.value)} className="mt-1" />
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <Label>Country</Label>
                    <Input value={country} onChange={(e) => setCountry(e.target.value)} className="mt-1" />
                  </div>
                  <div>
                    <Label>Promo Code (Optional)</Label>
                    <Input value={promoCode} onChange={(e) => setPromoCode(e.target.value)} placeholder="HORIZON20" className="mt-1" />
                  </div>
                </div>
                <div>
                  <Label>Special Requests</Label>
                  <Textarea
                    value={specialRequests}
                    onChange={(e) => setSpecialRequests(e.target.value)}
                    placeholder="Airport chauffeur, high floor, pillow preference..."
                    className="mt-1 min-h-[70px]"
                  />
                </div>
              </div>

              <div className="border-t border-[#E8DFD1] pt-4 space-y-3">
                <label className="flex items-center gap-2 text-xs text-[#292522] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={payDepositNow}
                    onChange={(e) => setPayDepositNow(e.target.checked)}
                    className="accent-[#C4A16A]"
                  />
                  <span>Pay 25% Deposit Now ({formatCurrency(depositAmount)}) to Guarantee Instant Confirmation</span>
                </label>
                {payDepositNow && (
                  <select
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value as 'online_payment' | 'credit_card' | 'bank_transfer')}
                    className="w-full h-10 border border-[#E8DFD1] bg-white px-3 text-xs"
                  >
                    <option value="online_payment">Online Card / Gateway</option>
                    <option value="credit_card">Credit Card Guarantee</option>
                    <option value="bank_transfer">Bank Wire Transfer</option>
                  </select>
                )}
              </div>

              <Button type="submit" size="lg" className="w-full" disabled={!selectedCategory || submitting}>
                <Calendar className="w-4 h-4" />
                {submitting ? 'Confirming Reservation...' : 'Confirm Reservation'}
              </Button>
              <p className="text-[11px] text-[#8D8983] flex items-center justify-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-[#C4A16A]" /> Transactional double-booking protection enabled
              </p>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}

export function BookingConfirmationPage() {
  const { state } = useLocation() as {
    state?: {
      reservation: {
        reservation_number: string;
        check_in_date: string;
        check_out_date: string;
        nights: number;
        total_amount: string;
        paid_amount: string;
        balance_due: string;
        status: string;
      };
      roomTypeName: string;
    };
  };

  if (!state?.reservation) {
    return (
      <div className="max-w-2xl mx-auto px-6 py-24 text-center space-y-4">
        <h1 className="font-serif text-4xl text-[#292522]">Reservation Lookup</h1>
        <p className="text-sm text-[#8D8983]">Sign in to your Guest Portal to inspect all upcoming and historical bookings.</p>
        <div className="flex justify-center gap-3">
          <Button asChild><Link to="/my-account">Open Guest Portal</Link></Button>
          <Button asChild variant="outline"><Link to="/booking">Make New Reservation</Link></Button>
        </div>
      </div>
    );
  }

  const r = state.reservation;
  return (
    <div className="bg-[#F6F2EB] min-h-[75vh] py-16 px-6">
      <div className="max-w-2xl mx-auto bg-white border border-[#C4A16A] p-8 sm:p-10 shadow-luxury space-y-6">
        <div className="flex items-center gap-3 text-emerald-800">
          <CheckCircle2 className="w-8 h-8 text-[#C4A16A]" />
          <div>
            <p className="text-[11px] uppercase tracking-[0.25em] text-[#C4A16A]">Reservation Received</p>
            <h1 className="font-serif text-4xl text-[#292522]">{r.reservation_number}</h1>
          </div>
        </div>

        <div className="bg-[#F6F2EB] border border-[#E8DFD1] p-5 grid grid-cols-2 gap-4 text-xs">
          <div><span className="text-[#8D8983] block">Residence</span><strong>{state.roomTypeName}</strong></div>
          <div><span className="text-[#8D8983] block">Status</span><strong className="uppercase text-[#C4A16A]">{r.status}</strong></div>
          <div><span className="text-[#8D8983] block">Check-In</span><strong>{formatDate(r.check_in_date)} (15:00)</strong></div>
          <div><span className="text-[#8D8983] block">Check-Out</span><strong>{formatDate(r.check_out_date)} (12:00)</strong></div>
          <div><span className="text-[#8D8983] block">Total Stay Tariff</span><strong>{formatCurrency(r.total_amount)}</strong></div>
          <div><span className="text-[#8D8983] block">Paid Deposit / Balance</span><strong>{formatCurrency(r.paid_amount)} / {formatCurrency(r.balance_due)}</strong></div>
        </div>

        <div className="flex flex-wrap gap-3">
          <Button asChild><Link to="/my-account">Manage in Guest Portal</Link></Button>
          <Button asChild variant="outline"><Link to="/">Return Home</Link></Button>
        </div>
      </div>
    </div>
  );
}
