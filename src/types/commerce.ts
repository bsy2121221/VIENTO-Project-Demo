// Phase 4 API types: cart, coupons, checkout, payments and orders. They mirror the API DTOs one to one
// (enums arrive as camelCase strings). Phase 5 adds the fulfilment fields (see ./fulfilment).
import type { ProductCardItem, SellerRef } from './catalog'
import type { CancellationInfo, DocumentRef, OrderReturnSummary, Parcel, RefundSummary, Shipment } from './fulfilment'

export type CouponType = 'flat' | 'percent' | 'freeShipping'
export type CouponFunding = 'platform' | 'seller'

export type OrderStatus =
  | 'placed'
  | 'confirmed'
  | 'packed'
  | 'readyToShip'
  | 'shipped'
  | 'outForDelivery'
  | 'delivered'
  | 'cancelled'
  | 'returnRequested'
  | 'returned'
  | 'rto'
export type PaymentMethod = 'cod' | 'online'
export type PaymentStatus = 'pending' | 'paid' | 'refunded' | 'partiallyRefunded'
export type CheckoutSessionStatus = 'open' | 'paymentPending' | 'completed' | 'expired' | 'cancelled'

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  placed: 'Placed',
  confirmed: 'Confirmed',
  packed: 'Packed',
  readyToShip: 'Ready to ship',
  shipped: 'Shipped',
  outForDelivery: 'Out for delivery',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
  returnRequested: 'Return requested',
  returned: 'Returned',
  rto: 'Returned to seller',
}

export const PAYMENT_STATUS_LABELS: Record<PaymentStatus, string> = {
  pending: 'Pending',
  paid: 'Paid',
  refunded: 'Refunded',
  partiallyRefunded: 'Partly refunded',
}

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  cod: 'Cash on delivery',
  online: 'Paid online',
}

/* ---------- Cart ---------- */

export interface CartLine {
  variantId: number
  productId: number
  productName: string
  productSlug: string
  variantText?: string
  sku: string
  imageUrl?: string
  seller: SellerRef
  mrp: number
  unitPrice: number
  quantity: number
  lineTotal: number
  discount: number
  available: number
  isAvailable: boolean
  isCodAllowed: boolean
  returnPolicyDays: number
}

export interface CartTotals {
  mrpTotal: number
  itemsTotal: number
  discount: number
  shipping: number
  shippingDiscount: number
  tax: number
  total: number
  savings: number
  addForFreeShipping?: number
  sellerCount: number
  /** Buyers pay no delivery charge (sellers include shipping in the item price). */
  isFreeDelivery?: boolean
  /** COD fee per seller shipment, charged at checkout only for cash on delivery. */
  codFeePerSeller?: number
}

export interface AppliedCoupon {
  code: string
  title?: string
  type?: CouponType
  isApplied: boolean
  discount: number
  message?: string
}

export interface Cart {
  cartToken?: string
  items: CartLine[]
  savedForLater: CartLine[]
  count: number
  totals: CartTotals
  coupon?: AppliedCoupon
  notices: string[]
  maxQuantityPerItem: number
}

export interface PublicCoupon {
  code: string
  title: string
  description?: string
  type: CouponType
  summary: string
  minOrderValue: number
  endsAt?: string
  sellerName?: string
}

/* ---------- Checkout and payment ---------- */

export interface AddressSnapshot {
  personAddressId: number
  contactName: string
  contactMobile: string
  line1: string
  line2?: string
  landmark?: string
  city: string
  stateName: string
  stateCode: string
  pincode: string
}

export interface CheckoutLine {
  variantId: number
  productName: string
  productSlug: string
  variantText?: string
  sku: string
  imageUrl?: string
  mrp: number
  unitPrice: number
  quantity: number
  discount: number
  lineTotal: number
  gstRate: number
  taxAmount: number
}

export interface CheckoutSeller {
  seller: SellerRef
  items: CheckoutLine[]
  itemsTotal: number
  discount: number
  shipping: number
  shippingWaived: number
  total: number
  /** COD fee of this seller's shipment (only charged for cash on delivery). */
  codFee?: number
}

export interface CouponEvaluation {
  code: string
  title?: string
  type?: CouponType
  isApplied: boolean
  discount: number
  message?: string
}

