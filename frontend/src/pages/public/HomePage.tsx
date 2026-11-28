import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  Calendar,
  MapPin,
  Phone,
  Mail,
  Sparkles,
  Star,
  Users,
  Utensils,
  Waves,
  Wine,
  Car,
} from 'lucide-react';
import { toast } from 'sonner';
import { apiRequest } from '@/services/api';
import { formatCurrency } from '@/lib/utils';
import { Button } from '@/components/ui/button';

interface RoomType {
  id: string;
  name: string;
  slug: string;
  short_description: string;
  base_price: string;
  max_adults: number;
  max_children: number;
  bed_configuration: string;
  size_sqm: number;
  featured: boolean;
  image_url: string;
}

interface PublicCatalog {
  hotel: Record<string, string> | null;
  offers: Array<{ id: string; title: string; subtitle: string; description: string; promo_code: string; discount_percentage: string; image_url: string }>;
  reviews: Array<{ id: string; reviewer_name: string; rating: number; title: string; comment: string }>;
  spaServices: Array<{ id: string; name: string; category: string; duration_minutes: number; price: string; image_url: string }>;
}

interface MenuResponse {
  items: Array<{ id: string; name: string; category_name: string; description: string; price: string; image_url: string; is_special: boolean }>;
}

function defaultDate(daysOffset: number): string {
  const d = new Date();
  d.setDate(d.getDate() + daysOffset);
  return d.toISOString().slice(0, 10);
}

