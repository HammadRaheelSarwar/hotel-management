import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts';
import { Download, Printer } from 'lucide-react';
import { apiRequest, downloadFile } from '@/services/api';
import { formatCurrency } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input, Label } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';

interface FinancialReport {
  period: { from: string; to: string };
  profitAndLoss: {
    billedRevenue: number;
    collectedPayments: number;
    totalRefunds: number;
    netCollectedRevenue: number;
    outstandingBalances: number;
    taxLiabilityEstimate: number;
    approvedExpenses: number;
    netCashProfit: number;
  };
  expensesByCategory: Array<{ category: string; amount: string }>;
  popularDishes: Array<{ name: string; qty_sold: number; sales: string }>;
  occupancyByCategory: Array<{ category: string; rooms_count: number; stays_count: number; room_revenue: string }>;
}

export function ReportsPage() {
  const defaultFrom = new Date(Date.now() - 90 * 86400000).toISOString().slice(0, 10);
  const defaultTo = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);
  const [from, setFrom] = useState(defaultFrom);
  const [to, setTo] = useState(defaultTo);
  const [exportType, setExportType] = useState<'reservations' | 'payments' | 'expenses'>('reservations');

  const { data } = useQuery({
    queryKey: ['admin-financial-report', from, to],
    queryFn: () => apiRequest<FinancialReport>(`/reports/financial?from=${from}&to=${to}`),
  });

  const pl = data?.profitAndLoss;

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 no-print">
        <div>
          <p className="text-[10px] uppercase tracking-[0.26em] text-[#C4A16A]">Financial &amp; Operational Intelligence</p>
          <h1 className="font-serif text-4xl text-[#292522]">Reports, P&amp;L &amp; Exports</h1>
        </div>
        <div className="flex flex-wrap gap-2 items-end">
          <div>
            <Label>From</Label>
            <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="h-9 mt-1 bg-white" />
          </div>
          <div>
            <Label>To</Label>
            <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="h-9 mt-1 bg-white" />
          </div>
          <select value={exportType} onChange={(e) => setExportType(e.target.value as typeof exportType)} className="h-9 border border-[#E8DFD1] bg-white px-2 text-xs">
            <option value="reservations">Reservations Ledger</option>
            <option value="payments">Payments Ledger</option>
            <option value="expenses">Expenses Ledger</option>
          </select>
          <Button size="sm" variant="outline" onClick={() => downloadFile(`/reports/export?type=${exportType}&format=csv`, `grand-horizon-${exportType}.csv`)}>
            <Download className="w-3.5 h-3.5" /> CSV
          </Button>
          <Button size="sm" variant="outline" onClick={() => downloadFile(`/reports/export?type=${exportType}&format=xlsx`, `grand-horizon-${exportType}.xlsx`)}>
            <Download className="w-3.5 h-3.5" /> Excel
          </Button>
          <Button size="sm" onClick={() => downloadFile(`/reports/export?type=${exportType}&format=pdf`, `grand-horizon-${exportType}.pdf`)}>
            <Download className="w-3.5 h-3.5" /> PDF
          </Button>
          <Button size="sm" variant="dark" onClick={() => window.print()}>
            <Printer className="w-3.5 h-3.5" /> Print
          </Button>
        </div>
      </div>

      {/* P&L Integrity Panel */}
      {pl && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <Card className="p-5">
            <p className="text-[10px] uppercase tracking-wider text-[#8D8983]">Billed Bookings Revenue</p>
            <p className="font-serif text-3xl text-[#292522] mt-1">{formatCurrency(pl.billedRevenue)}</p>
            <p className="text-[11px] text-[#8D8983]">Includes tax est. {formatCurrency(pl.taxLiabilityEstimate)}</p>
          </Card>
          <Card className="p-5">
            <p className="text-[10px] uppercase tracking-wider text-[#8D8983]">Collected Payments (Net Refunds)</p>
            <p className="font-serif text-3xl text-emerald-800 mt-1">{formatCurrency(pl.netCollectedRevenue)}</p>
            <p className="text-[11px] text-[#8D8983]">Gross {formatCurrency(pl.collectedPayments)} • Refunds {formatCurrency(pl.totalRefunds)}</p>
          </Card>
          <Card className="p-5">
            <p className="text-[10px] uppercase tracking-wider text-[#8D8983]">Outstanding Receivables</p>
            <p className="font-serif text-3xl text-amber-800 mt-1">{formatCurrency(pl.outstandingBalances)}</p>
            <p className="text-[11px] text-[#8D8983]">Uncollected folio balances</p>
          </Card>
          <Card className="p-5 border-[#C4A16A]">
            <p className="text-[10px] uppercase tracking-wider text-[#C4A16A]">Net Cash Profit (Collected - Expenses)</p>
            <p className={`font-serif text-3xl mt-1 ${pl.netCashProfit >= 0 ? 'text-[#292522]' : 'text-rose-700'}`}>
              {formatCurrency(pl.netCashProfit)}
            </p>
            <p className="text-[11px] text-[#8D8983]">Approved/Paid Expenses: {formatCurrency(pl.approvedExpenses)}</p>
          </Card>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <Card className="lg:col-span-6">
          <CardHeader><CardTitle>Room Revenue by Category</CardTitle></CardHeader>
          <CardContent className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={(data?.occupancyByCategory || []).map((c) => ({ ...c, revenue: Number(c.room_revenue) }))}>
                <XAxis dataKey="category" tick={{ fontSize: 10 }} />
                <YAxis tick={{ fontSize: 10 }} />
                <Tooltip />
                <Bar dataKey="revenue" fill="#C4A16A" />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card className="lg:col-span-6">
          <CardHeader><CardTitle>Expenses by Category</CardTitle></CardHeader>
          <CardContent className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={(data?.expensesByCategory || []).map((e) => ({ ...e, amt: Number(e.amount) }))}>
                <XAxis dataKey="category" tick={{ fontSize: 10 }} />
                <YAxis tick={{ fontSize: 10 }} />
                <Tooltip />
                <Bar dataKey="amt" fill="#514238" />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-[#E8DFD1] p-6 space-y-3">
          <h2 className="font-serif text-2xl">Top Culinary Items</h2>
          <Table>
            <TableHeader><TableRow><TableHead>Dish</TableHead><TableHead>Qty Sold</TableHead><TableHead>Sales</TableHead></TableRow></TableHeader>
            <TableBody>
              {(data?.popularDishes || []).map((d) => (
                <TableRow key={d.name}>
                  <TableCell>{d.name}</TableCell>
                  <TableCell>{d.qty_sold}</TableCell>
                  <TableCell className="font-semibold">{formatCurrency(d.sales)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>

        <div className="bg-white border border-[#E8DFD1] p-6 space-y-3">
          <h2 className="font-serif text-2xl">Category Stay Breakdown</h2>
          <Table>
            <TableHeader><TableRow><TableHead>Category</TableHead><TableHead>Rooms</TableHead><TableHead>Completed Stays</TableHead><TableHead>Room Revenue</TableHead></TableRow></TableHeader>
            <TableBody>
              {(data?.occupancyByCategory || []).map((c) => (
                <TableRow key={c.category}>
                  <TableCell>{c.category}</TableCell>
                  <TableCell>{c.rooms_count}</TableCell>
                  <TableCell>{c.stays_count}</TableCell>
                  <TableCell className="font-semibold">{formatCurrency(c.room_revenue)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </div>
    </div>
  );
}
