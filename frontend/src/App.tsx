import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Toaster } from 'sonner';
import { AuthProvider, useAuth } from '@/contexts/AuthContext';
import { PublicLayout } from '@/layouts/PublicLayout';
import { AdminLayout } from '@/layouts/AdminLayout';
import { HomePage } from '@/pages/public/HomePage';
import { AboutPage } from '@/pages/public/AboutPage';
import { RoomsPage } from '@/pages/public/RoomsPage';
import { RoomDetailsPage } from '@/pages/public/RoomDetailsPage';
import { RestaurantPage } from '@/pages/public/RestaurantPage';
import { SpaPage } from '@/pages/public/SpaPage';
import { GalleryPage } from '@/pages/public/GalleryPage';
import { OffersNewsPage } from '@/pages/public/OffersNewsPage';
import { ContactPage } from '@/pages/public/ContactPage';
import { BookingConfirmationPage, BookingPage } from '@/pages/public/BookingPages';
import { ForgotPasswordPage, LoginPage, RegisterPage } from '@/pages/public/AuthPages';
import { GuestPortalPage } from '@/pages/public/GuestPortalPage';
import { DashboardPage } from '@/pages/admin/DashboardPage';
import { RoomsManagementPage, RoomTypesManagementPage } from '@/pages/admin/RoomsManagementPage';
import { ReservationsPage } from '@/pages/admin/ReservationsPage';
import { FrontDeskPage } from '@/pages/admin/FrontDeskPage';
import { GuestsPage } from '@/pages/admin/GuestsPage';
import {
  FoodMenuAdminPage,
  RestaurantOverviewPage,
  RestaurantPosPage,
  RestaurantTablesPage,
  RoomServiceAdminPage,
} from '@/pages/admin/RestaurantAdminPages';
import { KitchenDisplayPage } from '@/pages/admin/KitchenDisplayPage';
import { HousekeepingPage, MaintenancePage } from '@/pages/admin/OperationsPages';
import { AttendancePage, DepartmentsPage, EmployeesPage, PayrollPage } from '@/pages/admin/HrPages';
import { InventoryPage, PurchasesPage, SuppliersPage } from '@/pages/admin/InventoryPages';
import { BillingPage, ExpensesPage, PaymentsPage } from '@/pages/admin/FinancePages';
import { ReportsPage } from '@/pages/admin/ReportsPage';
import {
  AuditLogsAdminPage,
  EventsAdminPage,
  NotificationsAdminPage,
  ReviewsAdminPage,
  RolesAdminPage,
  SettingsAdminPage,
  SpaAdminPage,
} from '@/pages/admin/ServicesAndSystemPages';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 15_000,
      retry: 1,
    },
  },
});

