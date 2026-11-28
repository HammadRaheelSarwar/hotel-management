import { Link } from 'react-router-dom';
import { Award, Compass, Gem, ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';

export function AboutPage() {
  const leadership = [
    { name: 'Victoria Montclair', role: 'Proprietor & Chairwoman', bio: 'Third-generation Swiss hotelier preserving Grand Horizon’s architectural pedigree since 1998.' },
    { name: 'Julian Vance', role: 'General Manager', bio: 'Two decades leading Five-Star European palaces across Geneva, Vienna, and Milan.' },
    { name: 'Chef Laurent Moreau', role: 'Executive Culinary Director', bio: 'Two Michelin stars recognized for uniting wood-fire precision with alpine and subcontinental terroir.' },
    { name: 'Isabelle Chen', role: 'Director of Thermal Wellness', bio: 'Pioneer in Swiss cellular aesthetics and restorative mineral hydrotherapy.' },
  ];

  return (
    <div className="bg-[#F6F2EB]">
      <section className="relative h-[52vh] min-h-[380px] bg-[#292522] flex items-center justify-center text-center text-white overflow-hidden">
        <img src="/images/hotel-exterior.jpg" alt="Grand Horizon Architecture" className="absolute inset-0 w-full h-full object-cover opacity-50" />
        <div className="relative z-10 max-w-3xl px-6 space-y-4">
          <p className="text-[11px] uppercase tracking-[0.3em] text-[#C4A16A]">Est. 1928 • Geneva</p>
          <h1 className="font-serif text-5xl sm:text-6xl font-normal">Heritage of Discreet Excellence</h1>
          <p className="text-sm text-[#E8DFD1]/90">A century of quiet architectural hospitality above Lake Geneva.</p>
        </div>
      </section>

      <section className="max-w-7xl mx-auto px-6 sm:px-8 py-20 grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
        <div className="lg:col-span-6 space-y-5">
          <p className="text-[11px] uppercase tracking-[0.28em] text-[#C4A16A]">Brand Story &amp; Philosophy</p>
          <h2 className="font-serif text-4xl text-[#292522]">Where Stone, Timber &amp; Stillness Converge</h2>
          <p className="text-sm text-[#514238] leading-relaxed">
            Founded in 1928 as a private lakeside manor for visiting diplomats, Grand Horizon Luxury Hotel was restored in 2022 into fifty serene residences crafted from local Jura limestone, hand-rubbed walnut, and warm Belgian linen.
          </p>
          <p className="text-sm text-[#514238] leading-relaxed">
            Our philosophy rejects spectacle in favor of substance: intuitive butler service, acoustically tranquil rooms, organic culinary provenance, and operational precision across every stay.
          </p>
        </div>
        <div className="lg:col-span-6">
          <img src="/images/hotel-lobby.jpg" alt="Lobby Interior" className="w-full h-96 object-cover border border-[#E8DFD1] shadow-luxury" />
        </div>
      </section>

      <section className="bg-[#292522] text-white py-20 px-6 sm:px-8">
        <div className="max-w-7xl mx-auto grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8">
          {[
            { icon: Gem, year: '1928', title: 'Lakeside Founding', desc: 'Original limestone wing commissioned as a diplomatic sanctuary.' },
            { icon: Compass, year: '1974', title: 'Culinary Expansion', desc: 'Inauguration of L’Horizon cellar and terrace dining salon.' },
            { icon: ShieldCheck, year: '2022', title: 'Architectural Restoration', desc: '50 bespoke suites & subterranean basalt spa unveiled.' },
            { icon: Award, year: '2026', title: 'Five-Star Distinction', desc: 'Recognized among Europe’s finest independent boutique hotels.' },
          ].map((h) => (
            <div key={h.year} className="border border-[#C4A16A]/30 p-6 space-y-3 bg-[#514238]/25">
              <h.icon className="w-5 h-5 text-[#C4A16A]" />
              <p className="font-serif text-3xl text-[#C4A16A]">{h.year}</p>
              <h3 className="font-serif text-xl">{h.title}</h3>
              <p className="text-xs text-[#E8DFD1]/75 leading-relaxed">{h.desc}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="max-w-7xl mx-auto px-6 sm:px-8 py-20">
        <div className="text-center max-w-xl mx-auto mb-12">
          <p className="text-[11px] uppercase tracking-[0.28em] text-[#C4A16A] mb-2">Stewardship</p>
          <h2 className="font-serif text-4xl text-[#292522]">Executive Management Team</h2>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          {leadership.map((m) => (
            <div key={m.name} className="bg-white border border-[#E8DFD1] p-6 space-y-3">
              <p className="text-[10px] uppercase tracking-[0.2em] text-[#C4A16A]">{m.role}</p>
              <h3 className="font-serif text-2xl text-[#292522]">{m.name}</h3>
              <p className="text-xs text-[#8D8983] leading-relaxed">{m.bio}</p>
            </div>
          ))}
        </div>
        <div className="text-center mt-12">
          <Button asChild>
            <Link to="/rooms">Explore Our Suites</Link>
          </Button>
        </div>
      </section>
    </div>
  );
}
