import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider } from '@/contexts/AuthContext';
import { HomePage } from '@/pages/public/HomePage';
import { RoomsPage } from '@/pages/public/RoomsPage';
import { LoginPage } from '@/pages/public/AuthPages';
import { RestaurantPage } from '@/pages/public/RestaurantPage';
import { SpaPage } from '@/pages/public/SpaPage';
import { RoomsManagementPage } from '@/pages/admin/RoomsManagementPage';
import { BillingPage } from '@/pages/admin/FinancePages';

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
      if (url.includes('/rooms') && !url.includes('/room-types')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              success: true,
              data: [
                { id: 'r1', room_number: '101', floor: 1, wing: 'East Wing', status: 'available', housekeeping_status: 'ready', category_name: 'Standard Room', base_price: '280.00', active_reservation_number: null },
                { id: 'r2', room_number: '102', floor: 1, wing: 'East Wing', status: 'occupied', housekeeping_status: 'clean', category_name: 'Deluxe Room', base_price: '420.00', active_reservation_number: 'RES-1002' },
              ],
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          )
        );
      }
      if (url.includes('/invoices')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              success: true,
              data: [
                { id: 'inv-1', invoice_number: 'INV-2026-0001', guest_name: 'Victoria Kensington', reservation_number: 'RES-2026-0001', issue_date: '2026-11-28', total_amount: '1120.00', paid_amount: '1120.00', balance_due: '0.00', status: 'paid' },
              ],
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          )
        );
      }
      if (url.includes('/spa/services')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              success: true,
              data: [
                { id: 'spa-1', name: 'Alpine Hot Stone Ritual', category: 'Massage Therapy', description: 'Warm basalt stone therapy', duration_minutes: 90, price: '280.00', image_url: '/images/spa-massage.jpg' },
              ],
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

  it('renders separated public restaurant catalog and table reservation form', async () => {
    wrapWithProviders(<RestaurantPage />);
    await waitFor(() => {
      expect(screen.getByText(/Culinary Ateliers/i)).toBeInTheDocument();
    });
    expect(screen.getByRole('button', { name: /Reserve a Table/i })).toBeInTheDocument();
  });

  it('renders luxury spa treatments catalog and booking panel', async () => {
    wrapWithProviders(<SpaPage />);
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /Alpine Hot Stone Ritual/i })).toBeInTheDocument();
    });
  });

  it('renders admin rooms management grid with search, filter, and CRUD actions', async () => {
    wrapWithProviders(<RoomsManagementPage />);
    await waitFor(() => {
      expect(screen.getByText(/Rooms Grid/i)).toBeInTheDocument();
      expect(screen.getByText('101')).toBeInTheDocument();
    });
    expect(screen.getByPlaceholderText(/Search room # or wing/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Add Room/i })).toBeInTheDocument();
  });

  it('renders admin billing ledger with search, filters, pagination, and invoice creation', async () => {
    wrapWithProviders(<BillingPage />);
    await waitFor(() => {
      expect(screen.getByText('INV-2026-0001')).toBeInTheDocument();
    });
    expect(screen.getByRole('button', { name: /Create Invoice/i })).toBeInTheDocument();
    expect(screen.getByPlaceholderText(/Search invoice #/i)).toBeInTheDocument();
  });
});
