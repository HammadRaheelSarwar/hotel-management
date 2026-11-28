import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Sparkles, Calendar } from 'lucide-react';
import { apiRequest } from '@/services/api';
import { formatDate } from '@/lib/utils';
import { Button } from '@/components/ui/button';

interface PublicCatalog {
  offers: Array<{
    id: string;
    title: string;
    subtitle: string;
    description: string;
    offer_type: string;
    discount_percentage: string;
    promo_code: string;
    valid_to: string;
    image_url: string;
    terms: string;
  }>;
  news: Array<{
    id: string;
    title: string;
    excerpt: string;
    content: string;
    category: string;
    image_url: string;
    author_name: string;
    published_at: string;
  }>;
}

export function OffersNewsPage() {
  const { data } = useQuery({
    queryKey: ['public-catalog'],
    queryFn: () => apiRequest<PublicCatalog>('/hotels/public'),
  });

  return (
    <div className="bg-[#F6F2EB] min-h-screen pb-20">
      <section className="bg-[#292522] text-white py-16 px-6 sm:px-8 border-b border-[#C4A16A]/30">
        <div className="max-w-7xl mx-auto">
          <p className="text-[11px] uppercase tracking-[0.3em] text-[#C4A16A] mb-2">Dispatches &amp; Privileges</p>
          <h1 className="font-serif text-4xl sm:text-5xl">Hotel News &amp; Seasonal Offers</h1>
        </div>
      </section>

      <div className="max-w-7xl mx-auto px-6 sm:px-8 pt-14 space-y-20">
        <section className="space-y-8">
          <div>
            <p className="text-[11px] uppercase tracking-[0.28em] text-[#C4A16A]">Curated Packages</p>
            <h2 className="font-serif text-4xl text-[#292522]">Seasonal Offers &amp; Dining Privileges</h2>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-7">
            {(data?.offers || []).map((offer) => (
              <div key={offer.id} className="bg-white border border-[#E8DFD1] flex flex-col overflow-hidden">
                <img src={offer.image_url || '/images/spa-sanctuary.jpg'} alt={offer.title} className="w-full h-52 object-cover" />
                <div className="p-6 flex-1 flex flex-col justify-between space-y-4">
                  <div className="space-y-2">
                    <span className="inline-flex items-center gap-1 text-[10px] uppercase tracking-[0.18em] text-[#C4A16A]">
                      <Sparkles className="w-3 h-3" /> {offer.offer_type} • {offer.discount_percentage}% Savings
                    </span>
                    <h3 className="font-serif text-2xl text-[#292522]">{offer.title}</h3>
                    <p className="text-xs font-medium text-[#514238]">{offer.subtitle}</p>
                    <p className="text-xs text-[#8D8983] leading-relaxed">{offer.description}</p>
                    <p className="text-[11px] text-[#514238] pt-1">
                      Promo Code: <strong className="text-[#292522]">{offer.promo_code}</strong> • Valid until {formatDate(offer.valid_to)}
                    </p>
                  </div>
                  <Button asChild className="w-full">
                    <Link to={`/booking?promo=${offer.promo_code}`}>Book With {offer.promo_code}</Link>
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="space-y-8 border-t border-[#E8DFD1] pt-14">
          <div>
            <p className="text-[11px] uppercase tracking-[0.28em] text-[#C4A16A]">The Journal</p>
            <h2 className="font-serif text-4xl text-[#292522]">Hotel Announcements &amp; Events</h2>
          </div>
          <div className="space-y-8">
            {(data?.news || []).map((article) => (
              <article key={article.id} className="bg-white border border-[#E8DFD1] grid grid-cols-1 md:grid-cols-12 overflow-hidden">
                <img src={article.image_url || '/images/banquet-hall.jpg'} alt={article.title} className="md:col-span-4 w-full h-64 md:h-full object-cover" />
                <div className="md:col-span-8 p-8 space-y-3">
                  <div className="flex items-center gap-4 text-[10px] uppercase tracking-[0.2em] text-[#C4A16A]">
                    <span>{article.category}</span>
                    <span className="text-[#8D8983] flex items-center gap-1">
                      <Calendar className="w-3 h-3" /> {formatDate(article.published_at)}
                    </span>
                  </div>
                  <h3 className="font-serif text-3xl text-[#292522]">{article.title}</h3>
                  <p className="text-sm text-[#514238] leading-relaxed">{article.content}</p>
                  <p className="text-xs text-[#8D8983] pt-2">By {article.author_name}</p>
                </div>
              </article>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
