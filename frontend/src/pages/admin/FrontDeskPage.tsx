import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Download, KeyRound, LogOut, Search } from 'lucide-react';
import { toast } from 'sonner';
import { apiRequest, downloadFile } from '@/services/api';
import { formatCurrency, formatDate } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input, Label } from '@/components/ui/input';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';

interface FrontDeskBooking {
  id: string;
  reservation_number: string;
  status: string;
  check_in_date: string;
  check_out_date: string;
  total_amount: string;
  paid_amount: string;
  balance_due: string;
  guest_name: string;
  guest_email: string;
  rooms: Array<{ room_id: string | null; room_number: string | null; category_name: string }>;
}

export function FrontDeskPage() {
  const [search, setSearch] = useState('');
  const [checkInTarget, setCheckInTarget] = useState<FrontDeskBooking | null>(null);
  const [checkOutTarget, setCheckOutTarget] = useState<FrontDeskBooking | null>(null);

  const [idType, setIdType] = useState('passport');
  const [idNumber, setIdNumber] = useState('');
  const [earlyCheckIn, setEarlyCheckIn] = useState(false);
  const [depositCollected, setDepositCollected] = useState(0);
  const [signature, setSignature] = useState('');

  const [lateCheckOut, setLateCheckOut] = useState(false);
  const [discountAmount, setDiscountAmount] = useState(0);
  const [settlementAmount, setSettlementAmount] = useState(0);
  const [paymentMethod, setPaymentMethod] = useState<'credit_card' | 'cash' | 'debit_card' | 'bank_transfer'>('credit_card');
  const [lastInvoice, setLastInvoice] = useState<{ invoiceId: string; invoiceNumber: string } | null>(null);

  const { data: bookings = [], refetch } = useQuery({
    queryKey: ['front-desk-bookings', search],
    queryFn: () => apiRequest<FrontDeskBooking[]>(`/reservations${search ? `?search=${encodeURIComponent(search)}` : ''}`),
  });

  const arrivals = bookings.filter((b) => ['confirmed', 'pending'].includes(b.status));
  const inHouse = bookings.filter((b) => b.status === 'checked_in');

  const submitCheckIn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!checkInTarget) return;
    try {
      await apiRequest('/check-in', {
        method: 'POST',
        body: JSON.stringify({
          reservationId: checkInTarget.id,
          idTypeVerified: idType,
          idNumber,
          earlyCheckIn,
          depositCollected,
          signatureDataUrl: signature || checkInTarget.guest_name,
        }),
      });
      toast.success(`Checked in ${checkInTarget.guest_name}`);
      setCheckInTarget(null);
      setIdNumber('');
      refetch();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Check-in failed');
    }
  };

  const submitCheckOut = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!checkOutTarget) return;
    try {
      const res = await apiRequest<{ invoiceId: string; invoiceNumber: string }>('/check-out', {
        method: 'POST',
        body: JSON.stringify({
          reservationId: checkOutTarget.id,
          lateCheckOut,
          discountAmount,
          paymentAmount: settlementAmount,
          paymentMethod,
        }),
      });
      toast.success(`Checked out & generated invoice ${res.invoiceNumber}. Housekeeping turnover task created.`);
      setLastInvoice(res);
      setCheckOutTarget(null);
      refetch();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Check-out failed');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-[10px] uppercase tracking-[0.26em] text-[#C4A16A]">Reception Operations</p>
          <h1 className="font-serif text-4xl text-[#292522]">Front Desk Check-In &amp; Check-Out</h1>
        </div>
        {lastInvoice && (
          <Button
            variant="dark"
            onClick={() => downloadFile(`/invoices/${lastInvoice.invoiceId}/pdf`, `${lastInvoice.invoiceNumber}.pdf`)}
          >
            <Download className="w-4 h-4" /> Download {lastInvoice.invoiceNumber}.pdf
          </Button>
        )}
      </div>

      <div className="bg-white border border-[#E8DFD1] p-4 relative max-w-md">
        <Search className="w-4 h-4 text-[#8D8983] absolute left-7 top-7" />
        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search guest name or reservation #..."
          className="pl-9"
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Arrivals Queue */}
        <div className="bg-white border border-[#E8DFD1] p-6 space-y-4">
          <h2 className="font-serif text-2xl flex items-center gap-2 text-[#292522]">
            <KeyRound className="w-5 h-5 text-[#C4A16A]" /> Pending &amp; Confirmed Arrivals ({arrivals.length})
          </h2>
          <div className="space-y-3 max-h-[540px] overflow-y-auto pr-1">
            {arrivals.slice(0, 30).map((b) => (
              <div key={b.id} className="border border-[#E8DFD1] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="text-xs space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-sm text-[#292522]">{b.guest_name}</span>
                    <Badge variant="gold">{b.reservation_number}</Badge>
                  </div>
                  <p className="text-[#514238]">
                    {b.rooms.map((r) => `${r.category_name} #${r.room_number || 'Unassigned'}`).join(', ')}
                  </p>
                  <p className="text-[#8D8983]">
                    {formatDate(b.check_in_date)} &rarr; {formatDate(b.check_out_date)} • Bal: {formatCurrency(b.balance_due)}
                  </p>
                </div>
                <Button
                  size="sm"
                  onClick={() => {
                    setCheckInTarget(b);
                    setDepositCollected(0);
                    setEarlyCheckIn(false);
                  }}
                >
                  Check In
                </Button>
              </div>
            ))}
          </div>
        </div>

        {/* In-House Guests / Departures */}
        <div className="bg-white border border-[#E8DFD1] p-6 space-y-4">
          <h2 className="font-serif text-2xl flex items-center gap-2 text-[#292522]">
            <LogOut className="w-5 h-5 text-[#C4A16A]" /> In-House Residents ({inHouse.length})
          </h2>
          <div className="space-y-3 max-h-[540px] overflow-y-auto pr-1">
            {inHouse.map((b) => (
              <div key={b.id} className="border border-[#E8DFD1] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="text-xs space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-sm text-[#292522]">{b.guest_name}</span>
                    <Badge variant="dark">Room {b.rooms[0]?.room_number || 'TBD'}</Badge>
                  </div>
                  <p className="text-[#514238]">{b.reservation_number} • {b.rooms[0]?.category_name}</p>
                  <p className="text-[#8D8983]">
                    Departs {formatDate(b.check_out_date)} • Folio Balance: <strong className="text-[#292522]">{formatCurrency(b.balance_due)}</strong>
                  </p>
                </div>
                <Button
                  size="sm"
                  variant="dark"
                  onClick={() => {
                    setCheckOutTarget(b);
                    setSettlementAmount(Number(b.balance_due));
                    setLateCheckOut(false);
                    setDiscountAmount(0);
                  }}
                >
                  Check Out
                </Button>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Check-In Modal */}
      <Dialog open={Boolean(checkInTarget)} onOpenChange={(o) => !o && setCheckInTarget(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Guest Check-In &amp; Registration Card</DialogTitle></DialogHeader>
          {checkInTarget && (
            <form onSubmit={submitCheckIn} className="space-y-4">
              <div className="bg-white border border-[#E8DFD1] p-3 text-xs">
                <strong>{checkInTarget.guest_name}</strong> ({checkInTarget.reservation_number}) — Room {checkInTarget.rooms[0]?.room_number || 'Auto'}
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label>ID Document Type</Label>
                  <select value={idType} onChange={(e) => setIdType(e.target.value)} className="w-full h-10 border border-[#E8DFD1] bg-white px-3 text-sm mt-1">
                    <option value="passport">Passport</option>
                    <option value="national_id">National ID</option>
                    <option value="drivers_license">Driver&apos;s License</option>
                  </select>
                </div>
                <div>
                  <Label>ID / Passport Number</Label>
                  <Input required value={idNumber} onChange={(e) => setIdNumber(e.target.value)} className="mt-1" placeholder="Encrypted at rest" />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label>Deposit Collected ($)</Label>
                  <Input type="number" min={0} value={depositCollected} onChange={(e) => setDepositCollected(Number(e.target.value))} className="mt-1" />
                </div>
                <div>
                  <Label>Guest Signature (Full Name)</Label>
                  <Input value={signature} onChange={(e) => setSignature(e.target.value)} placeholder={checkInTarget.guest_name} className="mt-1" />
                </div>
              </div>
              <label className="flex items-center gap-2 text-xs cursor-pointer">
                <input type="checkbox" checked={earlyCheckIn} onChange={(e) => setEarlyCheckIn(e.target.checked)} className="accent-[#C4A16A]" />
                <span>Apply Early Check-In Authorization Fee (+$75.00)</span>
              </label>
              <Button type="submit" className="w-full">Complete Check-In &amp; Issue Key</Button>
            </form>
          )}
        </DialogContent>
      </Dialog>

      {/* Check-Out Modal */}
      <Dialog open={Boolean(checkOutTarget)} onOpenChange={(o) => !o && setCheckOutTarget(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Guest Folio Settlement &amp; Check-Out</DialogTitle></DialogHeader>
          {checkOutTarget && (
            <form onSubmit={submitCheckOut} className="space-y-4">
              <div className="bg-white border border-[#E8DFD1] p-4 text-xs space-y-1">
                <p><strong>{checkOutTarget.guest_name}</strong> — Room {checkOutTarget.rooms[0]?.room_number}</p>
                <p>Current Outstanding Balance: <strong>{formatCurrency(checkOutTarget.balance_due)}</strong></p>
              </div>
              <label className="flex items-center gap-2 text-xs cursor-pointer">
                <input type="checkbox" checked={lateCheckOut} onChange={(e) => setLateCheckOut(e.target.checked)} className="accent-[#C4A16A]" />
                <span>Apply Late Check-Out Fee (+$95.00)</span>
              </label>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <Label>Discount ($)</Label>
                  <Input type="number" min={0} value={discountAmount} onChange={(e) => setDiscountAmount(Number(e.target.value))} className="mt-1" />
                </div>
                <div>
                  <Label>Payment ($)</Label>
                  <Input type="number" min={0} step="0.01" value={settlementAmount} onChange={(e) => setSettlementAmount(Number(e.target.value))} className="mt-1" />
                </div>
                <div>
                  <Label>Method</Label>
                  <select value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value as typeof paymentMethod)} className="w-full h-10 border border-[#E8DFD1] bg-white px-2 text-xs mt-1">
                    <option value="credit_card">Credit Card</option>
                    <option value="debit_card">Debit Card</option>
                    <option value="cash">Cash</option>
                    <option value="bank_transfer">Bank Transfer</option>
                  </select>
                </div>
              </div>
              <Button type="submit" className="w-full">Settle Folio, Generate Invoice &amp; Dispatch Housekeeping</Button>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