function RequireStaffRoute({ permission, children }: { permission?: string; children: React.ReactNode }) {
  const { user, loading, isStaff, hasPermission } = useAuth();
  if (loading) {
    return <div className="min-h-screen flex items-center justify-center bg-[#F6F2EB] text-xs uppercase tracking-[0.2em]">Verifying Access...</div>;
  }
  if (!user) return <Navigate to="/login" replace />;
  if (!isStaff) return <Navigate to="/my-account" replace />;
  if (permission && !hasPermission(permission)) {
    return (
      <div className="bg-white border border-[#E8DFD1] p-12 text-center space-y-3">
        <h2 className="font-serif text-3xl text-[#292522]">Access Restricted</h2>
        <p className="text-xs text-[#8D8983]">Your active role does not hold permission ({permission}) for this module.</p>
      </div>
    );
  }
  return <>{children}</>;
}

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            {/* Public & Guest Website */}
            <Route element={<PublicLayout />}>
              <Route path="/" element={<HomePage />} />
              <Route path="/about" element={<AboutPage />} />
              <Route path="/rooms" element={<RoomsPage />} />
              <Route path="/rooms/:slug" element={<RoomDetailsPage />} />
              <Route path="/restaurant" element={<RestaurantPage />} />
              <Route path="/spa" element={<SpaPage />} />
              <Route path="/gallery" element={<GalleryPage />} />
              <Route path="/offers" element={<OffersNewsPage />} />
              <Route path="/news" element={<OffersNewsPage />} />
              <Route path="/contact" element={<ContactPage />} />
              <Route path="/booking" element={<BookingPage />} />
              <Route path="/booking/confirmation" element={<BookingConfirmationPage />} />
              <Route path="/login" element={<LoginPage />} />
              <Route path="/register" element={<RegisterPage />} />
              <Route path="/forgot-password" element={<ForgotPasswordPage />} />
              <Route path="/my-account/*" element={<GuestPortalPage />} />
            </Route>

            {/* Admin ERP Dashboard */}
            <Route
              path="/admin"
              element={
                <RequireStaffRoute>
                  <AdminLayout />
                </RequireStaffRoute>
              }
            >
              <Route index element={<Navigate to="/admin/dashboard" replace />} />
              <Route path="dashboard" element={<RequireStaffRoute permission="dashboard:view"><DashboardPage /></RequireStaffRoute>} />
              <Route path="reservations" element={<RequireStaffRoute permission="reservations:read"><ReservationsPage /></RequireStaffRoute>} />
              <Route path="front-desk" element={<RequireStaffRoute permission="front_desk:manage"><FrontDeskPage /></RequireStaffRoute>} />
              <Route path="rooms" element={<RequireStaffRoute permission="rooms:read"><RoomsManagementPage /></RequireStaffRoute>} />
              <Route path="room-types" element={<RequireStaffRoute permission="rooms:read"><RoomTypesManagementPage /></RequireStaffRoute>} />
              <Route path="guests" element={<RequireStaffRoute permission="guests:read"><GuestsPage /></RequireStaffRoute>} />
              <Route path="restaurant" element={<RequireStaffRoute permission="restaurant:read"><RestaurantOverviewPage /></RequireStaffRoute>} />
              <Route path="menu" element={<RequireStaffRoute permission="restaurant:read"><FoodMenuAdminPage /></RequireStaffRoute>} />
              <Route path="pos" element={<RequireStaffRoute permission="pos:operate"><RestaurantPosPage /></RequireStaffRoute>} />
              <Route path="kitchen" element={<RequireStaffRoute permission="kitchen:operate"><KitchenDisplayPage /></RequireStaffRoute>} />
              <Route path="tables" element={<RequireStaffRoute permission="restaurant:read"><RestaurantTablesPage /></RequireStaffRoute>} />
              <Route path="room-service" element={<RequireStaffRoute permission="room_service:read"><RoomServiceAdminPage /></RequireStaffRoute>} />
              <Route path="housekeeping" element={<RequireStaffRoute permission="housekeeping:read"><HousekeepingPage /></RequireStaffRoute>} />
              <Route path="employees" element={<RequireStaffRoute permission="employees:read"><EmployeesPage /></RequireStaffRoute>} />
              <Route path="departments" element={<RequireStaffRoute permission="employees:read"><DepartmentsPage /></RequireStaffRoute>} />
              <Route path="attendance" element={<RequireStaffRoute permission="employees:read"><AttendancePage /></RequireStaffRoute>} />
              <Route path="payroll" element={<RequireStaffRoute permission="payroll:manage"><PayrollPage /></RequireStaffRoute>} />
              <Route path="inventory" element={<RequireStaffRoute permission="inventory:read"><InventoryPage /></RequireStaffRoute>} />
              <Route path="suppliers" element={<RequireStaffRoute permission="inventory:read"><SuppliersPage /></RequireStaffRoute>} />
              <Route path="purchases" element={<RequireStaffRoute permission="inventory:read"><PurchasesPage /></RequireStaffRoute>} />
              <Route path="billing" element={<RequireStaffRoute permission="billing:read"><BillingPage /></RequireStaffRoute>} />
              <Route path="payments" element={<RequireStaffRoute permission="billing:read"><PaymentsPage /></RequireStaffRoute>} />
              <Route path="expenses" element={<RequireStaffRoute permission="expenses:manage"><ExpensesPage /></RequireStaffRoute>} />
              <Route path="reports" element={<RequireStaffRoute permission="reports:view"><ReportsPage /></RequireStaffRoute>} />
              <Route path="maintenance" element={<RequireStaffRoute permission="maintenance:read"><MaintenancePage /></RequireStaffRoute>} />
              <Route path="spa" element={<RequireStaffRoute permission="spa:manage"><SpaAdminPage /></RequireStaffRoute>} />
              <Route path="events" element={<RequireStaffRoute permission="events:manage"><EventsAdminPage /></RequireStaffRoute>} />
              <Route path="reviews" element={<RequireStaffRoute permission="reviews:manage"><ReviewsAdminPage /></RequireStaffRoute>} />
              <Route path="notifications" element={<RequireStaffRoute permission="notifications:read"><NotificationsAdminPage /></RequireStaffRoute>} />
              <Route path="roles" element={<RequireStaffRoute permission="roles:manage"><RolesAdminPage /></RequireStaffRoute>} />
              <Route path="audit-logs" element={<RequireStaffRoute permission="audit_logs:read"><AuditLogsAdminPage /></RequireStaffRoute>} />
              <Route path="settings" element={<RequireStaffRoute permission="settings:manage"><SettingsAdminPage /></RequireStaffRoute>} />
            </Route>

            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
          <Toaster richColors position="top-right" />
        </BrowserRouter>
      </AuthProvider>
    </QueryClientProvider>
  );
}

export default App;
