import { BrowserRouter, Route, Routes } from 'react-router-dom'
import { ToastProvider } from '@/context/ToastContext'
import { CatalogProvider, StoreProvider } from '@/context/StoreContext'
import { CartProvider } from '@/context/CartContext'
import { AdminAuthProvider } from '@/context/AdminAuthContext'
import { CustomerAuthProvider, RequireCustomer } from '@/context/CustomerAuthContext'
import StoreLayout, { ScrollToTop } from '@/components/layout/StoreLayout'
import AdminLayout, { RequireAdmin } from '@/components/layout/AdminLayout'
import HomePage from '@/pages/store/HomePage'
import ProductsPage from '@/pages/store/ProductsPage'
import CollectionPage from '@/pages/store/CollectionPage'
import ProductDetailPage from '@/pages/store/ProductDetailPage'
import CartPage from '@/pages/store/CartPage'
import CheckoutPage from '@/pages/store/CheckoutPage'
import OrderConfirmationPage from '@/pages/store/OrderConfirmationPage'
import { MyOrdersPage, OrderTrackingPage, TrackOrderPage } from '@/pages/store/OrdersPages'
import { NotFoundPage, PolicyPage } from '@/pages/store/MiscPages'
import AccountAuthPage from '@/pages/store/AccountAuthPage'
import { AddressesPage, ProfilePage } from '@/pages/store/AccountPages'
import { AboutPage, ContactPage } from '@/pages/store/InfoPages'
import { SellPage, SellerShopPage } from '@/pages/store/SellerPages'
import SellerOnboardingPage, { RequireSeller } from '@/pages/seller/SellerOnboardingPage'
import SellerDashboardPage from '@/pages/seller/SellerDashboardPage'
import SellerProductsPage from '@/pages/seller/SellerProductsPage'
import SellerProductFormPage from '@/pages/seller/SellerProductFormPage'
import SellerInventoryPage from '@/pages/seller/SellerInventoryPage'
import AdminLoginPage from '@/pages/admin/AdminLoginPage'
import DashboardPage from '@/pages/admin/DashboardPage'
import ProductsAdminPage from '@/pages/admin/ProductsAdminPage'
import InventoryPage from '@/pages/admin/InventoryPage'
import { OrderDetailAdminPage, OrdersAdminPage } from '@/pages/admin/OrdersAdminPages'
import SellersAdminPage from '@/pages/admin/SellersAdminPage'
import CategoriesAdminPage from '@/pages/admin/CategoriesAdminPage'
import AttributesAdminPage from '@/pages/admin/AttributesAdminPage'

export default function App() {
  return (
    <BrowserRouter>
      <ToastProvider>
        <CatalogProvider>
        <StoreProvider>
          <CartProvider>
            <AdminAuthProvider>
              <CustomerAuthProvider>
                <ScrollToTop />
                <Routes>
                  <Route element={<StoreLayout />}>
                    <Route index element={<HomePage />} />
                    <Route path="collections/:slug" element={<CollectionPage />} />
                    <Route path="products" element={<ProductsPage />} />
                    <Route path="products/:slug" element={<ProductDetailPage />} />
                    <Route path="cart" element={<CartPage />} />
                    <Route path="checkout" element={<CheckoutPage />} />
                    <Route path="order-confirmation/:orderNumber" element={<OrderConfirmationPage />} />
                    <Route path="login" element={<AccountAuthPage />} />
                    <Route path="register" element={<AccountAuthPage />} />
                    <Route
                      path="account/profile"
                      element={
                        <RequireCustomer>
                          <ProfilePage />
                        </RequireCustomer>
                      }
                    />
                    <Route
                      path="account/addresses"
                      element={
                        <RequireCustomer>
                          <AddressesPage />
                        </RequireCustomer>
                      }
                    />
                    <Route path="about" element={<AboutPage />} />
                    <Route path="contact" element={<ContactPage />} />
                    <Route path="sell" element={<SellPage />} />
                    <Route path="sellers/:slug" element={<SellerShopPage />} />
                    <Route
                      path="seller/dashboard"
                      element={
                        <RequireSeller>
                          <SellerDashboardPage />
                        </RequireSeller>
                      }
                    />
                    <Route
                      path="seller/products"
                      element={
                        <RequireSeller>
                          <SellerProductsPage />
                        </RequireSeller>
                      }
                    />
                    <Route
                      path="seller/products/new"
                      element={
                        <RequireSeller>
                          <SellerProductFormPage />
                        </RequireSeller>
                      }
                    />
                    <Route
                      path="seller/products/:id"
                      element={
                        <RequireSeller>
                          <SellerProductFormPage />
                        </RequireSeller>
                      }
                    />
                    <Route
                      path="seller/inventory"
                      element={
                        <RequireSeller>
                          <SellerInventoryPage />
                        </RequireSeller>
                      }
                    />
                    <Route
                      path="seller/onboarding"
                      element={
                        <RequireSeller>
                          <SellerOnboardingPage />
                        </RequireSeller>
                      }
                    />
                    <Route
                      path="orders"
                      element={
                        <RequireCustomer>
                          <MyOrdersPage />
                        </RequireCustomer>
                      }
                    />
                    <Route path="orders/:orderNumber" element={<OrderTrackingPage />} />
                    <Route path="track" element={<TrackOrderPage />} />
                    <Route path="policies/:slug" element={<PolicyPage />} />
                    <Route path="*" element={<NotFoundPage />} />
                  </Route>
                  <Route path="admin/login" element={<AdminLoginPage />} />
                  <Route
                    path="admin"
                    element={
                      <RequireAdmin>
                        <AdminLayout />
                      </RequireAdmin>
                    }
                  >
                    <Route index element={<DashboardPage />} />
                    <Route path="products" element={<ProductsAdminPage />} />
                    <Route path="categories" element={<CategoriesAdminPage />} />
                    <Route path="attributes" element={<AttributesAdminPage />} />
                    <Route path="sellers" element={<SellersAdminPage />} />
                    <Route path="inventory" element={<InventoryPage />} />
                    <Route path="orders" element={<OrdersAdminPage />} />
                    <Route path="orders/:id" element={<OrderDetailAdminPage />} />
                    <Route path="*" element={<NotFoundPage />} />
                  </Route>
                </Routes>
              </CustomerAuthProvider>
            </AdminAuthProvider>
          </CartProvider>
        </StoreProvider>
        </CatalogProvider>
      </ToastProvider>
    </BrowserRouter>
  )
}
