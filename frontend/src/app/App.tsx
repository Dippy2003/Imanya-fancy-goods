import React, { Suspense, lazy, useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { RouteSeo } from '../seo/RouteSeo';
import { AuthProvider } from '../features/auth/AuthContext';
import { CartProvider } from '../features/cart/CartContext';
import { WishlistProvider } from '../features/wishlist/WishlistContext';
import { ProtectedRoute } from '../features/auth/ProtectedRoute';
import { ErrorBoundary } from '../components/ui/ErrorBoundary';
import { NotFoundPage } from '../components/ui/NotFoundPage';
import { ThemeProvider } from '../features/settings/ThemeContext';
import { SettingsPage } from '../features/settings/SettingsPage';

// Layouts
import { StorefrontLayout } from '../layouts/StorefrontLayout';
import { AdminLayout } from '../layouts/AdminLayout';
import { AuthLayout } from '../layouts/AuthLayout';

// Core Customer Storefront & Portal (eagerly loaded for fast first contentful paint)
import { CustomerDashboardPage } from '../features/customer/CustomerDashboardPage';

// Lazy-loaded SEO product & category landing pages
const ProductPage = lazy(() => import('../features/storefront/ProductPage').then(m => ({ default: m.ProductPage })));
const CategoryPage = lazy(() => import('../features/storefront/CategoryPage').then(m => ({ default: m.CategoryPage })));

// Lazy-loaded information pages
const FaqPage = lazy(() => import('../features/info/InfoPages').then(m => ({ default: m.FaqPage })));
const ShippingInfoPage = lazy(() => import('../features/info/InfoPages').then(m => ({ default: m.ShippingInfoPage })));
const AboutPage = lazy(() => import('../features/info/InfoPages').then(m => ({ default: m.AboutPage })));

// Lazy-loaded Authentication Pages
const LoginPage = lazy(() => import('../features/auth/LoginPage').then(m => ({ default: m.LoginPage })));
const RegisterPage = lazy(() => import('../features/auth/RegisterPage').then(m => ({ default: m.RegisterPage })));
const ForgotPasswordPage = lazy(() => import('../features/auth/ForgotPasswordPage').then(m => ({ default: m.ForgotPasswordPage })));

// Lazy-loaded Cart, Guest Checkout & Order Confirmation Pages
const CartPage = lazy(() => import('../features/cart/CartPage').then(m => ({ default: m.CartPage })));
const GuestCheckoutPage = lazy(() => import('../features/cart/GuestCheckoutPage').then(m => ({ default: m.GuestCheckoutPage })));
const OrderConfirmationPage = lazy(() => import('../features/cart/OrderConfirmationPage').then(m => ({ default: m.OrderConfirmationPage })));

// Lazy-loaded Administrative Management Pages
const DashboardPage = lazy(() => import('../features/dashboard/DashboardPage').then(m => ({ default: m.DashboardPage })));
const ProductListPage = lazy(() => import('../features/catalog/ProductListPage').then(m => ({ default: m.ProductListPage })));
const CategoryListPage = lazy(() => import('../features/catalog/CategoryListPage').then(m => ({ default: m.CategoryListPage })));
const InventoryPage = lazy(() => import('../features/inventory/InventoryPage').then(m => ({ default: m.InventoryPage })));
const SupplierListPage = lazy(() => import('../features/suppliers/SupplierListPage').then(m => ({ default: m.SupplierListPage })));
const PurchaseOrderListPage = lazy(() => import('../features/procurement/PurchaseOrderListPage').then(m => ({ default: m.PurchaseOrderListPage })));
const OrderListPage = lazy(() => import('../features/orders/OrderListPage').then(m => ({ default: m.OrderListPage })));
const CustomerListPage = lazy(() => import('../features/customers/CustomerListPage').then(m => ({ default: m.CustomerListPage })));
const UserListPage = lazy(() => import('../features/users/UserListPage').then(m => ({ default: m.UserListPage })));
const AuditLogPage = lazy(() => import('../features/audit/AuditLogPage').then(m => ({ default: m.AuditLogPage })));
const ReportsPage = lazy(() => import('../features/reports/ReportsPage').then(m => ({ default: m.ReportsPage })));

// Graceful Loading Indicator for Lazy Route Chunks
const RouteLoadingFallback: React.FC = () => (
  <div className="min-h-[50vh] flex flex-col items-center justify-center p-8">
    <div className="h-10 w-10 rounded-full border-3 border-[#2C6291]/20 border-t-[#2C6291] animate-spin mb-3" />
    <p className="text-xs font-semibold text-slate-500 tracking-wide uppercase">Loading page...</p>
  </div>
);

const ScrollToTop: React.FC = () => {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, [pathname]);
  return null;
};

