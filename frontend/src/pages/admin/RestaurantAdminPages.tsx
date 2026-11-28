import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Bell, CreditCard, Minus, Plus, Printer, Search, Send, Split, Trash2, Utensils } from 'lucide-react';
import { toast } from 'sonner';
import { apiRequest } from '@/services/api';
import { useRealtimeSubscription } from '@/hooks/useRealtime';
import { formatCurrency, formatDate } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input, Label } from '@/components/ui/input';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';

interface FoodItem {
  id: string;
  name: string;
  description?: string;
  price: string;
  category_id: string;
  category_slug: string;
  category_name: string;
  restaurant_id: string;
  preparation_minutes: number;
  is_available: boolean;
  is_special: boolean;
  image_url: string;
}

interface MenuPayload {
  categories: Array<{ id: string; name: string; slug: string }>;
  items: FoodItem[];
}

interface TableRow {
  id: string;
  table_number: string;
  capacity: number;
  location: string;
  status: string;
  restaurant_name: string;
  restaurant_id: string;
}

interface OrderRow {
  id: string;
  order_number: string;
  order_type: string;
  status: string;
  payment_status: string;
  total_amount: string;
  paid_amount: string;
  table_number: string | null;
  room_number: string | null;
  items: Array<{ id: string; item_name: string; quantity: number; total_price: string }>;
}