export interface CheckoutSession {
  sessionId: string
  status: CheckoutSessionStatus
  expiresAt: string
  address: AddressSnapshot
  sellers: CheckoutSeller[]
  itemCount: number
  mrpTotal: number
  itemsTotal: number
  discount: number
  shipping: number
  shippingDiscount: number
  tax: number
  total: number
  codFee: number
  /** codFee = codFeePerSeller × codSellerCount (each seller's parcel is a separate COD shipment). */
  codFeePerSeller?: number
  codSellerCount?: number
  isFreeDelivery?: boolean
  codTotal: number
  isCodAvailable: boolean
  codUnavailableReason?: string
  coupon?: CouponEvaluation
  orderNumber?: string
  onlineGateway: 'razorpay' | 'simulated' | string
}

export interface GatewayCheckout {
  intentId: string
  gateway: 'razorpay' | 'simulated' | string
  keyId?: string
  gatewayOrderId: string
  amountPaise: number
  amount: number
  currency: string
  businessName: string
  description?: string
  prefillName?: string
  prefillEmail?: string
  prefillContact?: string
}

export interface PayResult {
  status: 'placed' | 'paymentRequired'
  orderNumber?: string
  payment?: GatewayCheckout
}

export type PaymentState = 'pending' | 'paid' | 'failed' | 'expired' | 'paidNotPlaced'

export interface PaymentStatusResult {
  intentId: string
  status: PaymentState
  orderNumber?: string
  message?: string
}

export interface Serviceability {
  pincode: string
  isServiceable: boolean
  isCodAvailable: boolean
  isKnownPincode: boolean
  city?: string
  state?: string
  message?: string
  deliveryDaysMin: number
  deliveryDaysMax: number
}

/* ---------- Orders ---------- */

export interface OrderListItem {
  orderNumber: string
  status: OrderStatus
  paymentMethod: PaymentMethod
  paymentStatus: PaymentStatus
  itemCount: number
  lineCount: number
  grandTotal: number
  placedAt: string
  firstItemName?: string
  firstItemImageUrl?: string
  sellerCount: number
  buyerName?: string
  buyerMobile?: string
  shipCity?: string
  shipPincode?: string
  couponCode?: string
}

export interface SellerOrderListItem {
  sellerOrderId: number
  subOrderNumber: string
  orderNumber: string
  status: OrderStatus
  itemCount: number
  lineCount: number
  itemsTotal: number
  discount: number
  shipping: number
  total: number
  paymentMethod: PaymentMethod
  paymentStatus: PaymentStatus
  placedAt: string
  shipCity?: string
  shipPincode?: string
  firstItemName?: string
  firstItemImageUrl?: string
  acceptBy?: string
  shippedAt?: string
  deliveredAt?: string
  openReturns: number
}

export interface OrderItem {
  variantId: number
  productId: number
  productName: string
  productSlug?: string
  variantText?: string
  sku: string
  imageUrl?: string
  hsnCode?: string
  gstRate: number
  mrp: number
  unitPrice: number
  quantity: number
  discount: number
  taxAmount: number
  lineTotal: number
  returnPolicyDays: number
  status: OrderStatus
  /** Order line id (used to cancel or return the line). */
  id: number
  returnedQty: number
  canCancel: boolean
  returnableQty: number
  returnBy?: string
  cancellation?: CancellationInfo
}

/** Seller and admin actions on a seller order, as returned by the API. */
export type FulfilmentAction =
  | 'accept'
  | 'pack'
  | 'createShipment'
  | 'selfShip'
  | 'cancelShipment'
  | 'dispatch'
  | 'outForDelivery'
  | 'delivered'
  | 'deliveryFailed'
  | 'rto'
  | 'cancel'

