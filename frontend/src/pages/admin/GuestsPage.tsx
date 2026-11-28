import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Plus, Search, ShieldAlert, Eye, Pencil } from 'lucide-react';
import { toast } from 'sonner';
import { apiRequest } from '@/services/api';
import { formatCurrency, formatDate } from '@/lib/utils';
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
  address?: string | null;
  vip_status: string;
  id_masked: string;
  total_spending: string;
  total_stays: number;
  special_requirements: string | null;
  internal_notes?: string | null;
}

interface GuestDetail extends GuestRow {
  reservations?: Array<{ id: string; reservation_number: string; status: string; check_in_date: string; check_out_date: string; total_amount: string }>;
}

export function GuestsPage() {
  const [search, setSearch] = useState('');
  const [vip, setVip] = useState('');
  const [addOpen, setAddOpen] = useState(false);
  const [viewGuest, setViewGuest] = useState<GuestDetail | null>(null);
  const [editGuest, setEditGuest] = useState<GuestRow | null>(null);
  const [editForm, setEditForm] = useState({ fullName: '', phone: '', country: '', address: '', vipStatus: 'standard', specialRequirements: '', internalNotes: '' });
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

  const openView = async (id: string) => {
    try {
      const detail = await apiRequest<GuestDetail>(`/guests/${id}`);
      setViewGuest(detail);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to load guest details');
    }
  };

  const openEdit = (g: GuestRow) => {
    setEditGuest(g);
    setEditForm({
      fullName: g.full_name,
      phone: g.phone,
      country: g.country || '',
      address: g.address || '',
      vipStatus: g.vip_status || 'standard',
      specialRequirements: g.special_requirements || '',
      internalNotes: g.internal_notes || '',
    });
  };

  const handleEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editGuest) return;
    try {
      await apiRequest(`/guests/${editGuest.id}`, {
        method: 'PUT',
        body: JSON.stringify(editForm),
      });
      toast.success('Guest profile updated');
      setEditGuest(null);
      refetch();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to update guest');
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
              <TableHead>Actions</TableHead>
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
                <TableCell className="space-x-1.5">
                  <Button size="sm" variant="outline" onClick={() => openView(g.id)}>
                    <Eye className="w-3.5 h-3.5" /> View
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => openEdit(g)}>
                    <Pencil className="w-3.5 h-3.5" /> Edit
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      <Dialog open={Boolean(viewGuest)} onOpenChange={(o) => !o && setViewGuest(null)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader><DialogTitle>Resident Dossier — {viewGuest?.full_name}</DialogTitle></DialogHeader>
          {viewGuest && (
            <div className="space-y-4 text-xs">
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 bg-[#F6F2EB] p-4 border border-[#E8DFD1]">
                <div><span className="text-[#8D8983]">Email:</span> <strong className="block">{viewGuest.email}</strong></div>
                <div><span className="text-[#8D8983]">Phone:</span> <strong className="block">{viewGuest.phone}</strong></div>
                <div><span className="text-[#8D8983]">Country:</span> <strong className="block">{viewGuest.country}</strong></div>
                <div><span className="text-[#8D8983]">Tier:</span> <strong className="block uppercase">{viewGuest.vip_status}</strong></div>
                <div><span className="text-[#8D8983]">Total Stays:</span> <strong className="block">{viewGuest.total_stays}</strong></div>
                <div><span className="text-[#8D8983]">Total Spend:</span> <strong className="block">{formatCurrency(viewGuest.total_spending)}</strong></div>
              </div>
              {viewGuest.special_requirements && (
                <p><strong className="text-[#514238]">Preferences:</strong> {viewGuest.special_requirements}</p>
              )}
              <div>
                <h3 className="font-serif text-lg text-[#292522] mb-2">Reservation History ({viewGuest.reservations?.length || 0})</h3>
                <div className="max-h-56 overflow-y-auto border border-[#E8DFD1]">
                  {(viewGuest.reservations || []).map((r) => (
                    <div key={r.id} className="flex justify-between items-center px-3 py-2 border-b border-[#E8DFD1] last:border-b-0">
                      <div>
                        <span className="font-semibold">{r.reservation_number}</span>
                        <span className="text-[#8D8983] ml-2">{formatDate(r.check_in_date)} &rarr; {formatDate(r.check_out_date)}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span>{formatCurrency(r.total_amount)}</span>
                        <Badge variant={r.status === 'checked_in' ? 'gold' : 'default'}>{r.status}</Badge>
                      </div>
                    </div>
                  ))}
                  {(!viewGuest.reservations || viewGuest.reservations.length === 0) && (
                    <p className="p-3 text-[#8D8983]">No stays recorded yet.</p>
                  )}
                </div>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(editGuest)} onOpenChange={(o) => !o && setEditGuest(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Edit Guest Profile — {editGuest?.full_name}</DialogTitle></DialogHeader>
          <form onSubmit={handleEdit} className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div><Label>Full Name</Label><Input required value={editForm.fullName} onChange={(e) => setEditForm({ ...editForm, fullName: e.target.value })} className="mt-1" /></div>
              <div><Label>Phone</Label><Input required value={editForm.phone} onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })} className="mt-1" /></div>
              <div><Label>Country</Label><Input value={editForm.country} onChange={(e) => setEditForm({ ...editForm, country: e.target.value })} className="mt-1" /></div>
              <div>
                <Label>VIP Tier</Label>
                <select value={editForm.vipStatus} onChange={(e) => setEditForm({ ...editForm, vipStatus: e.target.value })} className="w-full h-10 border border-[#E8DFD1] bg-white px-3 text-sm mt-1">
                  <option value="standard">Standard</option>
                  <option value="silver">Silver</option>
                  <option value="gold">Gold</option>
                  <option value="vip">VIP</option>
                </select>
              </div>
            </div>
            <div><Label>Address</Label><Input value={editForm.address} onChange={(e) => setEditForm({ ...editForm, address: e.target.value })} className="mt-1" /></div>
            <div><Label>Special Requirements</Label><Input value={editForm.specialRequirements} onChange={(e) => setEditForm({ ...editForm, specialRequirements: e.target.value })} className="mt-1" /></div>
            <div><Label>Concierge Notes</Label><Input value={editForm.internalNotes} onChange={(e) => setEditForm({ ...editForm, internalNotes: e.target.value })} className="mt-1" /></div>
            <Button type="submit" className="w-full">Save Profile Changes</Button>
          </form>
        </DialogContent>
      </Dialog>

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
