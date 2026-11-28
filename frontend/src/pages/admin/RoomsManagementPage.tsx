import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Plus, BedDouble, Search, Pencil, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { apiRequest } from '@/services/api';
import { formatCurrency } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input, Label } from '@/components/ui/input';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';

interface RoomRow {
  id: string;
  room_number: string;
  room_type_id?: string;
  floor: number;
  wing: string;
  status: string;
  housekeeping_status: string;
  category_name: string;
  base_price: string;
  notes?: string | null;
  active_reservation_number: string | null;
}

interface RoomTypeRow {
  id: string;
  name: string;
  slug: string;
  base_price: string;
  extra_adult_price: string;
  max_adults: number;
  max_children: number;
  bed_configuration: string;
  size_sqm: number;
  total_rooms: number;
}

const STATUS_BADGE: Record<string, 'success' | 'dark' | 'gold' | 'warning' | 'danger' | 'default'> = {
  available: 'success',
  occupied: 'dark',
  reserved: 'gold',
  cleaning: 'warning',
  inspected: 'gold',
  maintenance: 'danger',
  out_of_order: 'danger',
};

export function RoomsManagementPage() {
  const [statusFilter, setStatusFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [addOpen, setAddOpen] = useState(false);
  const [editRoom, setEditRoom] = useState<RoomRow | null>(null);
  const [editForm, setEditForm] = useState({ roomNumber: '', roomTypeId: '', floor: 1, wing: '', notes: '' });
  const [form, setForm] = useState({ roomNumber: '', roomTypeId: '', floor: 1, wing: 'Lakeview Wing', notes: '' });

  const { data: rooms = [], refetch } = useQuery({
    queryKey: ['admin-rooms'],
    queryFn: () => apiRequest<RoomRow[]>('/rooms'),
  });

  const { data: roomTypes = [] } = useQuery({
    queryKey: ['admin-room-types'],
    queryFn: () => apiRequest<RoomTypeRow[]>('/room-types'),
  });

  const filtered = rooms.filter((r) => {
    const matchesStatus = statusFilter === 'all' || r.status === statusFilter;
    const q = search.trim().toLowerCase();
    const matchesSearch = !q || r.room_number.toLowerCase().includes(q) || r.category_name.toLowerCase().includes(q) || (r.wing || '').toLowerCase().includes(q);
    return matchesStatus && matchesSearch;
  });

  const openEditRoom = (rm: RoomRow) => {
    setEditRoom(rm);
    setEditForm({
      roomNumber: rm.room_number,
      roomTypeId: rm.room_type_id || roomTypes.find((rt) => rt.name === rm.category_name)?.id || roomTypes[0]?.id || '',
      floor: rm.floor,
      wing: rm.wing || 'Main Wing',
      notes: rm.notes || '',
    });
  };

  const handleUpdateRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editRoom) return;
    try {
      await apiRequest(`/rooms/${editRoom.id}`, {
        method: 'PUT',
        body: JSON.stringify(editForm),
      });
      toast.success(`Room ${editForm.roomNumber} updated`);
      setEditRoom(null);
      refetch();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to update room');
    }
  };

  const handleArchiveRoom = async (rm: RoomRow) => {
    if (!window.confirm(`Archive Room ${rm.room_number}? Active reservations block archival.`)) return;
    try {
      await apiRequest(`/rooms/${rm.id}`, { method: 'DELETE' });
      toast.success(`Room ${rm.room_number} archived`);
      setEditRoom(null);
      refetch();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to archive room');
    }
  };

  const changeStatus = async (id: string, status: string) => {
    try {
      await apiRequest(`/rooms/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) });
      toast.success(`Room updated to ${status}`);
      refetch();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Status update rejected');
    }
  };

  const handleCreateRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/rooms', {
        method: 'POST',
        body: JSON.stringify({ ...form, roomTypeId: form.roomTypeId || roomTypes[0]?.id }),
      });
      toast.success(`Room ${form.roomNumber} added`);
      setAddOpen(false);
      setForm({ roomNumber: '', roomTypeId: '', floor: 1, wing: 'Lakeview Wing', notes: '' });
      refetch();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to add room');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-[10px] uppercase tracking-[0.26em] text-[#C4A16A]">Inventory Control</p>
          <h1 className="font-serif text-4xl text-[#292522]">Rooms Grid ({rooms.length} Rooms)</h1>
        </div>
        <Button onClick={() => setAddOpen(true)}>
          <Plus className="w-4 h-4" /> Add Room
        </Button>
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {['all', 'available', 'occupied', 'reserved', 'cleaning', 'maintenance'].map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setStatusFilter(s)}
              className={`px-3.5 py-1.5 text-[10px] uppercase tracking-[0.16em] border ${
                statusFilter === s ? 'bg-[#292522] text-white border-[#292522]' : 'bg-white text-[#514238] border-[#E8DFD1]'
              }`}
            >
              {s} ({s === 'all' ? rooms.length : rooms.filter((r) => r.status === s).length})
            </button>
          ))}
        </div>
        <div className="relative w-full sm:w-64">
          <Search className="w-4 h-4 text-[#8D8983] absolute left-3 top-3" />
          <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search room # or wing..." className="pl-9" />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4">
        {filtered.map((rm) => (
          <div key={rm.id} className="bg-white border border-[#E8DFD1] p-4 space-y-3 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between">
                <span className="font-serif text-2xl text-[#292522] flex items-center gap-1.5">
                  <BedDouble className="w-4 h-4 text-[#C4A16A]" /> {rm.room_number}
                </span>
                <Badge variant={STATUS_BADGE[rm.status] || 'default'}>{rm.status}</Badge>
              </div>
              <p className="text-xs font-medium text-[#514238] mt-1">{rm.category_name}</p>
              <p className="text-[11px] text-[#8D8983]">Floor {rm.floor} • {formatCurrency(rm.base_price)}/nt</p>
              <p className="text-[10px] uppercase tracking-wider text-[#8D8983] mt-1">
                HK: <strong className="text-[#292522]">{rm.housekeeping_status}</strong>
              </p>
              {rm.active_reservation_number && (
                <p className="text-[11px] text-[#C4A16A] font-medium mt-1">{rm.active_reservation_number}</p>
              )}
            </div>
            <div className="space-y-2">
              <select
                value={rm.status}
                onChange={(e) => changeStatus(rm.id, e.target.value)}
                className="w-full h-8 border border-[#E8DFD1] bg-[#F6F2EB] text-[11px] px-2"
              >
                <option value="available">Available</option>
                <option value="occupied">Occupied</option>
                <option value="reserved">Reserved</option>
                <option value="cleaning">Cleaning</option>
                <option value="inspected">Inspected</option>
                <option value="maintenance">Maintenance</option>
                <option value="out_of_order">Out of Order</option>
              </select>
              <div className="flex gap-1.5">
                <Button size="sm" variant="outline" className="flex-1 h-7 text-[10px]" onClick={() => openEditRoom(rm)}>
                  <Pencil className="w-3 h-3" /> Edit
                </Button>
                <Button size="sm" variant="ghost" className="h-7 px-2 text-rose-700" onClick={() => handleArchiveRoom(rm)} title="Archive Room">
                  <Trash2 className="w-3 h-3" />
                </Button>
              </div>
            </div>
          </div>
        ))}
      </div>

      <Dialog open={Boolean(editRoom)} onOpenChange={(o) => !o && setEditRoom(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Room Details &amp; Edit — {editRoom?.room_number}</DialogTitle></DialogHeader>
          <form onSubmit={handleUpdateRoom} className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div><Label>Room Number</Label><Input required value={editForm.roomNumber} onChange={(e) => setEditForm({ ...editForm, roomNumber: e.target.value })} className="mt-1" /></div>
              <div><Label>Floor</Label><Input type="number" required value={editForm.floor} onChange={(e) => setEditForm({ ...editForm, floor: Number(e.target.value) })} className="mt-1" /></div>
            </div>
            <div>
              <Label>Category</Label>
              <select value={editForm.roomTypeId} onChange={(e) => setEditForm({ ...editForm, roomTypeId: e.target.value })} className="w-full h-10 border border-[#E8DFD1] bg-white px-3 text-sm mt-1">
                {roomTypes.map((rt) => <option key={rt.id} value={rt.id}>{rt.name} ({formatCurrency(rt.base_price)})</option>)}
              </select>
            </div>
            <div><Label>Wing</Label><Input value={editForm.wing} onChange={(e) => setEditForm({ ...editForm, wing: e.target.value })} className="mt-1" /></div>
            <div><Label>Room Notes</Label><Input value={editForm.notes} onChange={(e) => setEditForm({ ...editForm, notes: e.target.value })} className="mt-1" placeholder="View, balcony, special setup..." /></div>
            <div className="flex gap-2">
              <Button type="submit" className="flex-1">Save Changes</Button>
              {editRoom && (
                <Button type="button" variant="destructive" onClick={() => handleArchiveRoom(editRoom)}>Archive</Button>
              )}
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Add Hotel Room</DialogTitle></DialogHeader>
          <form onSubmit={handleCreateRoom} className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label>Room Number</Label>
                <Input required value={form.roomNumber} onChange={(e) => setForm({ ...form, roomNumber: e.target.value })} className="mt-1" placeholder="e.g. 604" />
              </div>
              <div>
                <Label>Floor</Label>
                <Input type="number" required value={form.floor} onChange={(e) => setForm({ ...form, floor: Number(e.target.value) })} className="mt-1" />
              </div>
            </div>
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
              <Label>Wing</Label>
              <Input value={form.wing} onChange={(e) => setForm({ ...form, wing: e.target.value })} className="mt-1" />
            </div>
            <Button type="submit" className="w-full">Create Room</Button>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export function RoomTypesManagementPage() {
  const { data: roomTypes = [], refetch } = useQuery({
    queryKey: ['admin-room-types'],
    queryFn: () => apiRequest<RoomTypeRow[]>('/room-types'),
  });
  const { data: seasons = [], refetch: refetchSeasons } = useQuery({
    queryKey: ['admin-rate-seasons'],
    queryFn: () => apiRequest<Array<{ id: string; name: string; start_date: string; end_date: string; multiplier: string }>>('/room-rates/seasons'),
  });

  const [seasonForm, setSeasonForm] = useState({ name: '', startDate: '', endDate: '', multiplier: 1.2 });

  const updatePrice = async (id: string, currentPrice: string) => {
    const next = window.prompt('Enter new base nightly rate (USD):', currentPrice);
    if (!next || Number.isNaN(Number(next))) return;
    try {
      await apiRequest(`/room-types/${id}`, {
        method: 'PUT',
        body: JSON.stringify({ basePrice: Number(next) }),
      });
      toast.success('Base tariff updated (historical reservation snapshots remain unchanged)');
      refetch();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Update failed');
    }
  };

  const addSeason = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/room-rates/seasons', { method: 'POST', body: JSON.stringify(seasonForm) });
      toast.success('Seasonal rate rule added');
      setSeasonForm({ name: '', startDate: '', endDate: '', multiplier: 1.2 });
      refetchSeasons();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to save season');
    }
  };

  return (
    <div className="space-y-8">
      <div>
        <p className="text-[10px] uppercase tracking-[0.26em] text-[#C4A16A]">Rate Architecture</p>
        <h1 className="font-serif text-4xl text-[#292522]">Room Categories &amp; Seasonal Pricing</h1>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {roomTypes.map((rt) => (
          <div key={rt.id} className="bg-white border border-[#E8DFD1] p-6 space-y-3">
            <div className="flex justify-between items-start">
              <div>
                <h2 className="font-serif text-2xl text-[#292522]">{rt.name}</h2>
                <p className="text-xs text-[#8D8983]">{rt.bed_configuration} • {rt.size_sqm} m&sup2; • {rt.total_rooms} rooms</p>
              </div>
              <span className="font-serif text-2xl text-[#C4A16A]">{formatCurrency(rt.base_price)}</span>
            </div>
            <p className="text-xs text-[#514238]">Capacity: {rt.max_adults} Adults, {rt.max_children} Children • Extra Adult +{formatCurrency(rt.extra_adult_price)}</p>
            <Button size="sm" variant="outline" onClick={() => updatePrice(rt.id, rt.base_price)}>
              Adjust Base Tariff
            </Button>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white border border-[#E8DFD1] p-6 space-y-3">
          <h2 className="font-serif text-2xl">Active Seasonal Rate Rules</h2>
          {seasons.map((s) => (
            <div key={s.id} className="flex justify-between items-center border-b border-[#E8DFD1] pb-2.5 text-xs">
              <div>
                <p className="font-semibold text-[#292522]">{s.name}</p>
                <p className="text-[#8D8983]">{String(s.start_date).slice(0, 10)} &rarr; {String(s.end_date).slice(0, 10)}</p>
              </div>
              <Badge variant="gold">{s.multiplier}x Multiplier</Badge>
            </div>
          ))}
        </div>
        <form onSubmit={addSeason} className="lg:col-span-5 bg-white border border-[#E8DFD1] p-6 space-y-4">
          <h2 className="font-serif text-2xl">Add Seasonal Multiplier</h2>
          <div>
            <Label>Season Name</Label>
            <Input required value={seasonForm.name} onChange={(e) => setSeasonForm({ ...seasonForm, name: e.target.value })} className="mt-1" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>Start Date</Label>
              <Input type="date" required value={seasonForm.startDate} onChange={(e) => setSeasonForm({ ...seasonForm, startDate: e.target.value })} className="mt-1" />
            </div>
            <div>
              <Label>End Date</Label>
              <Input type="date" required value={seasonForm.endDate} onChange={(e) => setSeasonForm({ ...seasonForm, endDate: e.target.value })} className="mt-1" />
            </div>
          </div>
          <div>
            <Label>Multiplier (e.g. 1.25 = +25%)</Label>
            <Input type="number" step="0.05" min="0.5" max="3" value={seasonForm.multiplier} onChange={(e) => setSeasonForm({ ...seasonForm, multiplier: Number(e.target.value) })} className="mt-1" />
          </div>
          <Button type="submit" className="w-full">Save Seasonal Rule</Button>
        </form>
      </div>
    </div>
  );
}