export interface SellerOrder {
  subOrderNumber: string
  seller: SellerRef
  status: OrderStatus
  itemCount: number
  itemsTotal: number
  discount: number
  platformDiscount?: number
  sellerDiscount?: number
  shipping: number
  tax: number
  total: number
  items: OrderItem[]
  acceptedAt?: string
  packedAt?: string
  shippedAt?: string
  deliveredAt?: string
  cancelledAt?: string
  acceptBy?: string
  parcel?: Parcel
  codAmount?: number
  /** COD fee of this seller's shipment (each seller's parcel has its own fee). */
  codFee?: number
  /** Courier charges of this parcel, all charged to the seller (seller and admin views only). */
  shippingCosts?: SellerOrderShippingCosts
  shipments: Shipment[]
  invoice?: DocumentRef
  creditNotes: DocumentRef[]
  allowedActions: FulfilmentAction[]
}

export interface OrderDetail {
  orderNumber: string
  status: OrderStatus
  paymentMethod: PaymentMethod
  paymentStatus: PaymentStatus
  placedAt: string
  paidAt?: string
  itemCount: number
  itemsTotal: number
  discount: number
  shipping: number
  tax: number
  codFee: number
  grandTotal: number
  savings: number
  couponCode?: string
  buyerName: string
  buyerMobile?: string
  buyerEmail?: string
  shippingAddress?: {
    contactName: string
    contactMobile: string
    line1: string
    line2?: string
    landmark?: string
    city: string
    state: string
    pincode: string
  }
  sellerOrders: SellerOrder[]
  history: Array<{ subOrderNumber?: string; fromStatus?: OrderStatus; status: OrderStatus; note?: string; at: string }>
  estimatedDeliveryFrom: string
  estimatedDeliveryTo: string
  payment?: {
    gateway: string
    gatewayOrderId?: string
    gatewayPaymentId?: string
    method?: string
    status: string
    amount: number
    paidAt?: string
  }
  refundedTotal: number
  deliveredAt?: string
  cancelledAt?: string
  canCancel: boolean
  canReturn: boolean
  refunds: RefundSummary[]
  returns: OrderReturnSummary[]
}

export interface OrderListParams {
  status?: OrderStatus
  /** Seller panel tabs: comma-separated statuses, e.g. "packed,readyToShip". */
  statuses?: string
  paymentStatus?: PaymentStatus
  paymentMethod?: PaymentMethod
  search?: string
  from?: string
  to?: string
  pageNumber?: number
  pageSize?: number
  sortBy?: 'placedAt' | 'grandTotal' | 'orderNumber' | 'total'
  sortDir?: 'asc' | 'desc'
}

/* ---------- Coupons (admin and seller) ---------- */

export type CouponState = 'live' | 'scheduled' | 'expired' | 'exhausted' | 'inactive'

export interface Coupon {
  id: number
  code: string
  title: string
  description?: string
  type: CouponType
  value: number
  maxDiscount?: number
  minOrderValue: number
  startsAt: string
  endsAt?: string
  totalLimit?: number
  perUserLimit?: number
  usedCount: number
  fundedBy: CouponFunding
  sellerId?: number
  sellerName?: string
  isPublic: boolean
  isActive: boolean
  state: CouponState
  summary: string
  categoryIds?: number[]
  productIds?: number[]
  sellerIds?: number[]
  hasScope: boolean
  createdAt: string
  rowVersion?: string
}

export interface SaveCouponInput {
  code: string
  title: string
  description?: string
  type: CouponType
  value: number
  maxDiscount?: number | null
  minOrderValue: number
  startsAt?: string | null
  endsAt?: string | null
  totalLimit?: number | null
  perUserLimit?: number | null
  fundedBy?: CouponFunding
  sellerId?: number | null
  isPublic: boolean
  isActive: boolean
  categoryIds?: number[]
  productIds?: number[]
  sellerIds?: number[]
  rowVersion?: string
}

export interface CouponListParams {
  search?: string
  state?: 'live' | 'scheduled' | 'expired' | 'inactive'
  sellerId?: number
  pageNumber?: number
  pageSize?: number
}

export type WishlistCard = ProductCardItem

/** What VIENTO pays the courier for one seller's parcel (forward, RTO, return pickups), per seller order. */
export interface SellerOrderShippingCosts {
  estimatedForward?: number
  actualForward?: number
  rto?: number
  reverseTotal: number
  buyerReturnShare: number
  sellerReturnShare: number
  courierName?: string
  /** Forward (actual, else estimate) + RTO + the seller's share of return pickups. */
  chargedToSeller: number
}
