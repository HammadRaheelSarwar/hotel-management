import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { CreditCard, Download, Plus, Printer, RotateCcw } from 'lucide-react';
import { toast } from 'sonner';
import { apiRequest, downloadFile } from '@/services/api';
import { formatCurrency, formatDate } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input, Label } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';

export function BillingPage() {
  const { data: invoices = [] } = useQuery({
    queryKey: ['admin-invoices'],
    queryFn: () =>
      apiRequest<Array<{ id: string; invoice_number: string; guest_name: string; reservation_number: string | null; issue_date: string; total_amount: string; paid_amount: string; balance_due: string; status: string }>>(
        '/invoices'
      ),
  });

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <p className="text-[10px] uppercase tracking-[0.26em] text-[#C4A16A]">Guest Folios &amp; Invoices</p>
          <h1 className="font-serif text-4xl text-[#292522]">Billing &amp; Invoices ({invoices.length})</h1>
        </div>
        <Button variant="outline" onClick={() => window.print()}><Printer className="w-4 h-4" /> Print View</Button>
      </div>
      <div className="bg-white border border-[#E8DFD1]">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Invoice #</TableHead>
              <TableHead>Guest</TableHead>
              <TableHead>Reservation</TableHead>
              <TableHead>Issue Date</TableHead>
              <TableHead>Total</TableHead>
              <TableHead>Paid / Bal</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>PDF</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {invoices.slice(0, 80).map((inv) => (
              <TableRow key={inv.id}>
                <TableCell className="font-semibold">{inv.invoice_number}</TableCell>
                <TableCell>{inv.guest_name || 'Walk-In'}</TableCell>
                <TableCell className="text-xs">{inv.reservation_number || 'Direct'}</TableCell>
                <TableCell className="text-xs">{formatDate(inv.issue_date)}</TableCell>
                <TableCell className="font-medium">{formatCurrency(inv.total_amount)}</TableCell>
                <TableCell className="text-xs">{formatCurrency(inv.paid_amount)} / {formatCurrency(inv.balance_due)}</TableCell>
                <TableCell><Badge variant={inv.status === 'paid' ? 'success' : 'gold'}>{inv.status.replace('_', ' ')}</Badge></TableCell>
                <TableCell>
                  <Button size="sm" variant="outline" onClick={() => downloadFile(`/invoices/${inv.id}/pdf`, `${inv.invoice_number}.pdf`)}>
                    <Download className="w-3.5 h-3.5" /> PDF
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}

export function PaymentsPage() {
  const { data: payments = [], refetch } = useQuery({
    queryKey: ['admin-payments'],
    queryFn: () =>
      apiRequest<Array<{ id: string; payment_reference: string; guest_name: string | null; invoice_number: string | null; amount: string; payment_method: string; status: string; paid_at: string }>>(
        '/payments'
      ),
  });
  const { data: invoices = [] } = useQuery({
    queryKey: ['admin-invoices'],
    queryFn: () => apiRequest<Array<{ id: string; invoice_number: string; balance_due: string; guest_name: string }>>('/invoices'),
  });

  const [payOpen, setPayOpen] = useState(false);
  const [form, setForm] = useState({ invoiceId: '', amount: 100, paymentMethod: 'credit_card' });

  const openInvoices = invoices.filter((i) => Number(i.balance_due) > 0);

  const submitPay = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/payments', {
        method: 'POST',
        body: JSON.stringify({
          invoiceId: form.invoiceId || openInvoices[0]?.id,
          amount: form.amount,
          paymentMethod: form.paymentMethod,
          idempotencyKey: `adm-pay-${Date.now()}`,
        }),
      });
      toast.success('Payment reconciled');
      setPayOpen(false);
      refetch();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Payment error');
    }
  };

  const refundPayment = async (id: string, amount: string) => {
    const reason = window.prompt('Refund authorization reason:');
    if (!reason) return;
    await apiRequest(`/payments/${id}/refund`, {
      method: 'POST',
      body: JSON.stringify({ amount: Number(amount), reason }),
    });
    toast.success('Refund processed');
    refetch();
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <p className="text-[10px] uppercase tracking-[0.26em] text-[#C4A16A]">Treasury &amp; Reconciliation</p>
          <h1 className="font-serif text-4xl text-[#292522]">Payments Ledger</h1>
        </div>
        <Button onClick={() => setPayOpen(true)}><CreditCard className="w-4 h-4" /> Record Payment</Button>
      </div>
      <div className="bg-white border border-[#E8DFD1]">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Ref</TableHead>
              <TableHead>Guest / Invoice</TableHead>
              <TableHead>Method</TableHead>
              <TableHead>Amount</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Date</TableHead>
              <TableHead>Action</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {payments.slice(0, 80).map((p) => (
              <TableRow key={p.id}>
                <TableCell className="font-mono text-xs">{p.payment_reference}</TableCell>
                <TableCell className="text-xs">{p.guest_name || 'Guest'} • {p.invoice_number || 'Deposit'}</TableCell>
                <TableCell className="text-xs uppercase">{p.payment_method.replace('_', ' ')}</TableCell>
                <TableCell className="font-semibold">{formatCurrency(p.amount)}</TableCell>
                <TableCell><Badge variant={p.status === 'succeeded' ? 'success' : 'danger'}>{p.status}</Badge></TableCell>
                <TableCell className="text-xs">{formatDate(p.paid_at)}</TableCell>
                <TableCell>
                  {p.status === 'succeeded' && (
                    <Button size="sm" variant="outline" onClick={() => refundPayment(p.id, p.amount)}>
                      <RotateCcw className="w-3 h-3" /> Refund
                    </Button>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      <Dialog open={payOpen} onOpenChange={setPayOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Record Invoice Payment</DialogTitle></DialogHeader>
          <form onSubmit={submitPay} className="space-y-4">
            <div>
              <Label>Open Invoice</Label>
              <select value={form.invoiceId || openInvoices[0]?.id || ''} onChange={(e) => setForm({ ...form, invoiceId: e.target.value })} className="w-full h-10 border border-[#E8DFD1] bg-white px-2 text-xs mt-1">
                {openInvoices.map((i) => <option key={i.id} value={i.id}>{i.invoice_number} — {i.guest_name} (Due {formatCurrency(i.balance_due)})</option>)}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div><Label>Amount ($)</Label><Input type="number" step="0.01" min="0.01" value={form.amount} onChange={(e) => setForm({ ...form, amount: Number(e.target.value) })} className="mt-1" /></div>
              <div>
                <Label>Method</Label>
                <select value={form.paymentMethod} onChange={(e) => setForm({ ...form, paymentMethod: e.target.value })} className="w-full h-10 border border-[#E8DFD1] bg-white px-2 text-xs mt-1">
                  <option value="credit_card">Credit Card</option>
                  <option value="debit_card">Debit Card</option>
                  <option value="cash">Cash</option>
                  <option value="bank_transfer">Bank Transfer</option>
                  <option value="online_payment">Online Payment</option>
                </select>
              </div>
            </div>
            <Button type="submit" className="w-full">Post Idempotent Payment</Button>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export function ExpensesPage() {
  const { data, refetch } = useQuery({
    queryKey: ['admin-expenses'],
    queryFn: () =>
      apiRequest<{
        categories: Array<{ id: string; name: string }>;
        expenses: Array<{ id: string; expense_number: string; title: string; category_name: string; amount: string; expense_date: string; status: string }>;
      }>('/expenses'),
  });
  const [addOpen, setAddOpen] = useState(false);
  const [form, setForm] = useState({ categoryId: '', title: '', amount: 250, description: '' });

  const addExp = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiRequest('/expenses', {
      method: 'POST',
      body: JSON.stringify({ ...form, categoryId: form.categoryId || data?.categories[0]?.id }),
    });
    toast.success('Expense submitted for approval');
    setAddOpen(false);
    refetch();
  };

  const changeStatus = async (id: string, status: 'approved' | 'paid' | 'rejected') => {
    await apiRequest(`/expenses/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) });
    toast.success(`Expense ${status}`);
    refetch();
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <p className="text-[10px] uppercase tracking-[0.26em] text-[#C4A16A]">Cost Management</p>
          <h1 className="font-serif text-4xl text-[#292522]">Expenses &amp; Approvals</h1>
        </div>
        <Button onClick={() => setAddOpen(true)}><Plus className="w-4 h-4" /> Log Expense</Button>
      </div>
      <div className="bg-white border border-[#E8DFD1]">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Expense #</TableHead>
              <TableHead>Title</TableHead>
              <TableHead>Category</TableHead>
              <TableHead>Date</TableHead>
              <TableHead>Amount</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Workflow</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {(data?.expenses || []).map((ex) => (
              <TableRow key={ex.id}>
                <TableCell className="font-mono text-xs">{ex.expense_number}</TableCell>
                <TableCell className="font-medium">{ex.title}</TableCell>
                <TableCell className="text-xs">{ex.category_name}</TableCell>
                <TableCell className="text-xs">{formatDate(ex.expense_date)}</TableCell>
                <TableCell className="font-semibold">{formatCurrency(ex.amount)}</TableCell>
                <TableCell><Badge variant={ex.status === 'paid' ? 'success' : ex.status === 'rejected' ? 'danger' : 'gold'}>{ex.status}</Badge></TableCell>
                <TableCell className="space-x-2">
                  {ex.status === 'pending' && <Button size="sm" onClick={() => changeStatus(ex.id, 'approved')}>Approve</Button>}
                  {ex.status === 'approved' && <Button size="sm" variant="dark" onClick={() => changeStatus(ex.id, 'paid')}>Mark Paid</Button>}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Record Operational Expense</DialogTitle></DialogHeader>
          <form onSubmit={addExp} className="space-y-4">
            <div>
              <Label>Category</Label>
              <select value={form.categoryId || data?.categories[0]?.id || ''} onChange={(e) => setForm({ ...form, categoryId: e.target.value })} className="w-full h-10 border border-[#E8DFD1] bg-white px-2 text-xs mt-1">
                {(data?.categories || []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
            <div><Label>Title</Label><Input required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className="mt-1" /></div>
            <div><Label>Amount ($)</Label><Input type="number" step="0.01" required value={form.amount} onChange={(e) => setForm({ ...form, amount: Number(e.target.value) })} className="mt-1" /></div>
            <Button type="submit" className="w-full">Submit Expense</Button>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
