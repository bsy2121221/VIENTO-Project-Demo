import { BrowserRouter, Route, Routes } from 'react-router-dom'
import { ToastProvider } from '@/context/ToastContext'
import { CatalogProvider } from '@/context/StoreContext'
import { WishlistProvider } from '@/context/WishlistContext'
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
import { MyReturnsPage, ReturnDetailPage } from '@/pages/store/ReturnsPages'
import { SellerReturnDetailPage, SellerReturnsPage } from '@/pages/seller/SellerReturnsPages'
import { RefundsAdminPage, ReturnDetailAdminPage, ReturnsAdminPage } from '@/pages/admin/ReturnsAdminPages'
import PaymentPage from '@/pages/store/PaymentPage'
import WishlistPage from '@/pages/store/WishlistPage'
import CouponsAdminPage from '@/pages/admin/CouponsAdminPage'
import { SellerCouponsPage, SellerOrderDetailPage, SellerOrdersPage } from '@/pages/seller/SellerCommercePages'
import { NotFoundPage } from '@/pages/store/MiscPages'
import AccountAuthPage from '@/pages/store/AccountAuthPage'
import { AddressesPage, ProfilePage } from '@/pages/store/AccountPages'
import { ContactPage } from '@/pages/store/InfoPages'
import { ForgotPasswordPage, ResetPasswordPage, VerifyEmailPage } from '@/pages/store/PasswordPages'
import ContactMessagesAdminPage from '@/pages/admin/ContactMessagesAdminPage'
import { AboutPage, CmsPageRoute, PolicyPage } from '@/pages/store/CmsPages'
import NotificationsPage from '@/pages/store/NotificationsPage'
import MyReviewsPage from '@/pages/store/MyReviewsPage'
import { HelpCentrePage, MyTicketsPage, NewTicketPage, TicketDetailPage } from '@/pages/store/SupportPages'
import { SellerQuestionsPage, SellerReviewsPage } from '@/pages/seller/SellerReviewsPages'
import { SellerNewTicketPage, SellerTicketDetailPage, SellerTicketsPage } from '@/pages/seller/SellerTicketsPages'
import { QuestionsAdminPage, ReviewsAdminPage } from '@/pages/admin/ReviewsAdminPages'
import { TicketDetailAdminPage, TicketsAdminPage } from '@/pages/admin/TicketsAdminPages'
import { BannersAdminPage, HomeSectionsAdminPage, PagesAdminPage, SettingsAdminPage } from '@/pages/admin/ContentAdminPages'
import NotificationsAdminPage from '@/pages/admin/NotificationsAdminPage'
import { SellPage, SellerShopPage } from '@/pages/store/SellerPages'
import SellerOnboardingPage, { RequireSeller } from '@/pages/seller/SellerOnboardingPage'
import SellerDashboardPage from '@/pages/seller/SellerDashboardPage'
import { SellerPaymentsPage, SellerSettlementPage } from '@/pages/seller/SellerPaymentsPages'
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
import { FinanceAdminPage, SettlementDetailAdminPage, SettlementsAdminPage } from '@/pages/admin/FinanceAdminPages'
import { AuditLogPage, ReportsAdminPage } from '@/pages/admin/ReportsAdminPages'

