import React, { useEffect, useState } from 'react';
import { Link, Outlet, useLocation } from 'react-router-dom';
import { Menu, X, User, ShieldCheck, MapPin, Phone, Mail } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/contexts/AuthContext';
import { apiRequest } from '@/services/api';
import { cn } from '@/lib/utils';

const NAV_LINKS = [
  { label: 'Home', to: '/' },
  { label: 'About', to: '/about' },
  { label: 'Rooms & Suites', to: '/rooms' },
  { label: 'Restaurant', to: '/restaurant' },
  { label: 'Spa', to: '/spa' },
  { label: 'Gallery', to: '/gallery' },
  { label: 'News', to: '/news' },
  { label: 'Contact', to: '/contact' },
];

export function PublicLayout() {
  const { pathname } = useLocation();
  const { user, isStaff } = useAuth();
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [newsletterEmail, setNewsletterEmail] = useState('');
  const [submittingNews, setSubmittingNews] = useState(false);

  const isHome = pathname === '/';

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 40);
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    setMobileOpen(false);
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, [pathname]);

  const handleNewsletter = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newsletterEmail.trim()) return;
    setSubmittingNews(true);
    try {
      await apiRequest('/public/newsletter', {
        method: 'POST',
        body: JSON.stringify({ email: newsletterEmail }),
      });
      toast.success('Subscribed to Grand Horizon private dispatches.');
      setNewsletterEmail('');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to subscribe');
    } finally {
      setSubmittingNews(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F6F2EB] text-[#292522]">
      <header
        className={cn(
          'fixed top-0 left-0 right-0 z-40 transition-all duration-300',
          isHome && !scrolled
            ? 'bg-gradient-to-b from-[#292522]/85 via-[#292522]/45 to-transparent text-white py-5'
            : 'bg-[#292522]/95 backdrop-blur-md text-white border-b border-[#C4A16A]/25 py-3.5 shadow-luxury'
        )}
      >
        <div className="max-w-7xl mx-auto px-5 sm:px-8 flex items-center justify-between gap-4">
          <Link to="/" className="flex flex-col items-start group shrink-0">
            <span className="text-[10px] uppercase tracking-[0.35em] text-[#C4A16A]">Geneva • Est. 1928</span>
            <span className="font-serif text-xl sm:text-2xl tracking-[0.08em] font-medium text-white group-hover:text-[#C4A16A] transition-colors">
              GRAND HORIZON
            </span>
          </Link>

          <nav className="hidden lg:flex items-center gap-6">
            {NAV_LINKS.map((link) => {
              const active = pathname === link.to || (link.to !== '/' && pathname.startsWith(link.to));
              return (
                <Link
                  key={link.to}
                  to={link.to}
                  className={cn(
                    'text-[11px] uppercase nav-tracking font-medium transition-colors pb-1 border-b',
                    active
                      ? 'text-[#C4A16A] border-[#C4A16A]'
                      : 'text-white/90 border-transparent hover:text-[#C4A16A]'
                  )}
                >
                  {link.label}
                </Link>
              );
            })}
          </nav>

          <div className="hidden lg:flex items-center gap-3 shrink-0">
            {user ? (
              <>
                {isStaff && (
                  <Link
                    to="/admin/dashboard"
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-[#C4A16A]/60 text-[10px] uppercase tracking-[0.16em] text-[#C4A16A] hover:bg-[#C4A16A] hover:text-white transition-colors"
                  >
                    <ShieldCheck className="w-3.5 h-3.5" /> ERP Portal
                  </Link>
                )}
                <Link
                  to="/my-account"
                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#C4A16A] text-white text-[10px] uppercase tracking-[0.16em] hover:bg-[#A4824E] transition-colors"
                >
                  <User className="w-3.5 h-3.5" /> {user.fullName.split(' ')[0]}
                </Link>
              </>
            ) : (
              <>
                <Link
                  to="/login"
                  className="px-3 py-2 text-[10px] uppercase tracking-[0.16em] text-white/90 hover:text-[#C4A16A] transition-colors"
                >
                  Sign In
                </Link>
                <Link
                  to="/booking"
                  className="px-4 py-2 bg-[#C4A16A] text-white text-[10px] uppercase tracking-[0.16em] hover:bg-[#A4824E] transition-colors"
                >
                  Reserve
                </Link>
              </>
            )}
          </div>

          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            className="lg:hidden p-2 text-white hover:text-[#C4A16A]"
            aria-label="Toggle Menu"
          >
            {mobileOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
          </button>
        </div>

        {mobileOpen && (
          <div className="lg:hidden bg-[#292522] border-t border-[#C4A16A]/25 px-6 py-5 space-y-3">
            {NAV_LINKS.map((link) => (
              <Link
                key={link.to}
                to={link.to}
                className="block py-2 text-xs uppercase tracking-[0.18em] text-white/90 hover:text-[#C4A16A] border-b border-white/10"
              >
                {link.label}
              </Link>
            ))}
            <div className="pt-3 flex flex-wrap gap-3">
              {user ? (
                <>
                  <Link
                    to="/my-account"
                    className="px-4 py-2 bg-[#C4A16A] text-white text-xs uppercase tracking-widest"
                  >
                    Guest Portal
                  </Link>
                  {isStaff && (
                    <Link
                      to="/admin/dashboard"
                      className="px-4 py-2 border border-[#C4A16A] text-[#C4A16A] text-xs uppercase tracking-widest"
                    >
                      Admin ERP
                    </Link>
                  )}
                </>
              ) : (
                <>
                  <Link
                    to="/login"
                    className="px-4 py-2 border border-white/30 text-white text-xs uppercase tracking-widest"
                  >
                    Sign In
                  </Link>
                  <Link
                    to="/booking"
                    className="px-4 py-2 bg-[#C4A16A] text-white text-xs uppercase tracking-widest"
                  >
                    Book Stay
                  </Link>
                </>
              )}
            </div>
          </div>
        )}
      </header>

      <main className={cn('flex-1', !isHome && 'pt-20')}>
        <Outlet />
      </main>

      <footer className="bg-[#292522] text-[#E8DFD1] border-t border-[#C4A16A]/30">
        <div className="max-w-7xl mx-auto px-6 sm:px-8 py-16 grid grid-cols-1 md:grid-cols-12 gap-10">
          <div className="md:col-span-4 space-y-4">
            <p className="text-[10px] uppercase tracking-[0.35em] text-[#C4A16A]">Grand Horizon Luxury Hotel</p>
            <h3 className="font-serif text-3xl text-white">Architectural Serenity &amp; Timeless Hospitality</h3>
            <p className="text-sm text-[#8D8983] leading-relaxed">
              Fifty sculpted suites, two culinary ateliers, and a subterranean basalt thermal sanctuary overlooking Lake Geneva.
            </p>
            <div className="space-y-1.5 text-xs text-[#E8DFD1]/80 pt-2">
              <p className="flex items-center gap-2"><MapPin className="w-3.5 h-3.5 text-[#C4A16A]" /> 480 Avenue des Nations, 1202 Geneva</p>
              <p className="flex items-center gap-2"><Phone className="w-3.5 h-3.5 text-[#C4A16A]" /> +41 22 819 4000</p>
              <p className="flex items-center gap-2"><Mail className="w-3.5 h-3.5 text-[#C4A16A]" /> concierge@grandhorizonhotel.com</p>
            </div>
          </div>

          <div className="md:col-span-2 space-y-3">
            <h4 className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#C4A16A]">Residences</h4>
            <ul className="space-y-2 text-xs text-[#E8DFD1]/80">
              <li><Link to="/rooms" className="hover:text-[#C4A16A]">Rooms &amp; Suites</Link></li>
              <li><Link to="/booking" className="hover:text-[#C4A16A]">Check Availability</Link></li>
              <li><Link to="/offers" className="hover:text-[#C4A16A]">Seasonal Offers</Link></li>
              <li><Link to="/my-account" className="hover:text-[#C4A16A]">Guest Portal</Link></li>
            </ul>
          </div>

          <div className="md:col-span-2 space-y-3">
            <h4 className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#C4A16A]">Experiences</h4>
            <ul className="space-y-2 text-xs text-[#E8DFD1]/80">
              <li><Link to="/restaurant" className="hover:text-[#C4A16A]">Signature Dining</Link></li>
              <li><Link to="/spa" className="hover:text-[#C4A16A]">Thermal Spa</Link></li>
              <li><Link to="/gallery" className="hover:text-[#C4A16A]">Photo Gallery</Link></li>
              <li><Link to="/about" className="hover:text-[#C4A16A]">Our Heritage</Link></li>
            </ul>
          </div>

          <div className="md:col-span-4 space-y-4">
            <h4 className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#C4A16A]">Private Dispatches</h4>
            <p className="text-xs text-[#8D8983] leading-relaxed">
              Receive seasonal suite invitations, private tasting announcements, and thermal wellness retreats.
            </p>
            <form onSubmit={handleNewsletter} className="flex gap-0">
              <input
                type="email"
                required
                value={newsletterEmail}
                onChange={(e) => setNewsletterEmail(e.target.value)}
                placeholder="Your email address"
                className="flex-1 bg-[#514238]/50 border border-[#C4A16A]/40 px-4 py-2.5 text-xs text-white placeholder:text-[#8D8983] focus:outline-none focus:border-[#C4A16A]"
              />
              <button
                type="submit"
                disabled={submittingNews}
                className="px-5 py-2.5 bg-[#C4A16A] text-white text-[10px] uppercase tracking-[0.18em] hover:bg-[#A4824E] transition-colors disabled:opacity-50"
              >
                {submittingNews ? '...' : 'Join'}
              </button>
            </form>
          </div>
        </div>
        <div className="border-t border-white/10 py-5 px-6 sm:px-8 max-w-7xl mx-auto flex flex-col sm:flex-row justify-between items-center gap-3 text-[11px] text-[#8D8983]">
          <p>&copy; {new Date().getFullYear()} Grand Horizon Luxury Hotel. All rights reserved.</p>
          <div className="flex items-center gap-5">
            <Link to="/contact" className="hover:text-[#C4A16A]">Concierge</Link>
            <Link to="/news" className="hover:text-[#C4A16A]">Journal</Link>
            <Link to="/login" className="hover:text-[#C4A16A]">Staff &amp; Guest Access</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