export function RestaurantPosPage() {
  useRealtimeSubscription([{ channel: 'orders', queryKeys: [['admin-orders'], ['admin-tables']] }]);

  const [orderType, setOrderType] = useState<'dine_in' | 'takeaway' | 'delivery' | 'room_service'>('dine_in');
  const [tableId, setTableId] = useState('');
  const [reservationId, setReservationId] = useState('');
  const [chargeToFolio, setChargeToFolio] = useState(false);
  const [categorySlug, setCategorySlug] = useState('all');
  const [search, setSearch] = useState('');
  const [discountPercent, setDiscountPercent] = useState(0);
  const [priority, setPriority] = useState<'normal' | 'high' | 'rush'>('normal');
  const [orderNotes, setOrderNotes] = useState('');
  const [cart, setCart] = useState<Array<{ id: string; name: string; price: number; qty: number; notes: string }>>([]);

  const [payTarget, setPayTarget] = useState<OrderRow | null>(null);
  const [payAmount, setPayAmount] = useState(0);
  const [payMethod, setPayMethod] = useState<'cash' | 'credit_card' | 'debit_card'>('credit_card');

  const { data: menu } = useQuery({
    queryKey: ['admin-menu-pos'],
    queryFn: () => apiRequest<MenuPayload>('/menu'),
  });

  const { data: tables = [], refetch: refetchTables } = useQuery({
    queryKey: ['admin-tables'],
    queryFn: () => apiRequest<TableRow[]>('/tables'),
  });

  const { data: orders = [], refetch: refetchOrders } = useQuery({
    queryKey: ['admin-orders'],
    queryFn: () => apiRequest<OrderRow[]>('/orders'),
  });

  const { data: inHouse = [] } = useQuery({
    queryKey: ['in-house-for-pos'],
    queryFn: () => apiRequest<Array<{ id: string; reservation_number: string; guest_name: string; rooms: Array<{ room_id: string; room_number: string }> }>>('/reservations?status=checked_in'),
  });

  const filteredItems = (menu?.items || []).filter((i) => {
    if (categorySlug !== 'all' && i.category_slug !== categorySlug) return false;
    if (search && !i.name.toLowerCase().includes(search.toLowerCase())) return false;
    return true;
  });

  const addItem = (item: FoodItem) => {
    setCart((prev) => {
      const idx = prev.findIndex((c) => c.id === item.id);
      if (idx >= 0) return prev.map((c, i) => (i === idx ? { ...c, qty: c.qty + 1 } : c));
      return [...prev, { id: item.id, name: item.name, price: Number(item.price), qty: 1, notes: '' }];
    });
  };

  const subtotal = cart.reduce((s, c) => s + c.price * c.qty, 0);
  const discountAmt = (subtotal * discountPercent) / 100;
  const taxAmt = subtotal * 0.08;
  const totalAmt = subtotal - discountAmt + taxAmt;

  const sendToKitchen = async () => {
    if (cart.length === 0) return;
    const activeRes = inHouse.find((r) => r.id === reservationId);
    const roomId = activeRes?.rooms[0]?.room_id;

    try {
      const res = await apiRequest<{ order: { order_number: string } }>('/orders', {
        method: 'POST',
        body: JSON.stringify({
          orderType,
          tableId: orderType === 'dine_in' ? (tableId || tables[0]?.id) : undefined,
          reservationId: reservationId || undefined,
          roomId,
          chargeToFolio: Boolean(chargeToFolio && reservationId),
          discountPercent,
          priority,
          notes: orderNotes || undefined,
          items: cart.map((c) => ({ foodItemId: c.id, quantity: c.qty, notes: c.notes || undefined })),
        }),
      });
      toast.success(`POS Order ${res.order.order_number} dispatched to Kitchen Display!`);
      setCart([]);
      setOrderNotes('');
      setDiscountPercent(0);
      refetchOrders();
      refetchTables();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to send order');
    }
  };

  const settleOrderPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payTarget) return;
    try {
      await apiRequest(`/orders/${payTarget.id}/pay`, {
        method: 'POST',
        body: JSON.stringify({
          amount: payAmount,
          paymentMethod: payMethod,
          idempotencyKey: `pos-pay-${payTarget.id}-${Date.now()}`,
        }),
      });
      toast.success(`Payment applied to ${payTarget.order_number}`);
      setPayTarget(null);
      refetchOrders();
      refetchTables();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Payment failed');
    }
  };

  const splitFirstItem = async (order: OrderRow) => {
    if (order.items.length < 2) {
      toast.error('Need at least 2 line items to split bill');
      return;
    }
    try {
      await apiRequest(`/orders/${order.id}/split`, {
        method: 'POST',
        body: JSON.stringify({ itemIds: [order.items[0].id] }),
      });
      toast.success(`Split item into separate bill from ${order.order_number}`);
      refetchOrders();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Split failed');
    }
  };

  const activeOrders = orders.filter((o) => o.payment_status !== 'paid' && o.status !== 'merged' && o.status !== 'cancelled');

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-[10px] uppercase tracking-[0.26em] text-[#C4A16A]">Point of Sale</p>
          <h1 className="font-serif text-4xl text-[#292522]">Restaurant POS Terminal</h1>
        </div>
        <Button variant="outline" onClick={() => window.print()}>
          <Printer className="w-4 h-4" /> Print Shift Summary
        </Button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Menu Catalog */}
        <div className="lg:col-span-7 space-y-4">
          <div className="bg-white border border-[#E8DFD1] p-4 space-y-3">
            <div className="relative">
              <Search className="w-4 h-4 text-[#8D8983] absolute left-3 top-3" />
              <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search menu items..." className="pl-9" />
            </div>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setCategorySlug('all')}
                className={`px-3 py-1 text-[10px] uppercase tracking-wider border ${
                  categorySlug === 'all' ? 'bg-[#292522] text-white border-[#292522]' : 'border-[#E8DFD1]'
                }`}
              >
                All
              </button>
              {(menu?.categories || []).map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setCategorySlug(c.slug)}
                  className={`px-3 py-1 text-[10px] uppercase tracking-wider border ${
                    categorySlug === c.slug ? 'bg-[#292522] text-white border-[#292522]' : 'border-[#E8DFD1]'
                  }`}
                >
                  {c.name}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 max-h-[620px] overflow-y-auto pr-1">
            {filteredItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => addItem(item)}
                className="text-left bg-white border border-[#E8DFD1] hover:border-[#C4A16A] p-3 space-y-1.5 transition-colors flex flex-col justify-between"
              >
                <div>
                  <span className="text-[9px] uppercase tracking-wider text-[#C4A16A]">{item.category_name}</span>
                  <p className="font-serif text-base text-[#292522] leading-snug">{item.name}</p>
                </div>
                <p className="text-xs font-semibold text-[#514238] pt-1">{formatCurrency(item.price)}</p>
              </button>
            ))}
          </div>
        </div>

        {/* Cart & Checkout */}
        <div className="lg:col-span-5 space-y-6">
          <div className="bg-white border border-[#C4A16A]/50 p-5 space-y-4 shadow-luxury">
            <h2 className="font-serif text-2xl">Current Ticket</h2>

            <div className="grid grid-cols-4 gap-1.5">
              {(['dine_in', 'takeaway', 'delivery', 'room_service'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setOrderType(t)}
                  className={`py-2 text-[9px] uppercase tracking-wider border ${
                    orderType === t ? 'bg-[#292522] text-white border-[#292522]' : 'border-[#E8DFD1]'
                  }`}
                >
                  {t.replace('_', ' ')}
                </button>
              ))}
            </div>

            {orderType === 'dine_in' && (
              <div>
                <Label>Select Table</Label>
                <select value={tableId || tables[0]?.id || ''} onChange={(e) => setTableId(e.target.value)} className="w-full h-9 border border-[#E8DFD1] bg-white px-2 text-xs mt-1">
                  {tables.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.table_number} ({t.restaurant_name}) — {t.status}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="grid grid-cols-2 gap-2">
              <div>
                <Label>Link In-House Folio (Optional)</Label>
                <select value={reservationId} onChange={(e) => setReservationId(e.target.value)} className="w-full h-9 border border-[#E8DFD1] bg-white px-2 text-xs mt-1">
                  <option value="">Direct Settlement</option>
                  {inHouse.map((r) => (
                    <option key={r.id} value={r.id}>
                      Rm {r.rooms[0]?.room_number} — {r.guest_name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <Label>Priority</Label>
                <select value={priority} onChange={(e) => setPriority(e.target.value as typeof priority)} className="w-full h-9 border border-[#E8DFD1] bg-white px-2 text-xs mt-1">
                  <option value="normal">Normal</option>
                  <option value="high">High</option>
                  <option value="rush">Rush (VIP)</option>
                </select>
              </div>
            </div>

            {reservationId && (
              <label className="flex items-center gap-2 text-xs cursor-pointer">
                <input type="checkbox" checked={chargeToFolio} onChange={(e) => setChargeToFolio(e.target.checked)} className="accent-[#C4A16A]" />
                <span>Post charge directly to Guest Room Folio</span>
              </label>
            )}

            <div className="space-y-2 max-h-52 overflow-y-auto border-y border-[#E8DFD1] py-3">
              {cart.length === 0 ? (
                <p className="text-xs text-[#8D8983] text-center py-4">Tap dishes on the left to build ticket.</p>
              ) : (
                cart.map((c) => (
                  <div key={c.id} className="space-y-1 text-xs border-b border-[#E8DFD1]/50 pb-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium flex-1">{c.name}</span>
                      <div className="flex items-center gap-1">
                        <button type="button" onClick={() => setCart((p) => p.map((x) => x.id === c.id ? { ...x, qty: Math.max(1, x.qty - 1) } : x))} className="p-1 border"><Minus className="w-3 h-3" /></button>
                        <span className="w-5 text-center">{c.qty}</span>
                        <button type="button" onClick={() => setCart((p) => p.map((x) => x.id === c.id ? { ...x, qty: x.qty + 1 } : x))} className="p-1 border"><Plus className="w-3 h-3" /></button>
                        <button type="button" onClick={() => setCart((p) => p.filter((x) => x.id !== c.id))} className="p-1 text-rose-700"><Trash2 className="w-3 h-3" /></button>
                      </div>
                      <span className="w-16 text-right font-semibold">{formatCurrency(c.price * c.qty)}</span>
                    </div>
                    <input
                      placeholder="Kitchen note (no nuts, medium rare...)"
                      value={c.notes}
                      onChange={(e) => setCart((p) => p.map((x) => x.id === c.id ? { ...x, notes: e.target.value } : x))}
                      className="w-full text-[11px] bg-[#F6F2EB] px-2 py-1 border border-[#E8DFD1]"
                    />
                  </div>
                ))
              )}
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <Label>Discount %</Label>
                <Input type="number" min={0} max={50} value={discountPercent} onChange={(e) => setDiscountPercent(Number(e.target.value))} className="mt-1 h-8 text-xs" />
              </div>
              <div>
                <Label>Ticket Notes</Label>
                <Input value={orderNotes} onChange={(e) => setOrderNotes(e.target.value)} className="mt-1 h-8 text-xs" placeholder="Course timing..." />
              </div>
            </div>

            <div className="text-xs space-y-1">
              <div className="flex justify-between"><span>Subtotal</span><span>{formatCurrency(subtotal)}</span></div>
              <div className="flex justify-between text-[#8D8983]"><span>Dining Tax (8%)</span><span>{formatCurrency(taxAmt)}</span></div>
              <div className="flex justify-between font-bold text-sm pt-1 border-t border-[#E8DFD1]"><span>Total</span><span>{formatCurrency(totalAmt)}</span></div>
            </div>

            <Button className="w-full" disabled={cart.length === 0} onClick={sendToKitchen}>
              <Send className="w-4 h-4" /> Send Order to Kitchen
            </Button>
          </div>

          {/* Open Bills */}
          <div className="bg-white border border-[#E8DFD1] p-5 space-y-3">
            <h3 className="font-serif text-xl">Open POS Tickets ({activeOrders.length})</h3>
            <div className="space-y-2 max-h-64 overflow-y-auto">
              {activeOrders.map((ord) => {
                const rem = Math.max(0, Number(ord.total_amount) - Number(ord.paid_amount));
                return (
                  <div key={ord.id} className="border border-[#E8DFD1] p-3 text-xs flex items-center justify-between gap-2">
                    <div>
                      <p className="font-semibold">{ord.order_number} ({ord.table_number || (ord.room_number ? `Rm ${ord.room_number}` : ord.order_type)})</p>
                      <p className="text-[#8D8983]">Total {formatCurrency(ord.total_amount)} • Due {formatCurrency(rem)} • {ord.status}</p>
                    </div>
                    <div className="flex gap-1.5">
                      <Button size="sm" variant="outline" onClick={() => splitFirstItem(ord)} title="Split first item">
                        <Split className="w-3 h-3" />
                      </Button>
                      <Button
                        size="sm"
                        onClick={() => {
                          setPayTarget(ord);
                          setPayAmount(rem);
                        }}
                      >
                        <CreditCard className="w-3 h-3" /> Pay
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      <Dialog open={Boolean(payTarget)} onOpenChange={(o) => !o && setPayTarget(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Settle Order {payTarget?.order_number}</DialogTitle></DialogHeader>
          {payTarget && (
            <form onSubmit={settleOrderPayment} className="space-y-4">
              <div>
                <Label>Payment Amount ($ — partial payments supported)</Label>
                <Input type="number" step="0.01" min="0.01" required value={payAmount} onChange={(e) => setPayAmount(Number(e.target.value))} className="mt-1" />
              </div>
              <div>
                <Label>Method</Label>
                <select value={payMethod} onChange={(e) => setPayMethod(e.target.value as typeof payMethod)} className="w-full h-10 border border-[#E8DFD1] bg-white px-3 text-sm mt-1">
                  <option value="credit_card">Credit Card</option>
                  <option value="debit_card">Debit Card</option>
                  <option value="cash">Cash</option>
                </select>
              </div>
              <Button type="submit" className="w-full">Confirm Payment &amp; Print Receipt</Button>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

export function FoodMenuAdminPage() {
  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState('all');
  const [addOpen, setAddOpen] = useState(false);
  const [editItem, setEditItem] = useState<FoodItem | null>(null);
  const [editForm, setEditForm] = useState({ name: '', categoryId: '', price: 32, preparationMinutes: 20, description: '' });
  const [form, setForm] = useState({ name: '', restaurantId: '', categoryId: '', price: 32, preparationMinutes: 20, description: '' });

  const { data: menu, refetch } = useQuery({
    queryKey: ['admin-menu-full'],
    queryFn: () => apiRequest<MenuPayload>('/menu?includeUnavailable=true'),
  });
  const { data: venues = [] } = useQuery({
    queryKey: ['admin-venues'],
    queryFn: () => apiRequest<Array<{ id: string; name: string }>>('/restaurants'),
  });

  const toggleAvail = async (item: FoodItem) => {
    await apiRequest(`/menu/${item.id}`, {
      method: 'PUT',
      body: JSON.stringify({ isAvailable: !item.is_available }),
    });
    toast.success(`${item.name} ${!item.is_available ? 'enabled' : 'disabled'}`);
    refetch();
  };

  const openEditItem = (item: FoodItem) => {
    setEditItem(item);
    setEditForm({
      name: item.name,
      categoryId: menu?.categories.find((c) => c.slug === item.category_slug)?.id || menu?.categories[0]?.id || '',
      price: Number(item.price),
      preparationMinutes: item.preparation_minutes,
      description: item.description || '',
    });
  };

  const updateItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editItem) return;
    try {
      await apiRequest(`/menu/${editItem.id}`, {
        method: 'PUT',
        body: JSON.stringify(editForm),
      });
      toast.success(`${editForm.name} updated`);
      setEditItem(null);
      refetch();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to update dish');
    }
  };

  const deleteItem = async (item: FoodItem) => {
    if (!window.confirm(`Remove "${item.name}" from menu?`)) return;
    try {
      await apiRequest(`/menu/${item.id}`, { method: 'DELETE' });
      toast.success(`${item.name} removed`);
      refetch();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to delete dish');
    }
  };

  const createItem = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/menu', {
        method: 'POST',
        body: JSON.stringify({
          ...form,
          restaurantId: form.restaurantId || venues[0]?.id,
          categoryId: form.categoryId || menu?.categories[0]?.id,
        }),
      });
      toast.success('Dish added to menu');
      setAddOpen(false);
      setForm({ name: '', restaurantId: '', categoryId: '', price: 32, preparationMinutes: 20, description: '' });
      refetch();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to add dish');
    }
  };

  const items = (menu?.items || []).filter((i) => {
    const matchSearch = !search || i.name.toLowerCase().includes(search.toLowerCase());
    const matchCat = catFilter === 'all' || i.category_slug === catFilter;
    return matchSearch && matchCat;
  });

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <p className="text-[10px] uppercase tracking-[0.26em] text-[#C4A16A]">Culinary Catalog</p>
          <h1 className="font-serif text-4xl text-[#292522]">Food Menu ({items.length} Items)</h1>
        </div>
        <Button onClick={() => setAddOpen(true)}><Plus className="w-4 h-4" /> Add Menu Item</Button>
      </div>
      <div className="flex flex-wrap gap-3 items-center">
        <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search dishes..." className="max-w-sm bg-white" />
        <select value={catFilter} onChange={(e) => setCatFilter(e.target.value)} className="h-10 border border-[#E8DFD1] bg-white px-3 text-xs">
          <option value="all">All Categories</option>
          {(menu?.categories || []).map((c) => <option key={c.id} value={c.slug}>{c.name}</option>)}
        </select>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {items.map((item) => (
          <div key={item.id} className="bg-white border border-[#E8DFD1] p-4 flex flex-col justify-between gap-3">
            <div className="flex justify-between items-start gap-3">
              <div className="space-y-1">
                <span className="text-[10px] uppercase tracking-wider text-[#C4A16A]">{item.category_name}</span>
                <h3 className="font-serif text-xl text-[#292522]">{item.name}</h3>
                <p className="text-xs font-semibold text-[#514238]">{formatCurrency(item.price)} • {item.preparation_minutes} mins</p>
              </div>
              <button
                type="button"
                onClick={() => toggleAvail(item)}
                className={`px-2.5 py-1 text-[10px] uppercase tracking-wider border ${
                  item.is_available ? 'bg-emerald-50 text-emerald-800 border-emerald-200' : 'bg-rose-50 text-rose-800 border-rose-200'
                }`}
              >
                {item.is_available ? 'Available' : '86’d'}
              </button>
            </div>
            <div className="flex gap-2 pt-2 border-t border-[#E8DFD1]">
              <Button size="sm" variant="outline" className="flex-1 h-7 text-[10px]" onClick={() => openEditItem(item)}>Edit</Button>
              <Button size="sm" variant="ghost" className="h-7 text-[10px] text-rose-700" onClick={() => deleteItem(item)}>Delete</Button>
            </div>
          </div>
        ))}
      </div>

      <Dialog open={Boolean(editItem)} onOpenChange={(o) => !o && setEditItem(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Edit Menu Item</DialogTitle></DialogHeader>
          <form onSubmit={updateItem} className="space-y-4">
            <div><Label>Dish Name</Label><Input required value={editForm.name} onChange={(e) => setEditForm({ ...editForm, name: e.target.value })} className="mt-1" /></div>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <Label>Category</Label>
                <select value={editForm.categoryId} onChange={(e) => setEditForm({ ...editForm, categoryId: e.target.value })} className="w-full h-10 border border-[#E8DFD1] bg-white px-2 text-xs mt-1">
                  {(menu?.categories || []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </div>
              <div><Label>Price ($)</Label><Input type="number" step="0.5" required value={editForm.price} onChange={(e) => setEditForm({ ...editForm, price: Number(e.target.value) })} className="mt-1" /></div>
              <div><Label>Prep (min)</Label><Input type="number" required value={editForm.preparationMinutes} onChange={(e) => setEditForm({ ...editForm, preparationMinutes: Number(e.target.value) })} className="mt-1" /></div>
            </div>
            <div><Label>Description</Label><Input value={editForm.description} onChange={(e) => setEditForm({ ...editForm, description: e.target.value })} className="mt-1" /></div>
            <Button type="submit" className="w-full">Save Changes</Button>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Add Menu Item</DialogTitle></DialogHeader>
          <form onSubmit={createItem} className="space-y-4">
            <div><Label>Dish Name</Label><Input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="mt-1" /></div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Category</Label>
                <select value={form.categoryId || menu?.categories[0]?.id || ''} onChange={(e) => setForm({ ...form, categoryId: e.target.value })} className="w-full h-10 border border-[#E8DFD1] bg-white px-2 text-xs mt-1">
                  {(menu?.categories || []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </div>
              <div>
                <Label>Price ($)</Label>
                <Input type="number" step="0.5" required value={form.price} onChange={(e) => setForm({ ...form, price: Number(e.target.value) })} className="mt-1" />
              </div>
            </div>
            <div><Label>Description</Label><Input value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className="mt-1" /></div>
            <Button type="submit" className="w-full">Save Menu Item</Button>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export function RestaurantTablesPage() {
  const { data: tables = [], refetch } = useQuery({
    queryKey: ['admin-tables'],
    queryFn: () => apiRequest<TableRow[]>('/tables'),
  });

  const updateTable = async (id: string, status: string) => {
    await apiRequest(`/tables/${id}`, { method: 'PATCH', body: JSON.stringify({ status }) });
    toast.success(`Table status changed to ${status}`);
    refetch();
  };

  return (
    <div className="space-y-6">
      <div>
        <p className="text-[10px] uppercase tracking-[0.26em] text-[#C4A16A]">Floor Management</p>
        <h1 className="font-serif text-4xl text-[#292522]">Restaurant Tables ({tables.length})</h1>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
        {tables.map((t) => (
          <div key={t.id} className="bg-white border border-[#E8DFD1] p-4 space-y-2.5">
            <div className="flex justify-between items-center">
              <span className="font-serif text-2xl text-[#292522]">{t.table_number}</span>
              <Badge variant={t.status === 'available' ? 'success' : t.status === 'occupied' ? 'dark' : 'gold'}>
                {t.status.replace('_', ' ')}
              </Badge>
            </div>
            <p className="text-[11px] text-[#8D8983]">{t.restaurant_name} • Seats {t.capacity}</p>
            <select
              value={t.status}
              onChange={(e) => updateTable(t.id, e.target.value)}
              className="w-full h-8 border border-[#E8DFD1] bg-[#F6F2EB] text-xs px-2"
            >
              <option value="available">Available</option>
              <option value="reserved">Reserved</option>
              <option value="occupied">Occupied</option>
              <option value="waiting_for_payment">Waiting Payment</option>
              <option value="cleaning">Cleaning</option>
            </select>
          </div>
        ))}
      </div>
    </div>
  );
}

export function RestaurantOverviewPage() {
  const { data: venues = [] } = useQuery({
    queryKey: ['admin-venues'],
    queryFn: () => apiRequest<Array<{ id: string; name: string; cuisine_type: string; opening_hours: string; capacity: number; location: string }>>('/restaurants'),
  });
  const { data: orders = [] } = useQuery({
    queryKey: ['admin-orders'],
    queryFn: () => apiRequest<OrderRow[]>('/orders'),
  });

  return (
    <div className="space-y-6">
      <div>
        <p className="text-[10px] uppercase tracking-[0.26em] text-[#C4A16A]">F&amp;B Operations</p>
        <h1 className="font-serif text-4xl text-[#292522]">Restaurants &amp; Live Orders</h1>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {venues.map((v) => (
          <div key={v.id} className="bg-white border border-[#E8DFD1] p-6 space-y-2">
            <p className="text-[10px] uppercase tracking-[0.2em] text-[#C4A16A]">{v.cuisine_type}</p>
            <h2 className="font-serif text-2xl">{v.name}</h2>
            <p className="text-xs text-[#514238]">{v.opening_hours} • {v.location} • Capacity {v.capacity}</p>
          </div>
        ))}
      </div>
      <div className="bg-white border border-[#E8DFD1] p-6 space-y-3">
        <h2 className="font-serif text-2xl flex items-center gap-2"><Utensils className="w-5 h-5 text-[#C4A16A]" /> Recent Restaurant Orders</h2>
        {orders.slice(0, 12).map((o) => (
          <div key={o.id} className="flex justify-between items-center border-b border-[#E8DFD1] pb-2.5 text-xs">
            <span><strong>{o.order_number}</strong> • {o.order_type} • {o.table_number || (o.room_number ? `Rm ${o.room_number}` : 'Direct')}</span>
            <div className="flex items-center gap-3">
              <Badge variant="gold">{o.status}</Badge>
              <span className="font-semibold">{formatCurrency(o.total_amount)}</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function RoomServiceAdminPage() {
  const { data: requests = [], refetch } = useQuery({
    queryKey: ['admin-room-service'],
    queryFn: () =>
      apiRequest<Array<{ id: string; room_number: string; guest_name: string | null; category: string; items_summary: string; priority: string; status: string; charge_amount: string; requested_at: string }>>(
        '/room-service'
      ),
  });
  const { data: rooms = [] } = useQuery({
    queryKey: ['admin-rooms'],
    queryFn: () => apiRequest<Array<{ id: string; room_number: string; status: string }>>('/rooms'),
  });

  const [newOpen, setNewOpen] = useState(false);
  const [form, setForm] = useState({ roomId: '', category: 'food_beverage', itemsSummary: '', priority: 'normal', chargeAmount: 0 });

  useRealtimeSubscription([{ channel: 'room_service_requests', queryKeys: [['admin-room-service']] }]);

  const updateStatus = async (id: string, status: string) => {
    await apiRequest(`/room-service/${id}`, { method: 'PATCH', body: JSON.stringify({ status }) });
    toast.success(`Room service marked ${status}`);
    refetch();
  };

  const createReq = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/room-service', {
        method: 'POST',
        body: JSON.stringify({ ...form, roomId: form.roomId || rooms[0]?.id }),
      });
      toast.success('Room service request created');
      setNewOpen(false);
      refetch();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to create request');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <p className="text-[10px] uppercase tracking-[0.26em] text-[#C4A16A]">In-Suite Hospitality</p>
          <h1 className="font-serif text-4xl text-[#292522]">Room Service Queue</h1>
        </div>
        <Button onClick={() => setNewOpen(true)}><Bell className="w-4 h-4" /> Log Room Request</Button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {requests.map((r) => (
          <div key={r.id} className="bg-white border border-[#E8DFD1] p-5 space-y-3">
            <div className="flex justify-between items-start">
              <div>
                <p className="font-serif text-2xl text-[#292522]">Room {r.room_number}</p>
                <p className="text-[11px] uppercase tracking-wider text-[#C4A16A]">{r.category.replace('_', ' ')} • {r.priority}</p>
              </div>
              <Badge variant={r.status === 'completed' ? 'success' : 'gold'}>{r.status}</Badge>
            </div>
            <p className="text-xs text-[#514238]">{r.items_summary}</p>
            <div className="flex items-center justify-between pt-2 border-t border-[#E8DFD1] text-xs">
              <span className="text-[#8D8983]">{formatDate(r.requested_at)} • {formatCurrency(r.charge_amount)}</span>
              <select
                value={r.status}
                onChange={(e) => updateStatus(r.id, e.target.value)}
                className="h-8 border border-[#E8DFD1] bg-[#F6F2EB] px-2 text-xs"
              >
                <option value="pending">Pending</option>
                <option value="assigned">Assigned</option>
                <option value="in_progress">In Progress</option>
                <option value="completed">Completed</option>
              </select>
            </div>
          </div>
        ))}
      </div>

      <Dialog open={newOpen} onOpenChange={setNewOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Create Room Service Request</DialogTitle></DialogHeader>
          <form onSubmit={createReq} className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Room</Label>
                <select value={form.roomId || rooms[0]?.id || ''} onChange={(e) => setForm({ ...form, roomId: e.target.value })} className="w-full h-10 border border-[#E8DFD1] bg-white px-2 text-sm mt-1">
                  {rooms.map((rm) => <option key={rm.id} value={rm.id}>Room {rm.room_number} ({rm.status})</option>)}
                </select>
              </div>
              <div>
                <Label>Category</Label>
                <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} className="w-full h-10 border border-[#E8DFD1] bg-white px-2 text-sm mt-1">
                  <option value="food_beverage">Food &amp; Beverages</option>
                  <option value="towels_toiletries">Towels &amp; Toiletries</option>
                  <option value="cleaning">Cleaning</option>
                  <option value="laundry">Laundry</option>
                  <option value="maintenance">Maintenance</option>
                </select>
              </div>
            </div>
            <div><Label>Details</Label><Input required value={form.itemsSummary} onChange={(e) => setForm({ ...form, itemsSummary: e.target.value })} className="mt-1" /></div>
            <div><Label>Charge ($)</Label><Input type="number" min={0} value={form.chargeAmount} onChange={(e) => setForm({ ...form, chargeAmount: Number(e.target.value) })} className="mt-1" /></div>
            <Button type="submit" className="w-full">Dispatch Request</Button>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
