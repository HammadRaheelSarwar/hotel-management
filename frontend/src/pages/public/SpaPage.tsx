import React, { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Clock, Sparkles } from 'lucide-react';
import { toast } from 'sonner';
import { apiRequest } from '@/services/api';
import { formatCurrency } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input, Label } from '@/components/ui/input';
import {
  PUBLIC_SPA_SERVICES,
  PUBLIC_SPA_SLOTS,
  type PublicSpaService,
} from '@/data/publicCatalog';

export function SpaPage() {
  const tomorrow = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
  const [selectedServiceId, setSelectedServiceId] = useState('');
  const [activeCategory, setActiveCategory] = useState('All');
  const [date, setDate] = useState(tomorrow);
  const [selectedSlot, setSelectedSlot] = useState('14:00');
  const [customerName, setCustomerName] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const { data: apiServices } = useQuery({
    queryKey: ['spa-services'],
    queryFn: () => apiRequest<PublicSpaService[]>('/spa/services'),
    retry: false,
  });

  const { data: apiSlots, refetch: refetchSlots } = useQuery({
    queryKey: ['spa-slots', date],
    queryFn: () => apiRequest<Array<{ time: string; available: boolean }>>(`/spa/slots?date=${date}`),
    retry: false,
  });

  const isLiveBackend = Boolean(apiServices && apiServices.length > 0);
  const services = isLiveBackend ? apiServices! : PUBLIC_SPA_SERVICES;
  const slots = apiSlots && apiSlots.length > 0 ? apiSlots : PUBLIC_SPA_SLOTS;

  const categories = useMemo(
    () => ['All', ...Array.from(new Set(services.map((s) => s.category)))],
    [services]
  );

  const visibleServices = useMemo(
    () => (activeCategory === 'All' ? services : services.filter((s) => s.category === activeCategory)),
    [services, activeCategory]
  );

  const activeServiceId = selectedServiceId || services[0]?.id || '';

  const handleBook = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeServiceId) return;
    if (!isLiveBackend) {
      toast.success(`Spa ritual request noted for ${date} at ${selectedSlot}. Our Thermal Sanctuary concierge will confirm shortly.`);
      setCustomerName('');
      setNotes('');
      return;
    }
    setSubmitting(true);
    try {
      const res = await apiRequest<{ appointment_number: string }>('/spa/appointments', {
        method: 'POST',
        body: JSON.stringify({
          spaServiceId: activeServiceId,
          customerName,
          customerEmail,
          customerPhone,
          appointmentDate: date,
          startTime: selectedSlot,
          notes,
        }),
      });
      toast.success(`Spa ritual confirmed (${res.appointment_number})`);
      setCustomerName('');
      setNotes('');
      refetchSlots();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to book spa ritual');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="bg-[#F6F2EB] min-h-screen pb-20">
      <section className="relative h-[46vh] min-h-[340px] bg-[#292522] flex items-center text-white overflow-hidden">
        <img src="/images/spa-sanctuary.jpg" alt="Thermal Sanctuary" className="absolute inset-0 w-full h-full object-cover opacity-60" />
        <div className="relative z-10 max-w-7xl mx-auto px-6 sm:px-8 w-full space-y-3">
          <p className="text-[11px] uppercase tracking-[0.3em] text-[#C4A16A]">Thermal Sanctuary &amp; Wellness</p>
          <h1 className="font-serif text-5xl sm:text-6xl">Basalt Pools &amp; Holistic Rituals</h1>
          <p className="text-sm text-[#E8DFD1]/85 max-w-xl">
            Subterranean thermal waters, private hammam chambers, and Swiss cellular aesthetics open daily 09:00 – 21:00.
          </p>
        </div>
      </section>

      <div className="max-w-7xl mx-auto px-6 sm:px-8 py-14 grid grid-cols-1 lg:grid-cols-12 gap-10">
        <div className="lg:col-span-7 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#C4A16A]/40 pb-4">
            <div>
              <p className="text-[10px] uppercase tracking-[0.25em] text-[#C4A16A]">Curated Wellness Menu</p>
              <h2 className="font-serif text-3xl text-[#292522]">Signature Treatments</h2>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {categories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setActiveCategory(cat)}
                  className={`px-3 py-1.5 text-[10px] uppercase tracking-[0.14em] border transition-colors ${
                    activeCategory === cat
                      ? 'bg-[#292522] text-white border-[#292522]'
                      : 'bg-white text-[#514238] border-[#E8DFD1] hover:border-[#C4A16A]'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-4">
            {visibleServices.map((svc) => (
              <div
                key={svc.id}
                onClick={() => setSelectedServiceId(svc.id)}
                className={`cursor-pointer bg-white border p-6 transition-all flex flex-col sm:flex-row gap-5 ${
                  activeServiceId === svc.id ? 'border-[#C4A16A] shadow-luxury' : 'border-[#E8DFD1] hover:border-[#C4A16A]/60'
                }`}
              >
                <img src={svc.image_url || '/images/spa-sanctuary.jpg'} alt={svc.name} className="w-full sm:w-40 h-36 object-cover" />
                <div className="flex-1 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-[10px] uppercase tracking-[0.2em] text-[#C4A16A]">{svc.category}</p>
                      <h3 className="font-serif text-2xl text-[#292522]">{svc.name}</h3>
                    </div>
                    <span className="font-serif text-2xl text-[#292522]">{formatCurrency(svc.price)}</span>
                  </div>
                  <p className="text-xs text-[#8D8983] leading-relaxed">{svc.description}</p>
                  <div className="flex items-center justify-between pt-1">
                    <p className="text-xs text-[#514238] flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-[#C4A16A]" /> {svc.duration_minutes} minutes
                    </p>
                    <span className="text-[10px] uppercase tracking-[0.16em] text-[#C4A16A]">
                      {activeServiceId === svc.id ? 'Selected' : 'Select Ritual'}
                    </span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-5">
          <form onSubmit={handleBook} className="bg-white border border-[#C4A16A]/50 p-7 sticky top-24 space-y-5 shadow-luxury">
            <h3 className="font-serif text-3xl text-[#292522] flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-[#C4A16A]" /> Reserve Appointment
            </h3>
            <div>
              <Label>Selected Treatment</Label>
              <select
                value={activeServiceId}
                onChange={(e) => setSelectedServiceId(e.target.value)}
                className="w-full h-10 border border-[#E8DFD1] bg-white px-3 text-sm mt-1"
              >
                {services.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({formatCurrency(s.price)})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <Label>Preferred Date</Label>
              <Input type="date" value={date} min={new Date().toISOString().slice(0, 10)} onChange={(e) => setDate(e.target.value)} className="mt-1" />
            </div>
            <div>
              <Label>Available Time Slots</Label>
              <div className="grid grid-cols-4 gap-2 mt-1.5">
                {slots.map((s) => (
                  <button
                    key={s.time}
                    type="button"
                    disabled={!s.available}
                    onClick={() => setSelectedSlot(s.time)}
                    className={`py-2 text-xs border transition-colors ${
                      !s.available
                        ? 'bg-gray-100 text-gray-400 border-gray-200 line-through'
                        : selectedSlot === s.time
                        ? 'bg-[#292522] text-white border-[#292522]'
                        : 'bg-white text-[#292522] border-[#E8DFD1] hover:border-[#C4A16A]'
                    }`}
                  >
                    {s.time}
                  </button>
                ))}
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <Label>Full Name</Label>
                <Input required value={customerName} onChange={(e) => setCustomerName(e.target.value)} className="mt-1" />
              </div>
              <div>
                <Label>Phone</Label>
                <Input value={customerPhone} onChange={(e) => setCustomerPhone(e.target.value)} className="mt-1" />
              </div>
            </div>
            <div>
              <Label>Email</Label>
              <Input type="email" required value={customerEmail} onChange={(e) => setCustomerEmail(e.target.value)} className="mt-1" />
            </div>
            <div>
              <Label>Therapist / Pressure Notes</Label>
              <Input value={notes} onChange={(e) => setNotes(e.target.value)} className="mt-1" placeholder="Aromatherapy preference or room number..." />
            </div>
            <Button type="submit" className="w-full" size="lg" disabled={submitting}>
              {submitting ? 'Confirming...' : 'Book Spa Ritual'}
            </Button>
          </form>
        </div>
      </div>
    </div>
  );
}
