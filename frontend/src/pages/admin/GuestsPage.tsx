import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Plus, Search, ShieldAlert } from 'lucide-react';
import { toast } from 'sonner';
import { apiRequest } from '@/services/api';
import { formatCurrency } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input, Label } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';

interface GuestRow {
  id: string;
  full_name: string;
  email: string;
  phone: string;
  country: string;
  vip_status: string;
  id_masked: string;
  total_spending: string;
  total_stays: number;
  special_requirements: string | null;
}

export function GuestsPage() {
  const [search, setSearch] = useState('');
  const [vip, setVip] = useState('');
  const [addOpen, setAddOpen] = useState(false);
  const [form, setForm] = useState({ fullName: '', email: '', phone: '', country: 'Switzerland', vipStatus: 'standard', idType: 'passport', idNumber: '' });

  const { data: guests = [], refetch } = useQuery({
    queryKey: ['admin-guests', search, vip],
    queryFn: () => {
      const qs = new URLSearchParams();
      if (search) qs.set('search', search);
      if (vip) qs.set('vip', vip);
      return apiRequest<GuestRow[]>(`/guests?${qs.toString()}`);
    },
  });

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/guests', { method: 'POST', body: JSON.stringify(form) });
      toast.success('Guest profile saved');
      setAddOpen(false);
      setForm({ fullName: '', email: '', phone: '', country: 'Switzerland', vipStatus: 'standard', idType: 'passport', idNumber: '' });
      refetch();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to save guest');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-[10px] uppercase tracking-[0.26em] text-[#C4A16A]">Resident CRM</p>
          <h1 className="font-serif text-4xl text-[#292522]">Guest Profiles ({guests.length})</h1>
        </div>
        <Button onClick={() => setAddOpen(true)}>
          <Plus className="w-4 h-4" /> Add Guest
        </Button>
      </div>

      <div className="bg-white border border-[#E8DFD1] p-4 flex flex-wrap gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-[#8D8983] absolute left-3 top-3" />
          <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search guest name, email, phone..." className="pl-9" />
        </div>
        <select value={vip} onChange={(e) => setVip(e.target.value)} className="h-10 border border-[#E8DFD1] bg-white px-3 text-xs">
          <option value="">All Tiers</option>
          <option value="vip">VIP</option>
          <option value="gold">Gold</option>
          <option value="standard">Standard</option>
        </select>
      </div>

      <div className="bg-white border border-[#E8DFD1]">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Guest</TableHead>
              <TableHead>Contact</TableHead>
              <TableHead>Country</TableHead>
              <TableHead>ID (Encrypted)</TableHead>
              <TableHead>Tier</TableHead>
              <TableHead>Stays / Spend</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {guests.map((g) => (
              <TableRow key={g.id}>
                <TableCell className="font-medium">{g.full_name}</TableCell>
                <TableCell className="text-xs">
                  <div>{g.email}</div>
                  <div className="text-[#8D8983]">{g.phone}</div>
                </TableCell>
                <TableCell className="text-xs">{g.country}</TableCell>
                <TableCell className="text-xs font-mono flex items-center gap-1">
                  <ShieldAlert className="w-3.5 h-3.5 text-[#C4A16A]" /> {g.id_masked}
                </TableCell>
                <TableCell>
                  <Badge variant={g.vip_status === 'vip' ? 'gold' : 'default'}>{g.vip_status}</Badge>
                </TableCell>
                <TableCell className="text-xs">
                  <div>{g.total_stays} stays</div>
                  <div className="font-semibold">{formatCurrency(g.total_spending)}</div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Create Guest Profile</DialogTitle></DialogHeader>
          <form onSubmit={handleCreate} className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div><Label>Full Name</Label><Input required value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} className="mt-1" /></div>
              <div><Label>Email</Label><Input type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="mt-1" /></div>
              <div><Label>Phone</Label><Input required value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="mt-1" /></div>
              <div><Label>Country</Label><Input value={form.country} onChange={(e) => setForm({ ...form, country: e.target.value })} className="mt-1" /></div>
              <div>
                <Label>VIP Tier</Label>
                <select value={form.vipStatus} onChange={(e) => setForm({ ...form, vipStatus: e.target.value })} className="w-full h-10 border border-[#E8DFD1] bg-white px-3 text-sm mt-1">
                  <option value="standard">Standard</option>
                  <option value="silver">Silver</option>
                  <option value="gold">Gold</option>
                  <option value="vip">VIP</option>
                </select>
              </div>
              <div><Label>Passport / ID Number</Label><Input value={form.idNumber} onChange={(e) => setForm({ ...form, idNumber: e.target.value })} className="mt-1" /></div>
            </div>
            <Button type="submit" className="w-full">Save Guest Profile</Button>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
