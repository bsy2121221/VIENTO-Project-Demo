import { lazy, type ComponentType } from 'react'
import { BrowserRouter, Route, Routes } from 'react-router-dom'
import { ToastProvider } from '@/context/ToastContext'
import { CatalogProvider } from '@/context/StoreContext'
import { WishlistProvider } from '@/context/WishlistContext'
import { CartProvider } from '@/context/CartContext'
import { AdminAuthProvider } from '@/context/AdminAuthContext'
import { CustomerAuthProvider, RequireCustomer } from '@/context/CustomerAuthContext'
import StoreLayout, { ScrollToTop } from '@/components/layout/StoreLayout'
import AdminLayout, { RequireAdmin } from '@/components/layout/AdminLayout'
import { PageSuspense } from '@/components/layout/PageFallback'
import SellerOnboardingPage, { RequireSeller } from '@/pages/seller/SellerOnboardingPage'
// Shopper landing pages stay in the main bundle so the first visit needs no extra download.
import HomePage from '@/pages/store/HomePage'
import ProductsPage from '@/pages/store/ProductsPage'
import CollectionPage from '@/pages/store/CollectionPage'
import ProductDetailPage from '@/pages/store/ProductDetailPage'
import { NotFoundPage } from '@/pages/store/MiscPages'

// Phase 8 (performance): every other page is a separate file, downloaded the first time it is opened.
// `named` loads a named export: named(() => import('./x'), 'Foo').
function named<M extends Record<string, unknown>, K extends keyof M>(load: () => Promise<M>, key: K) {
  return lazy(async () => ({ default: (await load())[key] as ComponentType }))
}

const store = () => import('@/pages/store/OrdersPages')
const returns = () => import('@/pages/store/ReturnsPages')
const sellerReturns = () => import('@/pages/seller/SellerReturnsPages')
const adminReturns = () => import('@/pages/admin/ReturnsAdminPages')
const sellerCommerce = () => import('@/pages/seller/SellerCommercePages')
const account = () => import('@/pages/store/AccountPages')
const password = () => import('@/pages/store/PasswordPages')
const cms = () => import('@/pages/store/CmsPages')
const support = () => import('@/pages/store/SupportPages')
const sellerReviews = () => import('@/pages/seller/SellerReviewsPages')
const sellerTickets = () => import('@/pages/seller/SellerTicketsPages')
const adminReviews = () => import('@/pages/admin/ReviewsAdminPages')
const adminTickets = () => import('@/pages/admin/TicketsAdminPages')
const adminContent = () => import('@/pages/admin/ContentAdminPages')
const sellerPages = () => import('@/pages/store/SellerPages')
const sellerPayments = () => import('@/pages/seller/SellerPaymentsPages')
const adminOrders = () => import('@/pages/admin/OrdersAdminPages')
const adminFinance = () => import('@/pages/admin/FinanceAdminPages')
const adminReports = () => import('@/pages/admin/ReportsAdminPages')

