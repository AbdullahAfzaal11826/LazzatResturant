import { BrowserRouter, Navigate, Outlet, Route, Routes } from 'react-router-dom';
import { CartDrawer } from './components/CartDrawer';
import { Footer } from './components/Footer';
import { Navbar } from './components/Navbar';
import { SeoManager } from './components/SeoManager';
import { AuthProvider } from './context/AuthContext';
import { StoreProvider, useStore } from './context/StoreContext';
import { ThemeProvider } from './context/ThemeContext';
import { isAdminSubdomain } from './lib/portal';
import { AboutPage } from './pages/AboutPage';
import { AccountPage } from './pages/AccountPage';
import { AdminDashboardPage } from './pages/AdminDashboardPage';
import { AdminLoginPage } from './pages/AdminLoginPage';
import {
  ForgotPasswordPage,
  LoginPage,
  RegisterPage,
  ResetPasswordPage,
} from './pages/AuthPages';
import { CartPage } from './pages/CartPage';
import { CheckoutPage } from './pages/CheckoutPage';
import { ContactPage } from './pages/ContactPage';
import { GalleryPage } from './pages/GalleryPage';
import { HomePage } from './pages/HomePage';
import { MenuPage } from './pages/MenuPage';
import { OrderTrackingPage } from './pages/OrderTrackingPage';
import { ReservationsPage } from './pages/ReservationsPage';

function ToastBanner() {
  const { toastMessage } = useStore();
  if (!toastMessage) return null;
  return (
    <div className="no-print fixed bottom-5 right-5 z-50 px-4 py-3 rounded-xl bg-white dark:bg-[#171717] border border-[#9A6B16]/60 dark:border-[#D4A64A]/60 text-xs font-medium text-[#181411] dark:text-white shadow-xl">
      {toastMessage}
    </div>
  );
}

function PublicLayout() {
  const { supabaseConfigured, schemaReady, loadingStore, storeError } = useStore();
  return (
    <div className="min-h-screen flex flex-col bg-[#FAF7F2] text-[#181411] dark:bg-[#0B0B0B] dark:text-white transition-colors">
      <Navbar />
      <CartDrawer />
      {!loadingStore && (!supabaseConfigured || !schemaReady) && (
        <div className="bg-[#710D16]/90 dark:bg-[#710D16]/40 border-b border-[#D4A64A]/40 px-4 py-2.5 text-center text-xs text-white dark:text-[#E7DCCB]">
          {!supabaseConfigured ? (
            <>
              Supabase database connection pending setup. Add your Supabase environment keys and run migrations{' '}
              <span className="font-mono text-[#D4A64A]">001–007</span> (see{' '}
              <span className="font-mono text-[#D4A64A]">SUPABASE_SETUP.md</span>) to enable live menu, ordering, and accounts.
            </>
          ) : storeError?.toLowerCase().includes('permission denied') ? (
            <>
              Supabase tables detected, awaiting role privilege grants. Run{' '}
              <span className="font-mono text-[#D4A64A]">006_grant_permissions.sql</span> in your Supabase SQL Editor to enable live menu, ordering, and accounts.
            </>
          ) : (
            <>
              Supabase connected, awaiting database schema. Run migrations{' '}
              <span className="font-mono text-[#D4A64A]">001_initial_schema.sql</span> through{' '}
              <span className="font-mono text-[#D4A64A]">007_inventory_customization_favorites.sql</span> in your Supabase SQL Editor.
            </>
          )}
        </div>
      )}
      <main className="flex-1">
        <Outlet />
      </main>
      <Footer />
      <ToastBanner />
    </div>
  );
}

function AdminPortalRoutes() {
  return (
    <Routes>
      <Route path="/login" element={<AdminLoginPage />} />
      <Route path="/admin/login" element={<AdminLoginPage />} />
      <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      <Route path="/reset-password" element={<ResetPasswordPage />} />
      <Route
        path="/"
        element={
          <>
            <AdminDashboardPage />
            <ToastBanner />
          </>
        }
      />
      <Route
        path="/admin"
        element={
          <>
            <AdminDashboardPage />
            <ToastBanner />
          </>
        }
      />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default function App() {
  const adminPortalOnly = isAdminSubdomain();

  return (
    <BrowserRouter>
      <ThemeProvider>
        <AuthProvider>
          <StoreProvider>
            <SeoManager />
            {adminPortalOnly ? (
              <AdminPortalRoutes />
            ) : (
              <Routes>
                <Route element={<PublicLayout />}>
                  <Route path="/" element={<HomePage />} />
                  <Route path="/menu" element={<MenuPage />} />
                  <Route path="/about" element={<AboutPage />} />
                  <Route path="/gallery" element={<GalleryPage />} />
                  <Route path="/reservations" element={<ReservationsPage />} />
                  <Route path="/contact" element={<ContactPage />} />
                  <Route path="/track" element={<OrderTrackingPage />} />
                  <Route path="/cart" element={<CartPage />} />
                  <Route path="/checkout" element={<CheckoutPage />} />
                  <Route path="/login" element={<LoginPage />} />
                  <Route path="/register" element={<RegisterPage />} />
                  <Route path="/forgot-password" element={<ForgotPasswordPage />} />
                  <Route path="/reset-password" element={<ResetPasswordPage />} />
                  <Route path="/account" element={<AccountPage />} />
                </Route>
                <Route path="/admin/login" element={<AdminLoginPage />} />
                <Route
                  path="/admin"
                  element={
                    <>
                      <AdminDashboardPage />
                      <ToastBanner />
                    </>
                  }
                />
              </Routes>
            )}
          </StoreProvider>
        </AuthProvider>
      </ThemeProvider>
    </BrowserRouter>
  );
}
