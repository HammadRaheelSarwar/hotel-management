import React, { useState } from 'react';
import { MapPin, Phone, Mail, Clock, Send } from 'lucide-react';
import { toast } from 'sonner';
import { apiRequest } from '@/services/api';
import { Button } from '@/components/ui/button';
import { Input, Label, Textarea } from '@/components/ui/input';

const FAQS = [
  { q: 'What are check-in and check-out times?', a: 'Check-in begins at 15:00 and departure is 12:00. Early arrival or late check-out may be arranged through Concierge.' },
  { q: 'Do you offer private Geneva Airport transfers?', a: 'Yes. Our Mercedes-Maybach chauffeur fleet provides private door-to-door transfers upon flight confirmation.' },
  { q: 'Is the Thermal Basalt Sanctuary complimentary for residents?', a: 'All suite and Executive guests enjoy complimentary thermal vitality pool access throughout their stay.' },
  { q: 'What is your reservation cancellation policy?', a: 'Direct bookings may be modified or cancelled without penalty up to 48 hours prior to arrival.' },
];

export function ContactPage() {
  const [form, setForm] = useState({ name: '', email: '', phone: '', subject: '', message: '' });
  const [sending, setSending] = useState(false);

  const mapsApiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSending(true);
    try {
      await apiRequest('/public/contact', { method: 'POST', body: JSON.stringify(form) });
      toast.success('Your inquiry has been delivered to our Concierge desk.');
      setForm({ name: '', email: '', phone: '', subject: '', message: '' });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to send message');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="bg-[#F6F2EB] min-h-screen pb-20">
      <section className="bg-[#292522] text-white py-16 px-6 sm:px-8 border-b border-[#C4A16A]/30">
        <div className="max-w-7xl mx-auto">
          <p className="text-[11px] uppercase tracking-[0.3em] text-[#C4A16A] mb-2">24-Hour Private Concierge</p>
          <h1 className="font-serif text-4xl sm:text-5xl">Contact &amp; Location</h1>
        </div>
      </section>

      <div className="max-w-7xl mx-auto px-6 sm:px-8 pt-14 grid grid-cols-1 lg:grid-cols-12 gap-12">
        <div className="lg:col-span-6 space-y-8">
          <div className="bg-white border border-[#E8DFD1] p-8 space-y-6">
            <h2 className="font-serif text-3xl text-[#292522]">Send an Inquiry</h2>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <Label>Full Name</Label>
                  <Input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="mt-1" />
                </div>
                <div>
                  <Label>Email Address</Label>
                  <Input type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="mt-1" />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <Label>Phone</Label>
                  <Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="mt-1" />
                </div>
                <div>
                  <Label>Subject</Label>
                  <Input required value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })} className="mt-1" placeholder="Private event, suite request..." />
                </div>
              </div>
              <div>
                <Label>Message</Label>
                <Textarea required value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })} className="mt-1" />
              </div>
              <Button type="submit" disabled={sending} className="w-full" size="lg">
                <Send className="w-4 h-4" /> {sending ? 'Dispatching...' : 'Send to Concierge'}
              </Button>
            </form>
          </div>

          <div className="space-y-4">
            <h2 className="font-serif text-3xl text-[#292522]">Frequently Asked Questions</h2>
            {FAQS.map((f) => (
              <div key={f.q} className="bg-white border border-[#E8DFD1] p-5 space-y-1.5">
                <h3 className="font-serif text-xl text-[#292522]">{f.q}</h3>
                <p className="text-xs text-[#514238] leading-relaxed">{f.a}</p>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-6 space-y-8">
          <div className="bg-[#292522] text-white border border-[#C4A16A]/35 p-8 space-y-4">
            <h2 className="font-serif text-3xl text-white">Grand Horizon Geneva</h2>
            <div className="space-y-3 text-xs text-[#E8DFD1]">
              <p className="flex items-center gap-3"><MapPin className="w-4 h-4 text-[#C4A16A]" /> 480 Avenue des Nations, Lakeview Terrace, 1202 Geneva, Switzerland</p>
              <p className="flex items-center gap-3"><Phone className="w-4 h-4 text-[#C4A16A]" /> +41 22 819 4000</p>
              <p className="flex items-center gap-3"><Mail className="w-4 h-4 text-[#C4A16A]" /> concierge@grandhorizonhotel.com</p>
              <p className="flex items-center gap-3"><Clock className="w-4 h-4 text-[#C4A16A]" /> Concierge &amp; Reception Open 24 Hours</p>
            </div>
          </div>

          {/* Google Maps Embed (configured via VITE_GOOGLE_MAPS_API_KEY) + Clean Fallback */}
          <div className="bg-white border border-[#E8DFD1] overflow-hidden h-[380px]">
            {mapsApiKey ? (
              <iframe
                title="Grand Horizon Geneva Map"
                className="w-full h-full border-0"
                loading="lazy"
                src={`https://www.google.com/maps/embed/v1/place?key=${mapsApiKey}&q=46.2044,6.1432`}
              />
            ) : (
              <iframe
                title="Grand Horizon Geneva Location"
                className="w-full h-full border-0 grayscale contrast-125"
                loading="lazy"
                src="https://www.openstreetmap.org/export/embed.html?bbox=6.125%2C46.195%2C6.165%2C46.218&layer=mapnik&marker=46.2044%2C6.1432"
              />
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