const CartPage = lazy(() => import('@/pages/store/CartPage'))
const CheckoutPage = lazy(() => import('@/pages/store/CheckoutPage'))
const OrderConfirmationPage = lazy(() => import('@/pages/store/OrderConfirmationPage'))
const MyOrdersPage = named(store, 'MyOrdersPage')
const OrderTrackingPage = named(store, 'OrderTrackingPage')
const TrackOrderPage = named(store, 'TrackOrderPage')
const MyReturnsPage = named(returns, 'MyReturnsPage')
const ReturnDetailPage = named(returns, 'ReturnDetailPage')
const SellerReturnsPage = named(sellerReturns, 'SellerReturnsPage')
const SellerReturnDetailPage = named(sellerReturns, 'SellerReturnDetailPage')
const ReturnsAdminPage = named(adminReturns, 'ReturnsAdminPage')
const ReturnDetailAdminPage = named(adminReturns, 'ReturnDetailAdminPage')
const RefundsAdminPage = named(adminReturns, 'RefundsAdminPage')
const PaymentPage = lazy(() => import('@/pages/store/PaymentPage'))
const WishlistPage = lazy(() => import('@/pages/store/WishlistPage'))
const CouponsAdminPage = lazy(() => import('@/pages/admin/CouponsAdminPage'))
const SellerCouponsPage = named(sellerCommerce, 'SellerCouponsPage')
const SellerOrderDetailPage = named(sellerCommerce, 'SellerOrderDetailPage')
const SellerOrdersPage = named(sellerCommerce, 'SellerOrdersPage')
const AccountAuthPage = lazy(() => import('@/pages/store/AccountAuthPage'))
const AddressesPage = named(account, 'AddressesPage')
const ProfilePage = named(account, 'ProfilePage')
const ContactPage = named(() => import('@/pages/store/InfoPages'), 'ContactPage')
const ForgotPasswordPage = named(password, 'ForgotPasswordPage')
const ResetPasswordPage = named(password, 'ResetPasswordPage')
const VerifyEmailPage = named(password, 'VerifyEmailPage')
const ContactMessagesAdminPage = lazy(() => import('@/pages/admin/ContactMessagesAdminPage'))
const AboutPage = named(cms, 'AboutPage')
const CmsPageRoute = named(cms, 'CmsPageRoute')
const PolicyPage = named(cms, 'PolicyPage')
const NotificationsPage = lazy(() => import('@/pages/store/NotificationsPage'))
const MyReviewsPage = lazy(() => import('@/pages/store/MyReviewsPage'))
const HelpCentrePage = named(support, 'HelpCentrePage')
const MyTicketsPage = named(support, 'MyTicketsPage')
const NewTicketPage = named(support, 'NewTicketPage')
const TicketDetailPage = named(support, 'TicketDetailPage')
const SellerQuestionsPage = named(sellerReviews, 'SellerQuestionsPage')
const SellerReviewsPage = named(sellerReviews, 'SellerReviewsPage')
const SellerNewTicketPage = named(sellerTickets, 'SellerNewTicketPage')
const SellerTicketDetailPage = named(sellerTickets, 'SellerTicketDetailPage')
const SellerTicketsPage = named(sellerTickets, 'SellerTicketsPage')
const QuestionsAdminPage = named(adminReviews, 'QuestionsAdminPage')
const ReviewsAdminPage = named(adminReviews, 'ReviewsAdminPage')
const TicketDetailAdminPage = named(adminTickets, 'TicketDetailAdminPage')
const TicketsAdminPage = named(adminTickets, 'TicketsAdminPage')
const BannersAdminPage = named(adminContent, 'BannersAdminPage')
const HomeSectionsAdminPage = named(adminContent, 'HomeSectionsAdminPage')
const PagesAdminPage = named(adminContent, 'PagesAdminPage')
const SettingsAdminPage = named(adminContent, 'SettingsAdminPage')
const NotificationsAdminPage = lazy(() => import('@/pages/admin/NotificationsAdminPage'))
const SellPage = named(sellerPages, 'SellPage')
const SellerShopPage = named(sellerPages, 'SellerShopPage')
const SellerDashboardPage = lazy(() => import('@/pages/seller/SellerDashboardPage'))
const SellerPaymentsPage = named(sellerPayments, 'SellerPaymentsPage')
const SellerSettlementPage = named(sellerPayments, 'SellerSettlementPage')
const SellerProductsPage = lazy(() => import('@/pages/seller/SellerProductsPage'))
const SellerProductFormPage = lazy(() => import('@/pages/seller/SellerProductFormPage'))
const SellerInventoryPage = lazy(() => import('@/pages/seller/SellerInventoryPage'))
const AdminLoginPage = lazy(() => import('@/pages/admin/AdminLoginPage'))
const DashboardPage = lazy(() => import('@/pages/admin/DashboardPage'))
const ProductsAdminPage = lazy(() => import('@/pages/admin/ProductsAdminPage'))
const InventoryPage = lazy(() => import('@/pages/admin/InventoryPage'))
const OrderDetailAdminPage = named(adminOrders, 'OrderDetailAdminPage')
const OrdersAdminPage = named(adminOrders, 'OrdersAdminPage')
const SellersAdminPage = lazy(() => import('@/pages/admin/SellersAdminPage'))
const CategoriesAdminPage = lazy(() => import('@/pages/admin/CategoriesAdminPage'))
const AttributesAdminPage = lazy(() => import('@/pages/admin/AttributesAdminPage'))
const FinanceAdminPage = named(adminFinance, 'FinanceAdminPage')
const SettlementDetailAdminPage = named(adminFinance, 'SettlementDetailAdminPage')
const SettlementsAdminPage = named(adminFinance, 'SettlementsAdminPage')
const AuditLogPage = named(adminReports, 'AuditLogPage')
const ReportsAdminPage = named(adminReports, 'ReportsAdminPage')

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
                  <Route path="admin/login" element={<PageSuspense><AdminLoginPage /></PageSuspense>} />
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