export default function App() {
  return (
    <BrowserRouter>
      <ToastProvider>
        <CatalogProvider>
          <CartProvider>
            <AdminAuthProvider>
              <CustomerAuthProvider>
              <WishlistProvider>
                <ScrollToTop />
                <Routes>
                  <Route element={<StoreLayout />}>
                    <Route index element={<HomePage />} />
                    <Route path="collections/:slug" element={<CollectionPage />} />
                    <Route path="products" element={<ProductsPage />} />
                    <Route path="products/:slug" element={<ProductDetailPage />} />
                    <Route path="cart" element={<CartPage />} />
                    <Route
                      path="checkout"
                      element={
                        <RequireCustomer>
                          <CheckoutPage />
                        </RequireCustomer>
                      }
                    />
                    <Route
                      path="checkout/payment/:intentId"
                      element={
                        <RequireCustomer>
                          <PaymentPage />
                        </RequireCustomer>
                      }
                    />
                    <Route
                      path="order-confirmation/:orderNumber"
                      element={
                        <RequireCustomer>
                          <OrderConfirmationPage />
                        </RequireCustomer>
                      }
                    />
                    <Route
                      path="account/wishlist"
                      element={
                        <RequireCustomer>
                          <WishlistPage />
                        </RequireCustomer>
                      }
                    />
                    <Route path="login" element={<AccountAuthPage />} />
                    <Route path="register" element={<AccountAuthPage key="register" />} />
                    <Route path="forgot-password" element={<ForgotPasswordPage />} />
                    <Route path="reset-password" element={<ResetPasswordPage />} />
                    <Route path="verify-email" element={<VerifyEmailPage />} />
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
                      path="seller/orders"
                      element={
                        <RequireSeller>
                          <SellerOrdersPage />
                        </RequireSeller>
                      }
                    />
                    <Route
                      path="seller/orders/:orderNumber"
                      element={
                        <RequireSeller>
                          <SellerOrderDetailPage />
                        </RequireSeller>
                      }
                    />
                    <Route
                      path="seller/coupons"
                      element={
                        <RequireSeller>
                          <SellerCouponsPage />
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
                    <Route
                      path="orders/:orderNumber"
                      element={
                        <RequireCustomer>
                          <OrderTrackingPage />
                        </RequireCustomer>
                      }
                    />
                    <Route
                      path="returns"
                      element={
                        <RequireCustomer>
                          <MyReturnsPage />
                        </RequireCustomer>
                      }
                    />
                    <Route
                      path="returns/:returnNumber"
                      element={
                        <RequireCustomer>
                          <ReturnDetailPage />
                        </RequireCustomer>
                      }
                    />
                    <Route
                      path="seller/returns"
                      element={
                        <RequireSeller>
                          <SellerReturnsPage />
                        </RequireSeller>
                      }
                    />
                    <Route
                      path="seller/returns/:returnNumber"
                      element={
                        <RequireSeller>
                          <SellerReturnDetailPage />
                        </RequireSeller>
                      }
                    />
                    {/* Phase 6: notifications, reviews, help centre and support tickets, CMS pages */}
                    <Route path="account/notifications" element={<RequireCustomer><NotificationsPage /></RequireCustomer>} />
                    <Route path="account/reviews" element={<RequireCustomer><MyReviewsPage /></RequireCustomer>} />
                    <Route path="account/tickets" element={<RequireCustomer><MyTicketsPage /></RequireCustomer>} />
                    <Route path="account/tickets/new" element={<RequireCustomer><NewTicketPage /></RequireCustomer>} />
                    <Route path="account/tickets/:ticketNumber" element={<RequireCustomer><TicketDetailPage /></RequireCustomer>} />
                    <Route path="seller/payments" element={<RequireSeller><SellerPaymentsPage /></RequireSeller>} />
                    <Route path="seller/payments/:settlementNumber" element={<RequireSeller><SellerSettlementPage /></RequireSeller>} />
                    <Route path="seller/notifications" element={<RequireSeller><NotificationsPage /></RequireSeller>} />
                    <Route path="seller/reviews" element={<RequireSeller><SellerReviewsPage /></RequireSeller>} />
                    <Route path="seller/questions" element={<RequireSeller><SellerQuestionsPage /></RequireSeller>} />
                    <Route path="seller/tickets" element={<RequireSeller><SellerTicketsPage /></RequireSeller>} />
                    <Route path="seller/tickets/new" element={<RequireSeller><SellerNewTicketPage /></RequireSeller>} />
                    <Route path="seller/tickets/:ticketNumber" element={<RequireSeller><SellerTicketDetailPage /></RequireSeller>} />
                    <Route path="help" element={<HelpCentrePage />} />
                    <Route path="pages/:slug" element={<CmsPageRoute />} />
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
                    <Route path="coupons" element={<CouponsAdminPage />} />
                    <Route path="returns" element={<ReturnsAdminPage />} />
                    <Route path="returns/:returnNumber" element={<ReturnDetailAdminPage />} />
                    <Route path="refunds" element={<RefundsAdminPage />} />
                    <Route path="finance" element={<FinanceAdminPage />} />
                    <Route path="settlements" element={<SettlementsAdminPage />} />
                    <Route path="settlements/:id" element={<SettlementDetailAdminPage />} />
                    <Route path="reports" element={<ReportsAdminPage />} />
                    <Route path="audit" element={<AuditLogPage />} />
                    <Route path="reviews" element={<ReviewsAdminPage />} />
                    <Route path="questions" element={<QuestionsAdminPage />} />
                    <Route path="tickets" element={<TicketsAdminPage />} />
                    <Route path="tickets/:ticketNumber" element={<TicketDetailAdminPage />} />
                    <Route path="contact-messages" element={<ContactMessagesAdminPage />} />
                    <Route path="inbox" element={<NotificationsPage />} />
                    <Route path="home" element={<HomeSectionsAdminPage />} />
                    <Route path="banners" element={<BannersAdminPage />} />
                    <Route path="pages" element={<PagesAdminPage />} />
                    <Route path="notifications" element={<NotificationsAdminPage />} />
                    <Route path="settings" element={<SettingsAdminPage />} />
                    <Route path="*" element={<NotFoundPage />} />
                  </Route>
                </Routes>
              </WishlistProvider>
              </CustomerAuthProvider>
            </AdminAuthProvider>
          </CartProvider>
        </CatalogProvider>
      </ToastProvider>
    </BrowserRouter>
  )
}
