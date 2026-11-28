import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { BedDouble, Maximize2, Search, Users } from 'lucide-react';
import { apiRequest } from '@/services/api';
import { formatCurrency } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/badge';

interface RoomTypeDto {
  id: string;
  name: string;
  slug: string;
  short_description: string;
  description: string;
  base_price: string;
  max_adults: number;
  max_children: number;
  bed_configuration: string;
  size_sqm: number;
  image_url: string;
  total_rooms: number;
  available_rooms_count?: number;
  amenities: Array<{ id: string; name: string; slug: string }>;
}

export function RoomsPage() {
  const [search, setSearch] = useState('');
  const [selectedSlug, setSelectedSlug] = useState('all');
  const [maxPrice, setMaxPrice] = useState<number>(3000);
  const [guests, setGuests] = useState<number>(1);
  const [bedFilter, setBedFilter] = useState('');
  const [amenityFilter, setAmenityFilter] = useState('');
  const [checkIn, setCheckIn] = useState('');
  const [checkOut, setCheckOut] = useState('');

  const queryPath = useMemo(() => {
    const params = new URLSearchParams();
    if (checkIn && checkOut && new Date(checkOut) > new Date(checkIn)) {
      params.set('checkIn', checkIn);
      params.set('checkOut', checkOut);
    }
    if (guests > 1) params.set('guests', String(guests));
    if (maxPrice < 3000) params.set('maxPrice', String(maxPrice));
    const qs = params.toString();
    return qs ? `/room-types?${qs}` : '/room-types';
  }, [checkIn, checkOut, guests, maxPrice]);

  const { data: roomTypes = [], isLoading } = useQuery({
    queryKey: ['rooms-catalog', queryPath],
    queryFn: () => apiRequest<RoomTypeDto[]>(queryPath),
  });

  const filtered = roomTypes.filter((rt) => {
    if (selectedSlug !== 'all' && rt.slug !== selectedSlug) return false;
    if (bedFilter && !rt.bed_configuration.toLowerCase().includes(bedFilter.toLowerCase())) return false;
    if (amenityFilter && !rt.amenities?.some((a) => a.name.toLowerCase().includes(amenityFilter.toLowerCase()))) {
      return false;
    }
    if (
      search &&
      !rt.name.toLowerCase().includes(search.toLowerCase()) &&
      !rt.description.toLowerCase().includes(search.toLowerCase())
    ) {
      return false;
    }
    return true;
  });

  return (
    <div className="bg-[#F6F2EB] min-h-screen pb-20">
      <section className="bg-[#292522] text-white py-16 px-6 sm:px-8 border-b border-[#C4A16A]/30">
        <div className="max-w-7xl mx-auto">
          <p className="text-[11px] uppercase tracking-[0.3em] text-[#C4A16A] mb-2">Six Signature Categories</p>
          <h1 className="font-serif text-4xl sm:text-5xl">Rooms &amp; Private Suites</h1>
          <p className="text-sm text-[#E8DFD1]/80 mt-2 max-w-2xl">
            Filter by residency category, nightly tariff, occupancy, bedding configuration, or live date availability.
          </p>
        </div>
      </section>

      <div className="max-w-7xl mx-auto px-6 sm:px-8 pt-10 space-y-8">
        {/* Search & Filters Bar */}
        <div className="bg-white border border-[#E8DFD1] p-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-4">
          <div className="lg:col-span-2">
            <label className="block text-[10px] uppercase tracking-[0.18em] text-[#514238] mb-1">Search</label>
            <div className="relative">
              <Search className="w-4 h-4 text-[#8D8983] absolute left-3 top-3" />
              <Input
                placeholder="Search suite, hearth, terrace..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-9"
              />
            </div>
          </div>

          <div>
            <label className="block text-[10px] uppercase tracking-[0.18em] text-[#514238] mb-1">Category</label>
            <select
              value={selectedSlug}
              onChange={(e) => setSelectedSlug(e.target.value)}
              className="w-full h-10 border border-[#E8DFD1] bg-white px-3 text-sm"
            >
              <option value="all">All Categories</option>
              <option value="standard">Standard</option>
              <option value="deluxe">Deluxe</option>
              <option value="superior">Superior</option>
              <option value="executive">Executive</option>
              <option value="junior-suite">Junior Suite</option>
              <option value="presidential-suite">Presidential Suite</option>
            </select>
          </div>

          <div>
            <label className="block text-[10px] uppercase tracking-[0.18em] text-[#514238] mb-1">Min Guests</label>
            <select
              value={guests}
              onChange={(e) => setGuests(Number(e.target.value))}
              className="w-full h-10 border border-[#E8DFD1] bg-white px-3 text-sm"
            >
              {[1, 2, 3, 4, 5, 6].map((g) => (
                <option key={g} value={g}>{g}+ Guests</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[10px] uppercase tracking-[0.18em] text-[#514238] mb-1">Bed Type</label>
            <select
              value={bedFilter}
              onChange={(e) => setBedFilter(e.target.value)}
              className="w-full h-10 border border-[#E8DFD1] bg-white px-3 text-sm"
            >
              <option value="">Any Bed</option>
              <option value="King">King</option>
              <option value="Super King">Super King</option>
              <option value="Queen">Queen</option>
            </select>
          </div>

          <div>
            <label className="block text-[10px] uppercase tracking-[0.18em] text-[#514238] mb-1">
              Max Rate: {formatCurrency(maxPrice)}
            </label>
            <input
              type="range"
              min={300}
              max={3000}
              step={50}
              value={maxPrice}
              onChange={(e) => setMaxPrice(Number(e.target.value))}
              className="w-full accent-[#C4A16A] mt-2"
            />
          </div>

          <div>
            <label className="block text-[10px] uppercase tracking-[0.18em] text-[#514238] mb-1">Check-In</label>
            <Input type="date" value={checkIn} onChange={(e) => setCheckIn(e.target.value)} />
          </div>
          <div>
            <label className="block text-[10px] uppercase tracking-[0.18em] text-[#514238] mb-1">Check-Out</label>
            <Input type="date" value={checkOut} min={checkIn} onChange={(e) => setCheckOut(e.target.value)} />
          </div>
          <div className="lg:col-span-2">
            <label className="block text-[10px] uppercase tracking-[0.18em] text-[#514238] mb-1">Amenity Filter</label>
            <Input
              placeholder="e.g. Balcony, Butler, Fireplace, Soaking Tub"
              value={amenityFilter}
              onChange={(e) => setAmenityFilter(e.target.value)}
            />
          </div>
        </div>

        {/* Results */}
        {isLoading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            {[1, 2, 3, 4].map((i) => (
              <Skeleton key={i} className="h-[460px] w-full" />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="bg-white border border-[#E8DFD1] p-12 text-center space-y-3">
            <h3 className="font-serif text-2xl text-[#292522]">No Residences Match Your Criteria</h3>
            <p className="text-xs text-[#8D8983]">Adjust your nightly rate cap, occupancy, or stay dates.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            {filtered.map((room) => (
              <div key={room.id} className="bg-white border border-[#E8DFD1] overflow-hidden flex flex-col shadow-subtle">
                <div className="relative h-72 overflow-hidden">
                  <img
                    src={room.image_url || '/images/room-deluxe.jpg'}
                    alt={room.name}
                    className="w-full h-full object-cover hover:scale-105 transition-transform duration-700"
                  />
                  {room.available_rooms_count !== undefined && (
                    <span
                      className={`absolute top-4 left-4 px-3 py-1 text-[10px] uppercase tracking-[0.16em] font-semibold ${
                        room.available_rooms_count > 0
                          ? 'bg-[#292522]/90 text-[#C4A16A] border border-[#C4A16A]/50'
                          : 'bg-rose-900/90 text-white'
                      }`}
                    >
                      {room.available_rooms_count > 0
                        ? `${room.available_rooms_count} Available`
                        : 'Sold Out for Dates'}
                    </span>
                  )}
                </div>
                <div className="p-7 flex-1 flex flex-col justify-between space-y-5">
                  <div>
                    <div className="flex items-start justify-between gap-4">
                      <h2 className="font-serif text-3xl text-[#292522]">{room.name}</h2>
                      <div className="text-right shrink-0">
                        <p className="font-serif text-2xl text-[#292522]">{formatCurrency(room.base_price)}</p>
                        <p className="text-[10px] uppercase tracking-[0.15em] text-[#8D8983]">per night</p>
                      </div>
                    </div>
                    <p className="text-xs text-[#514238] leading-relaxed mt-3">{room.short_description || room.description}</p>

                    <div className="flex flex-wrap gap-4 text-xs text-[#514238] pt-4 mt-4 border-t border-[#E8DFD1]">
                      <span className="inline-flex items-center gap-1.5">
                        <Users className="w-3.5 h-3.5 text-[#C4A16A]" /> {room.max_adults} Adults, {room.max_children} Children
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <BedDouble className="w-3.5 h-3.5 text-[#C4A16A]" /> {room.bed_configuration}
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <Maximize2 className="w-3.5 h-3.5 text-[#C4A16A]" /> {room.size_sqm} m&sup2;
                      </span>
                    </div>

                    <div className="flex flex-wrap gap-1.5 mt-4">
                      {(room.amenities || []).slice(0, 5).map((a) => (
                        <span
                          key={a.id}
                          className="px-2.5 py-1 bg-[#F6F2EB] border border-[#E8DFD1] text-[10px] uppercase tracking-wider text-[#514238]"
                        >
                          {a.name}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="flex gap-3 pt-4 border-t border-[#E8DFD1]">
                    <Button asChild variant="outline" className="flex-1">
                      <Link to={`/rooms/${room.slug}`}>View Details</Link>
                    </Button>
                    <Button asChild className="flex-1">
                      <Link
                        to={`/booking?category=${room.slug}${checkIn ? `&checkIn=${checkIn}` : ''}${
                          checkOut ? `&checkOut=${checkOut}` : ''
                        }`}
                      >
                        Book Now
                      </Link>
                    </Button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