/** Permanently sends duplicate URLs to their canonical page, keeping any query string. */
const RedirectTo: React.FC<{ to: string }> = ({ to }) => {
  const { search } = useLocation();
  return <Navigate to={{ pathname: to, search }} replace />;
};

export const App: React.FC = () => {
  return (
    <ThemeProvider>
    <ErrorBoundary>
      <BrowserRouter
        future={{
          v7_startTransition: true,
          v7_relativeSplatPath: true,
        }}
      >
        <ScrollToTop />
        <RouteSeo />
        <AuthProvider>
          <CartProvider>
            <WishlistProvider>
              <Suspense fallback={<RouteLoadingFallback />}>
                <Routes>
                {/* Customer Storefront & Portal Routes */}
                <Route element={<StorefrontLayout />}>
                  <Route path="/" element={<CustomerDashboardPage defaultTab="home" />} />
                  <Route path="/home" element={<RedirectTo to="/" />} />
                  <Route path="/shop" element={<CustomerDashboardPage defaultTab="shop" />} />
                  <Route path="/products" element={<RedirectTo to="/shop" />} />
                  <Route path="/categories" element={<CustomerDashboardPage defaultTab="categories" />} />
                  <Route path="/products/:slug" element={<ProductPage />} />
                  <Route path="/categories/:slug" element={<CategoryPage />} />
                  <Route path="/faq" element={<FaqPage />} />
                  <Route path="/shipping" element={<ShippingInfoPage />} />
                  <Route path="/about" element={<AboutPage />} />
                  <Route path="/orders" element={<CustomerDashboardPage defaultTab="orders" />} />
                  <Route path="/membership" element={<CustomerDashboardPage defaultTab="membership" />} />
                  <Route path="/profile" element={<CustomerDashboardPage defaultTab="profile" />} />
                  <Route path="/settings" element={<SettingsPage />} />
                  <Route path="/settings/:section" element={<SettingsPage />} />
                  <Route path="/customer/dashboard" element={<CustomerDashboardPage defaultTab="shop" />} />
                  <Route path="/cart" element={<CartPage />} />
                  <Route path="/checkout" element={<GuestCheckoutPage />} />
                  <Route path="/order-confirmation/:orderNumber" element={<OrderConfirmationPage />} />
                  <Route path="/track-order" element={<OrderConfirmationPage />} />
                </Route>

                {/* Authentication Gateway */}
                <Route element={<AuthLayout />}>
                  <Route path="/login" element={<LoginPage />} />
                  <Route path="/register" element={<RegisterPage />} />
                  <Route path="/forgot-password" element={<ForgotPasswordPage />} />
                </Route>

                {/* Administrative Management Portal */}
                <Route element={<ProtectedRoute allowedRoles={['Super Administrator', 'Inventory Manager', 'Order Manager']} />}>
                  <Route element={<AdminLayout />}>
                    <Route path="/admin/dashboard" element={<DashboardPage />} />
                    <Route path="/admin/products" element={<ProductListPage />} />
                    <Route path="/admin/categories" element={<CategoryListPage />} />
                    <Route path="/admin/inventory" element={<InventoryPage />} />
                    <Route path="/admin/suppliers" element={<SupplierListPage />} />
                    <Route path="/admin/procurement" element={<PurchaseOrderListPage />} />
                    <Route path="/admin/orders" element={<OrderListPage />} />
                    <Route path="/admin/reports" element={<ReportsPage />} />
                    <Route path="/admin/customers" element={<CustomerListPage />} />
                    <Route path="/admin/audit" element={<AuditLogPage />} />
                    <Route path="/admin/settings" element={<SettingsPage />} />
                    <Route path="/admin/settings/:section" element={<SettingsPage />} />

                    {/* Super Administrator Staff Management */}
                    <Route element={<ProtectedRoute allowedRoles={['Super Administrator']} />}>
                      <Route path="/admin/users" element={<UserListPage />} />
                    </Route>
                  </Route>
                </Route>

                {/* 404 Not Found inside StorefrontLayout */}
                <Route element={<StorefrontLayout />}>
                  <Route path="*" element={<NotFoundPage />} />
                </Route>
              </Routes>
            </Suspense>
          </WishlistProvider>
        </CartProvider>
      </AuthProvider>
    </BrowserRouter>
    </ErrorBoundary>
    </ThemeProvider>
  );
};
