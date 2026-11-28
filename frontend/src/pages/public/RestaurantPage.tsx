import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { CalendarClock, Clock, Plus, Minus, ShoppingBag, Utensils, Search } from 'lucide-react';
import { toast } from 'sonner';
import { apiRequest } from '@/services/api';
import { formatCurrency } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input, Label } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';

interface MenuData {
  categories: Array<{ id: string; name: string; slug: string }>;
  items: Array<{
    id: string;
    name: string;
    description: string;
    price: string;
    image_url: string;
    category_slug: string;
    category_name: string;
    restaurant_id: string;
    restaurant_name: string;
    preparation_minutes: number;
    dietary_tags: string[];
    is_special: boolean;
  }>;
}

interface RestaurantVenue {
  id: string;
  name: string;
  cuisine_type: string;
  description: string;
  opening_hours: string;
  location: string;
  image_url: string;
}

export function RestaurantPage() {
  const [activeCategory, setActiveCategory] = useState('all');
  const [search, setSearch] = useState('');
  const [cart, setCart] = useState<Array<{ id: string; name: string; price: number; qty: number }>>([]);
  const [orderType, setOrderType] = useState<'takeaway' | 'delivery'>('takeaway');
  const [deliveryNotes, setDeliveryNotes] = useState('');
  const [placingOrder, setPlacingOrder] = useState(false);

  const [reserveOpen, setReserveOpen] = useState(false);
  const [reserveForm, setReserveForm] = useState({
    restaurantId: '',
    guestName: '',
    guestEmail: '',
    partySize: 2,
    dateTime: new Date(Date.now() + 86400000).toISOString().slice(0, 16),
    notes: '',
  });

  const { data: venues = [] } = useQuery({
    queryKey: ['public-restaurants'],
    queryFn: () => apiRequest<RestaurantVenue[]>('/restaurants'),
  });

  const { data: menu, isLoading: menuLoading, isError: menuError, refetch: refetchMenu } = useQuery({
    queryKey: ['public-menu'],
    queryFn: () => apiRequest<MenuData>('/menu'),
  });

  const filteredItems = (menu?.items || []).filter((item) => {
    if (activeCategory !== 'all' && item.category_slug !== activeCategory) return false;
    if (search && !item.name.toLowerCase().includes(search.toLowerCase()) && !item.description.toLowerCase().includes(search.toLowerCase())) {
      return false;
    }
    return true;
  });

  const addToCart = (item: { id: string; name: string; price: string }) => {
    setCart((prev) => {
      const idx = prev.findIndex((c) => c.id === item.id);
      if (idx >= 0) {
        return prev.map((c, i) => (i === idx ? { ...c, qty: c.qty + 1 } : c));
      }
      return [...prev, { id: item.id, name: item.name, price: Number(item.price), qty: 1 }];
    });
    toast.success(`Added ${item.name} to order`);
  };

  const updateQty = (id: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((c) => (c.id === id ? { ...c, qty: c.qty + delta } : c))
        .filter((c) => c.qty > 0)
    );
  };

  const cartSubtotal = cart.reduce((s, c) => s + c.price * c.qty, 0);

  const submitOnlineOrder = async () => {
    if (cart.length === 0) return;
    setPlacingOrder(true);
    try {
      const res = await apiRequest<{ order: { order_number: string; total_amount: string } }>('/orders', {
        method: 'POST',
        body: JSON.stringify({
          restaurantId: venues[0]?.id,
          orderType,
          notes: deliveryNotes || `Online ${orderType} order`,
          items: cart.map((c) => ({ foodItemId: c.id, quantity: c.qty })),
        }),
      });
      toast.success(`Order ${res.order.order_number} sent to our kitchen!`);
      setCart([]);
      setDeliveryNotes('');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to place order');
    } finally {
      setPlacingOrder(false);
    }
  };

  const submitReservation = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiRequest<{ assignedTable: string }>('/tables/reserve', {
        method: 'POST',
        body: JSON.stringify({
          ...reserveForm,
          restaurantId: reserveForm.restaurantId || venues[0]?.id,
        }),
      });
      toast.success(`Table reservation confirmed (${res.assignedTable})`);
      setReserveOpen(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to reserve table');
    }
  };

  return (
    <div className="bg-[#F6F2EB] min-h-screen pb-20">
      <section className="relative h-[48vh] min-h-[360px] bg-[#292522] flex items-center text-white overflow-hidden">
        <img src="/images/restaurant-interior.jpg" alt="L'Horizon Dining" className="absolute inset-0 w-full h-full object-cover opacity-55" />
        <div className="relative z-10 max-w-7xl mx-auto px-6 sm:px-8 w-full flex flex-col md:flex-row md:items-end justify-between gap-6">
          <div className="space-y-3 max-w-2xl">
            <p className="text-[11px] uppercase tracking-[0.3em] text-[#C4A16A]">Culinary Ateliers</p>
            <h1 className="font-serif text-5xl sm:text-6xl">L&apos;Horizon &amp; Brass Courtyard</h1>
            <p className="text-sm text-[#E8DFD1]/90">
              Sixty curated preparations spanning Continental tasting courses, Royal Pakistani handis, and wood-fired charcoal grill.
            </p>
          </div>
          <Button
            size="lg"
            onClick={() => {
              setReserveForm((f) => ({ ...f, restaurantId: venues[0]?.id || '' }));
              setReserveOpen(true);
            }}
          >
            <CalendarClock className="w-4 h-4" /> Reserve a Table
          </Button>
        </div>
      </section>

      {/* Venues Strip */}
      <div className="max-w-7xl mx-auto px-6 sm:px-8 py-12 grid grid-cols-1 md:grid-cols-2 gap-6">
        {venues.map((v) => (
          <div key={v.id} className="bg-white border border-[#E8DFD1] grid grid-cols-1 sm:grid-cols-12 overflow-hidden">
            <img src={v.image_url || '/images/restaurant-interior.jpg'} alt={v.name} className="sm:col-span-5 w-full h-48 sm:h-full object-cover" />
            <div className="sm:col-span-7 p-6 space-y-2">
              <p className="text-[10px] uppercase tracking-[0.2em] text-[#C4A16A]">{v.cuisine_type}</p>
              <h2 className="font-serif text-2xl text-[#292522]">{v.name}</h2>
              <p className="text-xs text-[#8D8983] leading-relaxed">{v.description}</p>
              <p className="text-xs text-[#514238] flex items-center gap-1.5 pt-2">
                <Clock className="w-3.5 h-3.5 text-[#C4A16A]" /> {v.opening_hours} • {v.location}
              </p>
            </div>
          </div>
        ))}
      </div>

      {/* Menu + Online Order Cart */}
      <div className="max-w-7xl mx-auto px-6 sm:px-8 grid grid-cols-1 lg:grid-cols-12 gap-8">
        <div className="lg:col-span-8 space-y-6">
          <div className="bg-white border border-[#E8DFD1] p-4 space-y-4">
            <div className="relative">
              <Search className="w-4 h-4 text-[#8D8983] absolute left-3 top-3" />
              <Input
                placeholder="Search dishes, ingredients, biryani, wagyu..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-9"
              />
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setActiveCategory('all')}
                className={`px-3 py-1.5 text-[10px] uppercase tracking-[0.15em] border ${
                  activeCategory === 'all' ? 'bg-[#292522] text-white border-[#292522]' : 'bg-[#F6F2EB] text-[#514238] border-[#E8DFD1]'
                }`}
              >
                All ({menu?.items.length || 0})
              </button>
              {(menu?.categories || []).map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setActiveCategory(c.slug)}
                  className={`px-3 py-1.5 text-[10px] uppercase tracking-[0.15em] border ${
                    activeCategory === c.slug ? 'bg-[#292522] text-white border-[#292522]' : 'bg-[#F6F2EB] text-[#514238] border-[#E8DFD1]'
                  }`}
                >
                  {c.name}
                </button>
              ))}
            </div>
          </div>

          {menuLoading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              {[1, 2, 3, 4].map((i) => (
                <Skeleton key={i} className="h-72 w-full" />
              ))}
            </div>
          ) : menuError ? (
            <div className="bg-white border border-rose-200 p-8 text-center space-y-3">
              <p className="font-serif text-2xl text-[#292522]">Culinary Menu Temporarily Unavailable</p>
              <p className="text-xs text-[#8D8983]">Please ensure the API server is running and try again.</p>
              <Button variant="outline" size="sm" onClick={() => refetchMenu()}>Retry Loading Menu</Button>
            </div>
          ) : filteredItems.length === 0 ? (
            <div className="bg-white border border-[#E8DFD1] p-10 text-center space-y-2">
              <p className="font-serif text-2xl text-[#292522]">No Dishes Match Your Filter</p>
              <p className="text-xs text-[#8D8983]">Try clearing your search or choosing another culinary category.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              {filteredItems.map((item) => (
                <div key={item.id} className="bg-white border border-[#E8DFD1] flex flex-col overflow-hidden">
                  <img src={item.image_url || '/images/dish-continental.jpg'} alt={item.name} className="w-full h-44 object-cover" />
                  <div className="p-5 flex-1 flex flex-col justify-between space-y-3">
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-[10px] uppercase tracking-[0.15em] text-[#C4A16A]">{item.category_name}</span>
                        <span className="font-serif text-xl text-[#292522]">{formatCurrency(item.price)}</span>
                      </div>
                      <h3 className="font-serif text-xl text-[#292522] mt-1">{item.name}</h3>
                      <p className="text-xs text-[#8D8983] mt-1 line-clamp-2">{item.description}</p>
                    </div>
                    <div className="flex items-center justify-between pt-3 border-t border-[#E8DFD1]">
                      <span className="text-[10px] uppercase tracking-wider text-[#8D8983]">
                        <Utensils className="w-3 h-3 inline mr-1 text-[#C4A16A]" /> {item.preparation_minutes}m
                      </span>
                      <Button size="sm" variant="outline" onClick={() => addToCart(item)}>
                        <Plus className="w-3.5 h-3.5" /> Add
                      </Button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Online Ordering Bag */}
        <div className="lg:col-span-4">
          <div className="bg-white border border-[#C4A16A]/50 p-6 sticky top-24 space-y-5 shadow-luxury">
            <div className="flex items-center justify-between border-b border-[#E8DFD1] pb-3">
              <h3 className="font-serif text-2xl flex items-center gap-2">
                <ShoppingBag className="w-5 h-5 text-[#C4A16A]" /> Culinary Order
              </h3>
              <span className="text-xs text-[#8D8983]">{cart.reduce((s, c) => s + c.qty, 0)} items</span>
            </div>

            <div className="grid grid-cols-2 gap-2">
              {(['takeaway', 'delivery'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setOrderType(t)}
                  className={`py-2 text-[10px] uppercase tracking-[0.16em] border ${
                    orderType === t ? 'bg-[#292522] text-white border-[#292522]' : 'border-[#E8DFD1] text-[#514238]'
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>

            {cart.length === 0 ? (
              <p className="text-xs text-[#8D8983] py-6 text-center">Select dishes from the menu to submit an online kitchen order.</p>
            ) : (
              <div className="space-y-3 max-h-72 overflow-y-auto">
                {cart.map((c) => (
                  <div key={c.id} className="flex items-center justify-between gap-2 text-xs border-b border-[#E8DFD1]/60 pb-2">
                    <div className="flex-1">
                      <p className="font-medium text-[#292522]">{c.name}</p>
                      <p className="text-[#8D8983]">{formatCurrency(c.price)} each</p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button type="button" onClick={() => updateQty(c.id, -1)} className="p-1 border border-[#E8DFD1]">
                        <Minus className="w-3 h-3" />
                      </button>
                      <span className="w-5 text-center">{c.qty}</span>
                      <button type="button" onClick={() => updateQty(c.id, 1)} className="p-1 border border-[#E8DFD1]">
                        <Plus className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div>
              <Label>Guest Name / Delivery Notes</Label>
              <Input
                placeholder="Guest name, phone or suite..."
                value={deliveryNotes}
                onChange={(e) => setDeliveryNotes(e.target.value)}
                className="mt-1"
              />
            </div>

            <div className="border-t border-[#E8DFD1] pt-3 space-y-1 text-xs">
              <div className="flex justify-between"><span>Subtotal</span><span>{formatCurrency(cartSubtotal)}</span></div>
              <div className="flex justify-between text-[#8D8983]"><span>Dining Tax (8%)</span><span>{formatCurrency(cartSubtotal * 0.08)}</span></div>
              <div className="flex justify-between font-semibold text-sm pt-1">
                <span>Estimated Total</span><span>{formatCurrency(cartSubtotal * 1.08)}</span>
              </div>
            </div>

            <Button className="w-full" disabled={cart.length === 0 || placingOrder} onClick={submitOnlineOrder}>
              {placingOrder ? 'Sending to Kitchen...' : 'Place Online Order'}
            </Button>
          </div>
        </div>
      </div>

      {/* Table Reservation Dialog */}
      <Dialog open={reserveOpen} onOpenChange={setReserveOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reserve a Dining Table</DialogTitle>
          </DialogHeader>
          <form onSubmit={submitReservation} className="space-y-4">
            <div>
              <Label>Venue</Label>
              <select
                value={reserveForm.restaurantId}
                onChange={(e) => setReserveForm({ ...reserveForm, restaurantId: e.target.value })}
                className="w-full h-10 border border-[#E8DFD1] bg-white px-3 text-sm mt-1"
              >
                {venues.map((v) => (
                  <option key={v.id} value={v.id}>{v.name}</option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <Label>Full Name</Label>
                <Input required value={reserveForm.guestName} onChange={(e) => setReserveForm({ ...reserveForm, guestName: e.target.value })} className="mt-1" />
              </div>
              <div>
                <Label>Email</Label>
                <Input type="email" required value={reserveForm.guestEmail} onChange={(e) => setReserveForm({ ...reserveForm, guestEmail: e.target.value })} className="mt-1" />
              </div>
              <div>
                <Label>Guests</Label>
                <Input type="number" min={1} max={12} value={reserveForm.partySize} onChange={(e) => setReserveForm({ ...reserveForm, partySize: Number(e.target.value) })} className="mt-1" />
              </div>
              <div>
                <Label>Date &amp; Time</Label>
                <Input type="datetime-local" required value={reserveForm.dateTime} onChange={(e) => setReserveForm({ ...reserveForm, dateTime: e.target.value })} className="mt-1" />
              </div>
            </div>
            <div>
              <Label>Dietary / Seating Notes</Label>
              <Input value={reserveForm.notes} onChange={(e) => setReserveForm({ ...reserveForm, notes: e.target.value })} className="mt-1" placeholder="Window alcove, anniversary, allergies..." />
            </div>
            <Button type="submit" className="w-full">Confirm Table Request</Button>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
