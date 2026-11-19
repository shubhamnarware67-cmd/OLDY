import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { AuthProvider } from '@/lib/auth';
import { I18nProvider } from '@/lib/i18n-provider';
import { Header } from '@/components/Header';
import { Footer } from '@/components/Footer';
import { HomePage } from '@/pages/HomePage';
import { BrowsePage } from '@/pages/BrowsePage';
import { ListingDetailPage } from '@/pages/ListingDetailPage';
import { AuthPage } from '@/pages/AuthPage';
import { ResetPasswordPage } from '@/pages/ResetPasswordPage';
import { ProfilePage } from '@/pages/ProfilePage';
import { useParams } from 'react-router-dom';

function ProfileRoute() {
  const { tab } = useParams<{ tab: string }>();
  const valid = ['overview', 'listings', 'favorites', 'reviews', 'edit', 'security'];
  return <ProfilePage initialTab={valid.includes(tab ?? '') ? (tab as any) : undefined} />;
}
import { SellPage } from '@/pages/SellPage';
import { FavoritesPage } from '@/pages/FavoritesPage';
import { DashboardPage } from '@/pages/DashboardPage';
import { MessagesPage } from '@/pages/MessagesPage';
import { NotFoundPage } from '@/pages/NotFoundPage';
import { BoostCheckoutPage } from '@/pages/BoostCheckoutPage';
import { AdminLayout, AdminIndexRedirect } from '@/pages/admin/AdminLayout';
import { AdminDashboardPage } from '@/pages/admin/AdminDashboardPage';
import { AdminListingsPage } from '@/pages/admin/AdminListingsPage';
import { AdminUsersPage } from '@/pages/admin/AdminUsersPage';
import { AdminReportsPage } from '@/pages/admin/AdminReportsPage';
import { AdminCategoriesPage } from '@/pages/admin/AdminCategoriesPage';
import { AdminAuditLogPage } from '@/pages/admin/AdminAuditLogPage';
import { AdminSettingsPage } from '@/pages/admin/AdminSettingsPage';
import { AdminCouponsPage } from '@/pages/admin/AdminCouponsPage';
import { AdminSupportPage } from '@/pages/admin/AdminSupportPage';
import { AdminBannersPage } from '@/pages/admin/AdminBannersPage';
import { AdminStaffPage } from '@/pages/admin/AdminStaffPage';

export default function App() {
  return (
    <I18nProvider>
      <AuthProvider>
        <BrowserRouter>
          <div className="min-h-screen flex flex-col">
            <Header />
            <main className="flex-1">
              <Routes>
                <Route path="/" element={<HomePage />} />
                <Route path="/browse" element={<BrowsePage />} />
                <Route path="/listing/:id" element={<ListingDetailPage />} />
                <Route path="/login" element={<AuthPage mode="login" />} />
                <Route path="/signup" element={<AuthPage mode="signup" />} />
                <Route path="/reset-password" element={<ResetPasswordPage />} />
                <Route path="/profile" element={<ProfileRoute />} />
                <Route path="/profile/:tab" element={<ProfileRoute />} />
                <Route path="/sell" element={<SellPage />} />
                <Route path="/favorites" element={<FavoritesPage />} />
                <Route path="/dashboard" element={<DashboardPage />} />
                <Route path="/messages" element={<MessagesPage />} />
                <Route path="/boost" element={<BoostCheckoutPage />} />
                <Route path="/boost/:listing" element={<BoostCheckoutPage />} />
                <Route path="/admin" element={<AdminLayout />}>
                  <Route index element={<AdminDashboardPage />} />
                  <Route path="listings" element={<AdminListingsPage />} />
                  <Route path="users" element={<AdminUsersPage />} />
                  <Route path="reports" element={<AdminReportsPage />} />
                  <Route path="categories" element={<AdminCategoriesPage />} />
                  <Route path="coupons" element={<AdminCouponsPage />} />
                  <Route path="support" element={<AdminSupportPage />} />
                  <Route path="banners" element={<AdminBannersPage />} />
                  <Route path="audit" element={<AdminAuditLogPage />} />
                  <Route path="staff" element={<AdminStaffPage />} />
                  <Route path="settings" element={<AdminSettingsPage />} />
                </Route>
                <Route path="*" element={<NotFoundPage />} />
              </Routes>
            </main>
            <Footer />
          </div>
        </BrowserRouter>
      </AuthProvider>
    </I18nProvider>
  );
}
