// Real API (Phase 4): cart, wishlist, coupons, checkout, payments and orders.
//   Cart:      GET/DELETE /cart, POST /cart/items, PUT/DELETE /cart/items/{variantId}, PUT/DELETE /cart/coupon,
//              GET /cart/offers, POST /cart/merge. Guests send the cart token in the X-Cart-Token header.
//   Checkout:  POST /checkout/sessions, GET /checkout/sessions/{id}, POST /checkout/sessions/{id}/pay,
//              GET /pincodes/{pin}/serviceability
//   Payments:  GET /payments/{intentId}/status, POST /payments/simulated/{intentId}/complete (development)
//   Me:        /me/orders, /me/orders/{no}, /me/wishlist, /me/recently-viewed
//   Seller:    /seller/orders, /seller/coupons        Admin: /admin/orders, /admin/coupons
import { apiClient, type PagedResult } from '@/lib/apiClient'
import type { ProductCardItem } from '@/types/catalog'
import type {
  Cart,
  CheckoutSession,
  Coupon,
  CouponListParams,
  OrderDetail,
  OrderListItem,
  OrderListParams,
  PaymentMethod,
  PaymentStatusResult,
  PayResult,
  PublicCoupon,
  SaveCouponInput,
  SellerOrderListItem,
  Serviceability,
} from '@/types/commerce'

const CART_TOKEN_KEY = 'viento.cartToken'
const CART_TOKEN_HEADER = 'X-Cart-Token'

/** The guest cart token kept in this browser (cleared once the guest cart is merged after sign-in). */
export const guestCartToken = {
  get: () => localStorage.getItem(CART_TOKEN_KEY) ?? undefined,
  set: (token?: string) => (token ? localStorage.setItem(CART_TOKEN_KEY, token) : localStorage.removeItem(CART_TOKEN_KEY)),
}

const cartHeaders = (): Record<string, string> => {
  const token = guestCartToken.get()
  return token ? { [CART_TOKEN_HEADER]: token } : {}
}

/** Remembers the token of a new guest cart. */
const keepToken = (cart: Cart) => {
  if (cart.cartToken) guestCartToken.set(cart.cartToken)
  return cart
}

export const cartService = {
  get: () => apiClient.get<Cart>('/cart', { headers: cartHeaders() }).then(keepToken),
  add: (variantId: number, quantity: number) => apiClient.post<Cart>('/cart/items', { variantId, quantity }, { headers: cartHeaders() }).then(keepToken),
  setQuantity: (variantId: number, quantity: number) =>
    apiClient.put<Cart>(`/cart/items/${variantId}`, { quantity }, { headers: cartHeaders() }).then(keepToken),
  saveForLater: (variantId: number, saved: boolean) =>
    apiClient.put<Cart>(`/cart/items/${variantId}`, { savedForLater: saved }, { headers: cartHeaders() }).then(keepToken),
  remove: (variantId: number) => apiClient.delete<Cart>(`/cart/items/${variantId}`, { headers: cartHeaders() }).then(keepToken),
  clear: () => apiClient.delete<Cart>('/cart', { headers: cartHeaders() }).then(keepToken),
  applyCoupon: (code: string) => apiClient.put<Cart>('/cart/coupon', { code }, { headers: cartHeaders() }).then(keepToken),
  removeCoupon: () => apiClient.delete<Cart>('/cart/coupon', { headers: cartHeaders() }).then(keepToken),
  offers: () => apiClient.get<PublicCoupon[]>('/cart/offers'),

  /** After sign-in: moves the guest cart into the customer's cart and forgets the guest token. */
  async merge(): Promise<Cart> {
    const cart = await apiClient.post<Cart>('/cart/merge', undefined, { headers: cartHeaders() })
    guestCartToken.set(undefined)
    return cart
  },
}

export const checkoutService = {
  createSession: (addressId: number) => apiClient.post<CheckoutSession>('/checkout/sessions', { addressId }),
  getSession: (sessionId: string) => apiClient.get<CheckoutSession>(`/checkout/sessions/${sessionId}`),
  pay: (sessionId: string, method: PaymentMethod) => apiClient.post<PayResult>(`/checkout/sessions/${sessionId}/pay`, { method }),
  serviceability: (pincode: string) => apiClient.get<Serviceability>(`/pincodes/${pincode}/serviceability`),
  paymentStatus: (intentId: string) => apiClient.get<PaymentStatusResult>(`/payments/${intentId}/status`),

  /** Development only (simulated gateway). */
  completeSimulated: (intentId: string, body: { success: boolean; method?: string; sendWebhook?: boolean; eventId?: string }) =>
    apiClient.post<PaymentStatusResult>(`/payments/simulated/${intentId}/complete`, body),
}

export const myOrdersService = {
  list: (params: OrderListParams = {}) => apiClient.get<PagedResult<OrderListItem>>('/me/orders', { query: { ...params } }),
  get: (orderNumber: string) => apiClient.get<OrderDetail>(`/me/orders/${encodeURIComponent(orderNumber)}`),
}

export const wishlistService = {
  list: () => apiClient.get<ProductCardItem[]>('/me/wishlist'),
  ids: () => apiClient.get<number[]>('/me/wishlist/ids'),
  add: (productId: number) => apiClient.put<number[]>(`/me/wishlist/${productId}`),
  remove: (productId: number) => apiClient.delete<number[]>(`/me/wishlist/${productId}`),
  recentlyViewed: (top = 12) => apiClient.get<ProductCardItem[]>('/me/recently-viewed', { query: { top } }),
  /** Fire-and-forget: records a product page view for signed-in customers. */
  viewed: (productId: number) => apiClient.post<void>(`/me/recently-viewed/${productId}`).catch(() => undefined),
}

export const adminOrdersService = {
  list: (params: OrderListParams = {}) => apiClient.get<PagedResult<OrderListItem>>('/admin/orders', { query: { ...params } }),
  get: (orderNumber: string) => apiClient.get<OrderDetail>(`/admin/orders/${encodeURIComponent(orderNumber)}`),
}

export const sellerOrdersService = {
  list: (params: OrderListParams = {}) => apiClient.get<PagedResult<SellerOrderListItem>>('/seller/orders', { query: { ...params } }),
  get: (orderNumber: string) => apiClient.get<OrderDetail>(`/seller/orders/${encodeURIComponent(orderNumber)}`),
}

/** Coupons for the admin (/admin/coupons) or the signed-in seller (/seller/coupons). */
export const couponService = (scope: 'admin' | 'seller') => {
  const base = scope === 'admin' ? '/admin/coupons' : '/seller/coupons'
  return {
    list: (params: CouponListParams = {}) => apiClient.get<PagedResult<Coupon>>(base, { query: { ...params } }),
    get: (id: number) => apiClient.get<Coupon>(`${base}/${id}`),
    create: (input: SaveCouponInput) => apiClient.post<Coupon>(base, input),
    update: (id: number, input: SaveCouponInput) => apiClient.put<Coupon>(`${base}/${id}`, input),
  }
}
