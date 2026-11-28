import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, BedDouble, Check, Maximize2, ShieldCheck, Users } from 'lucide-react';
import { apiRequest } from '@/services/api';
import { formatCurrency } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input, Label } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/badge';

interface RoomDetail {
  id: string;
  name: string;
  slug: string;
  description: string;
  short_description: string;
  base_price: string;
  extra_adult_price: string;
  extra_child_price: string;
  max_adults: number;
  max_children: number;
  bed_configuration: string;
  size_sqm: number;
  cancellation_policy: string;
  image_url: string;
  amenities: Array<{ id: string; name: string }>;
  images: Array<{ id: string; image_url: string; caption: string }>;
}

export function RoomDetailsPage() {
  const { slug } = useParams<{ slug: string }>();
  const navigate = useNavigate();
  const today = new Date();
  const d1 = new Date(today.getTime() + 86400000).toISOString().slice(0, 10);
  const d2 = new Date(today.getTime() + 3 * 86400000).toISOString().slice(0, 10);
  const [checkIn, setCheckIn] = useState(d1);
  const [checkOut, setCheckOut] = useState(d2);
  const [adults, setAdults] = useState(2);
  const [children, setChildren] = useState(0);
  const [activeImage, setActiveImage] = useState<string | null>(null);

  const { data: room, isLoading } = useQuery({
    queryKey: ['room-type-detail', slug],
    queryFn: () => apiRequest<RoomDetail>(`/room-types/${slug}`),
    enabled: Boolean(slug),
  });

  const { data: allTypes = [] } = useQuery({
    queryKey: ['public-room-types'],
    queryFn: () => apiRequest<RoomDetail[]>('/room-types'),
  });

  const { data: avail } = useQuery({
    queryKey: ['room-detail-avail', slug, checkIn, checkOut],
    queryFn: () =>
      apiRequest<{ categories: Array<{ slug: string; available_rooms_count: number; effective_nightly_rate: number; nights: number }> }>(
        `/availability?checkIn=${checkIn}&checkOut=${checkOut}&category=${slug}`
      ),
    enabled: Boolean(slug && checkIn && checkOut && new Date(checkOut) > new Date(checkIn)),
  });

  if (isLoading) {
    return (
      <div className="max-w-7xl mx-auto px-6 py-12 space-y-6">
        <Skeleton className="h-[460px] w-full" />
        <Skeleton className="h-48 w-full" />
      </div>
    );
  }

  if (!room) {
    return (
      <div className="max-w-3xl mx-auto px-6 py-24 text-center space-y-4">
        <h1 className="font-serif text-4xl">Suite Not Found</h1>
        <Button asChild>
          <Link to="/rooms">Return to Suites</Link>
        </Button>
      </div>
    );
  }

  const gallery = room.images?.length
    ? room.images
    : [{ id: 'main', image_url: room.image_url, caption: room.name }];
  const heroUrl = activeImage || gallery[0]?.image_url || room.image_url;
  const similar = allTypes.filter((t) => t.slug !== room.slug).slice(0, 3);
  const availMatch = avail?.categories?.find((c) => c.slug === room.slug);

  return (
    <div className="bg-[#F6F2EB] pb-20">
      <div className="max-w-7xl mx-auto px-6 sm:px-8 pt-8">
        <Link
          to="/rooms"
          className="inline-flex items-center gap-2 text-xs uppercase tracking-[0.18em] text-[#514238] hover:text-[#C4A16A] mb-6"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> Back to Rooms &amp; Suites
        </Link>

        {/* Image Gallery */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 mb-12">
          <div className="lg:col-span-9 h-[460px] overflow-hidden border border-[#E8DFD1] bg-[#292522]">
            <img src={heroUrl} alt={room.name} className="w-full h-full object-cover" />
          </div>
          <div className="lg:col-span-3 flex lg:flex-col gap-3">
            {gallery.map((img) => (
              <button
                key={img.id}
                type="button"
                onClick={() => setActiveImage(img.image_url)}
                className={`flex-1 overflow-hidden border-2 transition-all ${
                  heroUrl === img.image_url ? 'border-[#C4A16A]' : 'border-[#E8DFD1] opacity-80 hover:opacity-100'
                }`}
              >
                <img src={img.image_url} alt={img.caption} className="w-full h-28 lg:h-full object-cover" />
              </button>
            ))}
          </div>
        </div>

        {/* Details & Booking Sidebar */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12">
          <div className="lg:col-span-7 space-y-8">
            <div>
              <p className="text-[11px] uppercase tracking-[0.28em] text-[#C4A16A] mb-2">Grand Horizon Residence</p>
              <h1 className="font-serif text-5xl text-[#292522]">{room.name}</h1>
              <div className="flex flex-wrap gap-6 text-xs text-[#514238] pt-4 mt-4 border-y border-[#E8DFD1] py-3">
                <span className="flex items-center gap-2"><Maximize2 className="w-4 h-4 text-[#C4A16A]" /> {room.size_sqm} m&sup2;</span>
                <span className="flex items-center gap-2"><BedDouble className="w-4 h-4 text-[#C4A16A]" /> {room.bed_configuration}</span>
                <span className="flex items-center gap-2"><Users className="w-4 h-4 text-[#C4A16A]" /> Max {room.max_adults} Adults, {room.max_children} Children</span>
              </div>
            </div>

            <div className="space-y-3">
              <h2 className="font-serif text-2xl text-[#292522]">Residence Overview</h2>
              <p className="text-sm text-[#514238] leading-relaxed">{room.description}</p>
            </div>

            <div className="space-y-4">
              <h2 className="font-serif text-2xl text-[#292522]">Suite Facilities &amp; Appointments</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {(room.amenities || []).map((a) => (
                  <div key={a.id} className="flex items-center gap-2.5 bg-white border border-[#E8DFD1] px-4 py-3 text-xs text-[#292522]">
                    <Check className="w-4 h-4 text-[#C4A16A] shrink-0" />
                    <span>{a.name}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-white border border-[#E8DFD1] p-6 space-y-2">
              <h3 className="font-serif text-xl flex items-center gap-2 text-[#292522]">
                <ShieldCheck className="w-4 h-4 text-[#C4A16A]" /> Cancellation &amp; Stay Policy
              </h3>
              <p className="text-xs text-[#514238] leading-relaxed">{room.cancellation_policy}</p>
              <p className="text-xs text-[#8D8983]">
                Extra Adult: {formatCurrency(room.extra_adult_price)}/night • Extra Child: {formatCurrency(room.extra_child_price)}/night • Check-in 15:00 / Check-out 12:00.
              </p>
            </div>
          </div>

          <div className="lg:col-span-5">
            <div className="bg-white border border-[#C4A16A]/50 p-7 shadow-luxury sticky top-24 space-y-5">
              <div className="flex items-baseline justify-between border-b border-[#E8DFD1] pb-4">
                <div>
                  <span className="font-serif text-4xl text-[#292522]">
                    {formatCurrency(availMatch?.effective_nightly_rate || room.base_price)}
                  </span>
                  <span className="text-xs text-[#8D8983]"> / night</span>
                </div>
                {availMatch && (
                  <span className="text-[11px] uppercase tracking-wider text-emerald-800 bg-emerald-50 border border-emerald-200 px-2.5 py-1">
                    {availMatch.available_rooms_count} Available
                  </span>
                )}
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label>Check-In</Label>
                  <Input type="date" value={checkIn} onChange={(e) => setCheckIn(e.target.value)} className="mt-1" />
                </div>
                <div>
                  <Label>Check-Out</Label>
                  <Input type="date" value={checkOut} min={checkIn} onChange={(e) => setCheckOut(e.target.value)} className="mt-1" />
                </div>
                <div>
                  <Label>Adults</Label>
                  <Input type="number" min={1} max={6} value={adults} onChange={(e) => setAdults(Number(e.target.value))} className="mt-1" />
                </div>
                <div>
                  <Label>Children</Label>
                  <Input type="number" min={0} max={4} value={children} onChange={(e) => setChildren(Number(e.target.value))} className="mt-1" />
                </div>
              </div>

              <Button
                className="w-full"
                size="lg"
                onClick={() =>
                  navigate(
                    `/booking?category=${room.slug}&checkIn=${checkIn}&checkOut=${checkOut}&adults=${adults}&children=${children}`
                  )
                }
              >
                Continue to Reservation
              </Button>
            </div>
          </div>
        </div>

        {/* Similar Rooms */}
        <section className="mt-20 pt-14 border-t border-[#E8DFD1]">
          <h2 className="font-serif text-3xl text-[#292522] mb-8">Similar Suites &amp; Residences</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {similar.map((s) => (
              <Link key={s.id} to={`/rooms/${s.slug}`} className="group bg-white border border-[#E8DFD1] overflow-hidden">
                <img src={s.image_url} alt={s.name} className="w-full h-48 object-cover group-hover:scale-105 transition-transform duration-500" />
                <div className="p-5">
                  <h3 className="font-serif text-2xl text-[#292522]">{s.name}</h3>
                  <p className="text-xs text-[#8D8983] mt-1">{formatCurrency(s.base_price)} / night • {s.size_sqm} m&sup2;</p>
                </div>
              </Link>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
