// Storefront domain models. Catalogue types that mirror the API one to one are in ./catalog.ts.
// Orders are still the browser demo store until Phase 4.

/**
 * Category ids are data, not a fixed union: the marketplace admin can add categories at any time.
 * The original three ranges keep their ids ('home-decor-gifts', 'power-tools', 'home-kitchen').
 */
export type CategoryId = string

/** Icon keys a category can use. Mapped to Lucide icons in `lib/categoryIcons.tsx`. */
export const CATEGORY_ICONS = ['shirt', 'sparkles', 'baby', 'gem', 'heart-pulse', 'house', 'cooking-pot', 'wrench', 'smartphone', 'footprints', 'dumbbell', 'gift', 'book', 'car', 'paw', 'shopping-bag'] as const
export type CategoryIcon = (typeof CATEGORY_ICONS)[number]

export interface Category {
  /** The category slug (used in /collections/{slug} links). */
  id: CategoryId
  /** Numeric id in the API (catalog.Categories.Id). */
  apiId: number
  /** Slug of the parent category; empty for top-level categories. */
  parentId?: CategoryId
  name: string
  description: string
  /** Accent colour (hex) used for the category chip, icon bubble and tiles. */
  color: string
  icon: CategoryIcon
  /** Cover image for collection tiles; a coloured icon tile is shown when omitted. */
  image?: string
  isActive: boolean
  sortOrder: number
  /** 0 = top level, 1, 2. */
  depth: number
  /** Products are listed in leaf categories only. */
  isLeaf: boolean
  /** Live products in this category and its sub-categories. */
  liveProductCount: number
}

/** An approved shop on the marketplace (public profile from GET /sellers). */
export interface Shop {
  id: number
  slug: string
  shopName: string
  description: string
  logoUrl?: string
  city?: string
  state?: string
  /** The platform official store. */
  isOfficial: boolean
  /** Brand colour for the shop avatar. */
  color: string
  /** Top-level category slugs the shop sells in. */
  categoryIds: CategoryId[]
  liveProductCount: number
  approvedAt?: string
}

/** A cart line in the browser. The current price and stock always come from GET /variants. */
export interface CartItem {
  variantId: number
  quantity: number
}

export const ORDER_STATUSES = ['Order Placed', 'Confirmed', 'Processing', 'Shipped', 'Delivered'] as const
export type OrderStatus = (typeof ORDER_STATUSES)[number]

export const PAYMENT_STATUSES = ['Pending', 'Paid', 'Failed', 'Refunded'] as const
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number]

export type PaymentMethod = 'demo-card' | 'demo-upi' | 'cod'

export interface ShippingAddress {
  fullName: string
  email: string
  phone: string
  addressLine1: string
  addressLine2?: string
  city: string
  state: string
  postalCode: string
}

export interface OrderItem {
  /** Variant id (as text) for orders placed since Phase 3; the old demo product id before that. */
  productId: string
  /** Product page link (orders placed since Phase 3). */
  productSlug?: string
  variantText?: string
  name: string
  sku: string
  image: string
  unitPrice: number
  quantity: number
  /** Optional because orders placed before the marketplace upgrade have no seller recorded. */
  sellerId?: string
  sellerName?: string
}

export interface StatusEvent {
  status: OrderStatus
  at: string
  note: string
}

export interface Order {
  id: string
  orderNumber: string
  trackingNumber: string
  createdAt: string
  customer: ShippingAddress
  items: OrderItem[]
  subtotal: number
  shipping: number
  total: number
  paymentMethod: PaymentMethod
  paymentStatus: PaymentStatus
  status: OrderStatus
  statusHistory: StatusEvent[]
  estimatedDelivery: string
  carrier: string
}

export interface PlaceOrderRequest {
  customer: ShippingAddress
  items: CartItem[]
  paymentMethod: PaymentMethod
}