export function HomePage() {
  const navigate = useNavigate();
  const [checkIn, setCheckIn] = useState(defaultDate(1));
  const [checkOut, setCheckOut] = useState(defaultDate(4));
  const [adults, setAdults] = useState(2);
  const [children, setChildren] = useState(0);
  const [rooms, setRooms] = useState(1);
  const [newsEmail, setNewsEmail] = useState('');

  const { data: roomTypes = [] } = useQuery({
    queryKey: ['public-room-types'],
    queryFn: () => apiRequest<RoomType[]>('/room-types'),
  });

  const { data: catalog } = useQuery({
    queryKey: ['public-catalog'],
    queryFn: () => apiRequest<PublicCatalog>('/hotels/public'),
  });

  const { data: menu } = useQuery({
    queryKey: ['public-menu-featured'],
    queryFn: () => apiRequest<MenuResponse>('/menu'),
  });

  const handleCheckAvailability = (e: React.FormEvent) => {
    e.preventDefault();
    if (new Date(checkOut) <= new Date(checkIn)) {
      toast.error('Check-out date must be after check-in date.');
      return;
    }
    const qs = new URLSearchParams({
      checkIn,
      checkOut,
      adults: String(adults),
      children: String(children),
      rooms: String(rooms),
    });
    navigate(`/booking?${qs.toString()}`);
  };

  const handleNewsletter = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/public/newsletter', {
        method: 'POST',
        body: JSON.stringify({ email: newsEmail }),
      });
      toast.success('Thank you. Welcome to the Grand Horizon circle.');
      setNewsEmail('');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Subscription failed');
    }
  };

  const featuredRooms = roomTypes.filter((r) => r.featured).slice(0, 4);
  const signatureDishes = (menu?.items || []).filter((i) => i.is_special).slice(0, 4);

  return (
    <div>
      {/* 1. HERO SECTION */}
      <section className="relative min-h-screen flex flex-col justify-between bg-[#292522] text-white overflow-hidden">
        <img
          src="/images/hero-suite.jpg"
          alt="Grand Horizon Luxury Suite"
          className="absolute inset-0 w-full h-full object-cover object-center opacity-75 scale-[1.01]"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-[#292522]/75 via-[#292522]/35 to-[#292522]/90" />

        <div className="relative z-10 max-w-7xl mx-auto w-full px-6 sm:px-8 pt-36 pb-12 flex-1 flex flex-col justify-center items-center text-center">
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7 }}
            className="space-y-6 max-w-3xl"
          >
            <div className="inline-flex items-center gap-1.5 text-[#C4A16A] tracking-[0.3em] text-xs">
              {Array.from({ length: 5 }).map((_, i) => (
                <Star key={i} className="w-3.5 h-3.5 fill-[#C4A16A] text-[#C4A16A]" />
              ))}
            </div>
            <p className="text-[11px] uppercase tracking-[0.35em] text-[#E8DFD1]">
              Grand Horizon Luxury Hotel • Geneva
            </p>
            <h1 className="font-serif text-5xl sm:text-6xl lg:text-7xl font-normal tracking-tight leading-[1.04] text-white">
              Quiet Architectural Luxury Above the Lake
            </h1>
            <p className="text-sm sm:text-base text-[#E8DFD1]/90 max-w-xl mx-auto font-light leading-relaxed">
              Warm walnut residences, candlelit Michelin-caliber dining, and subterranean basalt thermal rituals crafted for unhurried stillness.
            </p>
            <div className="pt-2 flex flex-wrap justify-center gap-4">
              <Button asChild size="lg">
                <Link to="/rooms">
                  Explore Rooms <ArrowRight className="w-4 h-4" />
                </Link>
              </Button>
              <Button asChild variant="outlineLight" size="lg">
                <Link to="/restaurant">Culinary Atelier</Link>
              </Button>
            </div>
          </motion.div>
        </div>

        {/* 9. HERO BOTTOM BOOKING SEARCH BAR */}
        <div className="relative z-20 max-w-6xl mx-auto w-full px-4 sm:px-8 pb-8">
          <form
            onSubmit={handleCheckAvailability}
            className="bg-[#292522]/95 backdrop-blur-md border border-[#C4A16A]/45 p-4 sm:p-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-4 items-end shadow-luxury"
          >
            <div>
              <label className="block text-[10px] uppercase tracking-[0.2em] text-[#C4A16A] mb-1.5">
                Check-In Date
              </label>
              <input
                type="date"
                value={checkIn}
                min={defaultDate(0)}
                onChange={(e) => setCheckIn(e.target.value)}
                className="w-full bg-[#514238]/60 border border-[#C4A16A]/30 px-3 py-2.5 text-xs text-white focus:border-[#C4A16A] focus:outline-none"
                required
              />
            </div>
            <div>
              <label className="block text-[10px] uppercase tracking-[0.2em] text-[#C4A16A] mb-1.5">
                Check-Out Date
              </label>
              <input
                type="date"
                value={checkOut}
                min={checkIn}
                onChange={(e) => setCheckOut(e.target.value)}
                className="w-full bg-[#514238]/60 border border-[#C4A16A]/30 px-3 py-2.5 text-xs text-white focus:border-[#C4A16A] focus:outline-none"
                required
              />
            </div>
            <div>
              <label className="block text-[10px] uppercase tracking-[0.2em] text-[#C4A16A] mb-1.5">
                Adults
              </label>
              <select
                value={adults}
                onChange={(e) => setAdults(Number(e.target.value))}
                className="w-full bg-[#514238]/60 border border-[#C4A16A]/30 px-3 py-2.5 text-xs text-white focus:border-[#C4A16A] focus:outline-none"
              >
                {[1, 2, 3, 4, 5, 6].map((n) => (
                  <option key={n} value={n} className="bg-[#292522]">
                    {n} {n === 1 ? 'Adult' : 'Adults'}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[10px] uppercase tracking-[0.2em] text-[#C4A16A] mb-1.5">
                Children
              </label>
              <select
                value={children}
                onChange={(e) => setChildren(Number(e.target.value))}
                className="w-full bg-[#514238]/60 border border-[#C4A16A]/30 px-3 py-2.5 text-xs text-white focus:border-[#C4A16A] focus:outline-none"
              >
                {[0, 1, 2, 3, 4].map((n) => (
                  <option key={n} value={n} className="bg-[#292522]">
                    {n} {n === 1 ? 'Child' : 'Children'}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[10px] uppercase tracking-[0.2em] text-[#C4A16A] mb-1.5">
                Rooms
              </label>
              <select
                value={rooms}
                onChange={(e) => setRooms(Number(e.target.value))}
                className="w-full bg-[#514238]/60 border border-[#C4A16A]/30 px-3 py-2.5 text-xs text-white focus:border-[#C4A16A] focus:outline-none"
              >
                {[1, 2, 3, 4, 5].map((n) => (
                  <option key={n} value={n} className="bg-[#292522]">
                    {n} {n === 1 ? 'Room' : 'Rooms'}
                  </option>
                ))}
              </select>
            </div>
            <button
              type="submit"
              className="w-full h-[38px] bg-[#C4A16A] hover:bg-[#A4824E] text-white text-[11px] font-semibold uppercase tracking-[0.18em] transition-colors flex items-center justify-center gap-2"
            >
              <Calendar className="w-3.5 h-3.5" /> Check Availability
            </button>
          </form>
        </div>
      </section>

      {/* 10. INTRODUCTION SECTION */}
      <section className="py-24 px-6 sm:px-8 max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
        <div className="lg:col-span-5 space-y-6">
          <p className="text-[11px] uppercase tracking-[0.28em] text-[#C4A16A]">The Residence Philosophy</p>
          <h2 className="font-serif text-4xl sm:text-5xl text-[#292522] leading-[1.1]">
            Crafted in Honed Limestone, Espresso Walnut &amp; Warm Ivory
          </h2>
          <p className="text-sm text-[#514238] leading-relaxed">
            Since 1928, Grand Horizon has welcomed heads of state, collectors, and discerning travelers seeking quiet excellence. Every proportion, fabric, and fragrance is curated to slow the rhythm of modern travel.
          </p>
          <div className="grid grid-cols-3 gap-6 pt-4 border-t border-[#E8DFD1]">
            <div>
              <p className="font-serif text-3xl text-[#292522]">50</p>
              <p className="text-[10px] uppercase tracking-[0.18em] text-[#8D8983]">Suites &amp; Rooms</p>
            </div>
            <div>
              <p className="font-serif text-3xl text-[#292522]">2</p>
              <p className="text-[10px] uppercase tracking-[0.18em] text-[#8D8983]">Fine Restaurants</p>
            </div>
            <div>
              <p className="font-serif text-3xl text-[#292522]">24/7</p>
              <p className="text-[10px] uppercase tracking-[0.18em] text-[#8D8983]">Private Butler</p>
            </div>
          </div>
          <Button asChild variant="outline">
            <Link to="/about">Discover Our Heritage</Link>
          </Button>
        </div>

        <div className="lg:col-span-7 grid grid-cols-12 gap-4">
          <div className="col-span-7 overflow-hidden border border-[#E8DFD1]">
            <img
              src="/images/hotel-lobby.jpg"
              alt="Grand Horizon Lobby"
              className="w-full h-[420px] object-cover hover:scale-105 transition-transform duration-700"
            />
          </div>
          <div className="col-span-5 pt-10 overflow-hidden">
            <img
              src="/images/hotel-exterior.jpg"
              alt="Grand Horizon Twilight Facade"
              className="w-full h-[380px] object-cover border border-[#E8DFD1] hover:scale-105 transition-transform duration-700"
            />
          </div>
        </div>
      </section>

      {/* 11. FEATURED ROOMS AND SUITES */}
      <section className="py-24 bg-[#292522] text-white px-6 sm:px-8">
        <div className="max-w-7xl mx-auto">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-14">
            <div>
              <p className="text-[11px] uppercase tracking-[0.28em] text-[#C4A16A] mb-2">Accommodations</p>
              <h2 className="font-serif text-4xl sm:text-5xl text-white">Featured Rooms &amp; Suites</h2>
            </div>
            <Link
              to="/rooms"
              className="text-xs uppercase tracking-[0.2em] text-[#C4A16A] hover:text-white inline-flex items-center gap-2 border-b border-[#C4A16A] pb-1 w-fit"
            >
              View All 6 Categories <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            {featuredRooms.map((room) => (
              <div
                key={room.id}
                className="group bg-[#514238]/35 border border-[#C4A16A]/25 overflow-hidden flex flex-col"
              >
                <div className="relative h-72 overflow-hidden">
                  <img
                    src={room.image_url || '/images/room-deluxe.jpg'}
                    alt={room.name}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-700"
                  />
                  <div className="absolute top-4 right-4 bg-[#292522]/90 border border-[#C4A16A]/50 px-3.5 py-1.5 text-xs text-[#C4A16A] tracking-wider">
                    From {formatCurrency(room.base_price)} / night
                  </div>
                </div>
                <div className="p-7 flex-1 flex flex-col justify-between space-y-5">
                  <div>
                    <div className="flex items-center justify-between text-[11px] uppercase tracking-[0.18em] text-[#C4A16A] mb-2">
                      <span>{room.bed_configuration}</span>
                      <span>{room.size_sqm} m&sup2;</span>
                    </div>
                    <h3 className="font-serif text-3xl text-white mb-2">{room.name}</h3>
                    <p className="text-xs text-[#E8DFD1]/80 leading-relaxed">{room.short_description}</p>
                  </div>
                  <div className="flex items-center justify-between pt-4 border-t border-white/10">
                    <span className="text-xs text-[#8D8983] flex items-center gap-1.5">
                      <Users className="w-3.5 h-3.5 text-[#C4A16A]" /> Up to {room.max_adults} Adults, {room.max_children} Children
                    </span>
                    <div className="flex gap-3">
                      <Link
                        to={`/rooms/${room.slug}`}
                        className="text-[11px] uppercase tracking-[0.16em] text-white hover:text-[#C4A16A]"
                      >
                        Details
                      </Link>
                      <Link
                        to={`/booking?category=${room.slug}&checkIn=${checkIn}&checkOut=${checkOut}`}
                        className="text-[11px] uppercase tracking-[0.16em] text-[#C4A16A] font-semibold hover:underline"
                      >
                        Book Now
                      </Link>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 12. HOTEL FACILITIES */}
      <section className="py-20 px-6 sm:px-8 max-w-7xl mx-auto">
        <div className="text-center max-w-2xl mx-auto mb-14">
          <p className="text-[11px] uppercase tracking-[0.28em] text-[#C4A16A] mb-2">Bespoke Amenities</p>
          <h2 className="font-serif text-4xl text-[#292522]">Designed Around Effortless Rituals</h2>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {[
            { icon: Utensils, title: 'Two Culinary Ateliers', desc: 'Michelin-caliber continental cuisine and live charcoal Pakistani heritage grill.' },
            { icon: Waves, title: 'Thermal Basalt Sanctuary', desc: 'Subterranean mineral plunge pools, cedar saunas, and Swiss cellular therapies.' },
            { icon: Wine, title: 'Sovereign Ballroom & Salons', desc: 'Crystal-lit gala hall and diplomatic boardrooms for up to 320 guests.' },
            { icon: Car, title: 'Maybach Chauffeur Fleet', desc: 'Private Geneva airport transfers and 24-hour dedicated concierge service.' },
          ].map((f) => (
            <div key={f.title} className="bg-white border border-[#E8DFD1] p-7 space-y-4">
              <f.icon className="w-6 h-6 text-[#C4A16A]" strokeWidth={1.5} />
              <h3 className="font-serif text-2xl text-[#292522]">{f.title}</h3>
              <p className="text-xs text-[#8D8983] leading-relaxed">{f.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* 13. RESTAURANT HIGHLIGHTS */}
      <section className="py-24 bg-[#E8DFD1]/50 border-y border-[#E8DFD1] px-6 sm:px-8">
        <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
          <div className="lg:col-span-5 space-y-5">
            <p className="text-[11px] uppercase tracking-[0.28em] text-[#C4A16A]">L&apos;Horizon &amp; Brass Courtyard</p>
            <h2 className="font-serif text-4xl sm:text-5xl text-[#292522]">Gastronomy Rooted in Craft</h2>
            <p className="text-sm text-[#514238] leading-relaxed">
              From A5 Wagyu seared over binchotan charcoal to royal saffron biryani slow-baked in hammered brass handis, explore sixty signature creations available for candlelit dining or 24-hour in-suite service.
            </p>
            <div className="space-y-3 pt-2">
              {signatureDishes.map((dish) => (
                <div key={dish.id} className="flex items-center justify-between border-b border-[#C4A16A]/25 pb-2.5">
                  <div>
                    <p className="font-serif text-lg text-[#292522]">{dish.name}</p>
                    <p className="text-[11px] text-[#8D8983] uppercase tracking-wider">{dish.category_name}</p>
                  </div>
                  <span className="text-sm font-medium text-[#514238]">{formatCurrency(dish.price)}</span>
                </div>
              ))}
            </div>
            <div className="pt-2">
              <Button asChild variant="dark">
                <Link to="/restaurant">Explore Full Menu &amp; Reserve Table</Link>
              </Button>
            </div>
          </div>
          <div className="lg:col-span-7 grid grid-cols-2 gap-4">
            <img src="/images/restaurant-interior.jpg" alt="Signature Dining" className="w-full h-80 object-cover border border-[#E8DFD1]" />
            <img src="/images/dish-steak.jpg" alt="Wagyu Tenderloin" className="w-full h-80 object-cover border border-[#E8DFD1]" />
            <img src="/images/dish-biryani.jpg" alt="Royal Saffron Biryani" className="w-full h-64 object-cover border border-[#E8DFD1]" />
            <img src="/images/dish-dessert.jpg" alt="Valrhona Patisserie" className="w-full h-64 object-cover border border-[#E8DFD1]" />
          </div>
        </div>
      </section>

      {/* 14. SPA & WELLNESS */}
      <section className="py-24 px-6 sm:px-8 max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
        <div className="lg:col-span-6">
          <img
            src="/images/spa-sanctuary.jpg"
            alt="Thermal Spa Sanctuary"
            className="w-full h-[460px] object-cover border border-[#C4A16A]/30 shadow-luxury"
          />
        </div>
        <div className="lg:col-span-6 space-y-6">
          <p className="text-[11px] uppercase tracking-[0.28em] text-[#C4A16A]">Spa &amp; Thermal Sanctuary</p>
          <h2 className="font-serif text-4xl sm:text-5xl text-[#292522]">Restore Balance in Hushed Basalt Chambers</h2>
          <p className="text-sm text-[#514238] leading-relaxed">
            Reserve private hydrotherapy suites, Alpine basalt hot stone rituals, or 24K gold cellular treatments guided by Swiss wellness practitioners.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {(catalog?.spaServices || []).slice(0, 4).map((svc) => (
              <div key={svc.id} className="bg-white border border-[#E8DFD1] p-4">
                <p className="text-[10px] uppercase tracking-[0.18em] text-[#C4A16A]">{svc.category}</p>
                <p className="font-serif text-lg text-[#292522] mt-1">{svc.name}</p>
                <p className="text-xs text-[#8D8983] mt-1">{svc.duration_minutes} mins • {formatCurrency(svc.price)}</p>
              </div>
            ))}
          </div>
          <Button asChild>
            <Link to="/spa">Book a Spa Ritual</Link>
          </Button>
        </div>
      </section>

      {/* 15. IMAGE GALLERY PREVIEW */}
      <section className="py-20 bg-[#292522] text-white px-6 sm:px-8">
        <div className="max-w-7xl mx-auto">
          <div className="flex items-end justify-between mb-10">
            <div>
              <p className="text-[11px] uppercase tracking-[0.28em] text-[#C4A16A] mb-2">Visual Archive</p>
              <h2 className="font-serif text-4xl">Life Inside Grand Horizon</h2>
            </div>
            <Link to="/gallery" className="text-xs uppercase tracking-[0.2em] text-[#C4A16A] hover:underline">
              Open Lightbox Gallery
            </Link>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {[
              '/images/presidential-suite.jpg',
              '/images/pool-thermal.jpg',
              '/images/banquet-hall.jpg',
              '/images/room-executive.jpg',
            ].map((src, idx) => (
              <Link key={idx} to="/gallery" className="overflow-hidden group border border-white/10">
                <img
                  src={src}
                  alt="Grand Horizon Spaces"
                  className="w-full h-56 object-cover group-hover:scale-105 transition-transform duration-700"
                />
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* 16 & 17. GUEST TESTIMONIALS & SPECIAL OFFERS */}
      <section className="py-24 px-6 sm:px-8 max-w-7xl mx-auto space-y-24">
        <div>
          <div className="text-center max-w-xl mx-auto mb-12">
            <p className="text-[11px] uppercase tracking-[0.28em] text-[#C4A16A] mb-2">Guest Reflections</p>
            <h2 className="font-serif text-4xl text-[#292522]">Words From Recent Residents</h2>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {(catalog?.reviews || []).slice(0, 3).map((rev) => (
              <div key={rev.id} className="bg-white border border-[#E8DFD1] p-7 space-y-4">
                <div className="flex gap-1 text-[#C4A16A]">
                  {Array.from({ length: rev.rating }).map((_, i) => (
                    <Star key={i} className="w-3.5 h-3.5 fill-[#C4A16A]" />
                  ))}
                </div>
                <h3 className="font-serif text-xl text-[#292522]">&ldquo;{rev.title}&rdquo;</h3>
                <p className="text-xs text-[#514238] leading-relaxed">{rev.comment}</p>
                <p className="text-[11px] uppercase tracking-[0.18em] text-[#8D8983] pt-2 border-t border-[#E8DFD1]">
                  — {rev.reviewer_name}
                </p>
              </div>
            ))}
          </div>
        </div>

        <div>
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
            <div>
              <p className="text-[11px] uppercase tracking-[0.28em] text-[#C4A16A] mb-2">Seasonal Privileges</p>
              <h2 className="font-serif text-4xl text-[#292522]">Curated Offers &amp; Packages</h2>
            </div>
            <Link to="/offers" className="text-xs uppercase tracking-[0.2em] text-[#514238] hover:text-[#C4A16A]">
              Explore All Offers &amp; News
            </Link>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {(catalog?.offers || []).slice(0, 3).map((offer) => (
              <div key={offer.id} className="bg-white border border-[#E8DFD1] overflow-hidden flex flex-col">
                <img src={offer.image_url || '/images/spa-sanctuary.jpg'} alt={offer.title} className="w-full h-48 object-cover" />
                <div className="p-6 flex-1 flex flex-col justify-between space-y-4">
                  <div>
                    <span className="inline-flex items-center gap-1 text-[10px] uppercase tracking-[0.2em] text-[#C4A16A]">
                      <Sparkles className="w-3 h-3" /> Code: {offer.promo_code} ({offer.discount_percentage}% Off)
                    </span>
                    <h3 className="font-serif text-2xl text-[#292522] mt-2">{offer.title}</h3>
                    <p className="text-xs text-[#8D8983] mt-2 leading-relaxed">{offer.description}</p>
                  </div>
                  <Link
                    to={`/booking?promo=${offer.promo_code}&checkIn=${checkIn}&checkOut=${checkOut}`}
                    className="text-[11px] uppercase tracking-[0.18em] text-[#C4A16A] font-semibold hover:underline"
                  >
                    Reserve With Offer &rarr;
                  </Link>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 18 & 19. NEWSLETTER & CONTACT SUMMARY */}
      <section className="py-20 bg-[#514238] text-white px-6 sm:px-8">
        <div className="max-w-5xl mx-auto grid grid-cols-1 md:grid-cols-2 gap-10 items-center">
          <div className="space-y-3">
            <p className="text-[11px] uppercase tracking-[0.28em] text-[#C4A16A]">Direct Concierge</p>
            <h2 className="font-serif text-4xl">Plan Your Stay in Geneva</h2>
            <p className="text-xs text-[#E8DFD1]/80 leading-relaxed">
              Our private concierge team arranges bespoke itineraries, helicopter transfers, and diplomatic residencies around the clock.
            </p>
            <div className="pt-2 space-y-1.5 text-xs text-[#E8DFD1]">
              <p className="flex items-center gap-2"><MapPin className="w-3.5 h-3.5 text-[#C4A16A]" /> 480 Avenue des Nations, Lakeview Terrace, Geneva</p>
              <p className="flex items-center gap-2"><Phone className="w-3.5 h-3.5 text-[#C4A16A]" /> +41 22 819 4000</p>
              <p className="flex items-center gap-2"><Mail className="w-3.5 h-3.5 text-[#C4A16A]" /> concierge@grandhorizonhotel.com</p>
            </div>
          </div>
          <div className="bg-[#292522] border border-[#C4A16A]/35 p-7 space-y-4">
            <h3 className="font-serif text-2xl">Subscribe to Private Invitations</h3>
            <p className="text-xs text-[#8D8983]">Seasonal suite previews, tasting dinners, and exclusive member privileges.</p>
            <form onSubmit={handleNewsletter} className="space-y-3">
              <input
                type="email"
                required
                value={newsEmail}
                onChange={(e) => setNewsEmail(e.target.value)}
                placeholder="Enter your email address"
                className="w-full bg-[#514238]/50 border border-[#C4A16A]/40 px-4 py-3 text-xs text-white focus:border-[#C4A16A] focus:outline-none"
              />
              <Button type="submit" className="w-full">
                Subscribe to Grand Horizon
              </Button>
            </form>
          </div>
        </div>
      </section>
    </div>
  );
}
