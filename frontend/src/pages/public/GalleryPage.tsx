import { useState } from 'react';
import { Dialog, DialogContent } from '@/components/ui/dialog';

const GALLERY_ITEMS = [
  { src: '/images/hero-suite.jpg', title: 'Grand Master Suite at Dusk', category: 'Rooms' },
  { src: '/images/presidential-suite.jpg', title: 'Presidential Suite Living Salon', category: 'Rooms' },
  { src: '/images/room-executive.jpg', title: 'Executive Study Residence', category: 'Rooms' },
  { src: '/images/room-deluxe.jpg', title: 'Deluxe Courtyard King', category: 'Rooms' },
  { src: '/images/restaurant-interior.jpg', title: 'L’Horizon Signature Dining', category: 'Restaurant' },
  { src: '/images/restaurant-lounge.jpg', title: 'The Brass Courtyard Lounge', category: 'Restaurant' },
  { src: '/images/dish-steak.jpg', title: 'Charcoal A5 Wagyu Tenderloin', category: 'Restaurant' },
  { src: '/images/hotel-exterior.jpg', title: 'Limestone Lakeview Facade', category: 'Exterior' },
  { src: '/images/hotel-lobby.jpg', title: 'Travertine Grand Reception', category: 'Lobby' },
  { src: '/images/banquet-hall.jpg', title: 'The Sovereign Grand Ballroom', category: 'Events' },
  { src: '/images/spa-sanctuary.jpg', title: 'Basalt Thermal Sanctuary', category: 'Spa' },
  { src: '/images/pool-thermal.jpg', title: 'Indoor Mineral Infinity Pool', category: 'Facilities' },
];

const CATEGORIES = ['All', 'Rooms', 'Restaurant', 'Exterior', 'Lobby', 'Events', 'Spa', 'Facilities'];

export function GalleryPage() {
  const [cat, setCat] = useState('All');
  const [selected, setSelected] = useState<{ src: string; title: string; category: string } | null>(null);

  const items = cat === 'All' ? GALLERY_ITEMS : GALLERY_ITEMS.filter((i) => i.category === cat);

  return (
    <div className="bg-[#F6F2EB] min-h-screen pb-20">
      <section className="bg-[#292522] text-white py-16 px-6 sm:px-8 border-b border-[#C4A16A]/30">
        <div className="max-w-7xl mx-auto">
          <p className="text-[11px] uppercase tracking-[0.3em] text-[#C4A16A] mb-2">Editorial Portfolio</p>
          <h1 className="font-serif text-4xl sm:text-5xl">Architectural &amp; Culinary Gallery</h1>
        </div>
      </section>

      <div className="max-w-7xl mx-auto px-6 sm:px-8 pt-10 space-y-8">
        <div className="flex flex-wrap gap-2">
          {CATEGORIES.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setCat(c)}
              className={`px-4 py-2 text-[11px] uppercase tracking-[0.16em] border transition-colors ${
                cat === c ? 'bg-[#292522] text-white border-[#292522]' : 'bg-white text-[#514238] border-[#E8DFD1] hover:border-[#C4A16A]'
              }`}
            >
              {c}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {items.map((item) => (
            <button
              key={item.title}
              type="button"
              onClick={() => setSelected(item)}
              className="group text-left bg-white border border-[#E8DFD1] overflow-hidden"
            >
              <div className="overflow-hidden h-64">
                <img
                  src={item.src}
                  alt={item.title}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-700"
                />
              </div>
              <div className="p-4 flex items-center justify-between">
                <h3 className="font-serif text-xl text-[#292522]">{item.title}</h3>
                <span className="text-[10px] uppercase tracking-[0.18em] text-[#C4A16A]">{item.category}</span>
              </div>
            </button>
          ))}
        </div>
      </div>

      <Dialog open={Boolean(selected)} onOpenChange={(o) => !o && setSelected(null)}>
        <DialogContent className="max-w-4xl p-2 bg-[#292522] border-[#C4A16A]">
          {selected && (
            <div>
              <img src={selected.src} alt={selected.title} className="w-full max-h-[75vh] object-contain" />
              <div className="p-4 text-white flex justify-between items-center">
                <p className="font-serif text-2xl">{selected.title}</p>
                <span className="text-[10px] uppercase tracking-[0.2em] text-[#C4A16A]">{selected.category}</span>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
