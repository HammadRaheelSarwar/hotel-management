import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider } from '@/contexts/AuthContext';
import { HomePage } from '@/pages/public/HomePage';
import { RoomsPage } from '@/pages/public/RoomsPage';
import { LoginPage } from '@/pages/public/AuthPages';

function wrapWithProviders(ui: React.ReactElement) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <AuthProvider>
        <MemoryRouter>{ui}</MemoryRouter>
      </AuthProvider>
    </QueryClientProvider>
  );
}

describe('Grand Horizon Frontend Integration Tests', () => {
  beforeEach(() => {
    globalThis.fetch = vi.fn().mockImplementation((url: string) => {
      if (url.includes('/room-types')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              success: true,
              data: [
                {
                  id: 'rt-1',
                  name: 'Presidential Suite',
                  slug: 'presidential-suite',
                  short_description: 'Private sky residence',
                  description: 'Luxury suite',
                  base_price: '2400.00',
                  max_adults: 4,
                  max_children: 3,
                  bed_configuration: '2 King Bedrooms',
                  size_sqm: 195,
                  featured: true,
                  image_url: '/images/presidential-suite.jpg',
                  total_rooms: 3,
                  amenities: [{ id: 'a1', name: 'Private Butler', slug: 'butler' }],
                },
              ],
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          )
        );
      }
      if (url.includes('/hotels/public')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              success: true,
              data: { hotel: null, offers: [], reviews: [], spaServices: [], news: [], restaurants: [] },
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          )
        );
      }
      if (url.includes('/menu')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({ success: true, data: { categories: [], items: [] } }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          )
        );
      }
      if (url.includes('/demo-accounts')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              success: true,
              data: [{ email: 'admin@grandhorizonhotel.com', full_name: 'Alexander Sterling', role_name: 'Super Admin', role_slug: 'super_admin' }],
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          )
        );
      }
      return Promise.resolve(new Response(JSON.stringify({ success: true, data: [] }), { status: 200 }));
    }) as unknown as typeof fetch;
  });

  it('renders luxury homepage hero and booking availability bar', async () => {
    wrapWithProviders(<HomePage />);
    expect(screen.getByText(/Quiet Architectural Luxury Above the Lake/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Check Availability/i })).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByText('Presidential Suite')).toBeInTheDocument();
    });
  });

  it('renders searchable rooms catalog with category cards', async () => {
    wrapWithProviders(<RoomsPage />);
    await waitFor(() => {
      expect(screen.getByText('Presidential Suite')).toBeInTheDocument();
    });
    expect(screen.getByPlaceholderText(/Search suite/i)).toBeInTheDocument();
  });

  it('renders login form and development demo role selector', async () => {
    wrapWithProviders(<LoginPage />);
    expect(screen.getByRole('heading', { name: /Sign In/i })).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByText('Super Admin')).toBeInTheDocument();
    });
  });
});
