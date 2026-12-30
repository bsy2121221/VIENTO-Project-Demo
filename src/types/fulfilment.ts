// Phase 5 API types: shipments and tracking, cancellations, returns, refunds and GST documents.
// They mirror the API DTOs (enums arrive as camelCase strings).
import type { PaymentMethod } from './commerce'

export type ShipmentStatus =
  | 'created'
  | 'pickupScheduled'
  | 'inTransit'
  | 'outForDelivery'
  | 'delivered'
  | 'deliveryFailed'
  | 'rtoInitiated'
  | 'rtoDelivered'
  | 'cancelled'
export type ShipmentDirection = 'forward' | 'returnPickup' | 'replacement'
export type ShipmentMode = 'aggregator' | 'selfShip'
export type ReturnType = 'return' | 'exchange'
export type ReturnStatus =
  | 'requested'
  | 'approved'
  | 'rejected'
  | 'pickupScheduled'
  | 'pickedUp'
  | 'received'
  | 'refunded'
  | 'cancelled'
  | 'replacementShipped'
  | 'completed'
export type RefundMethod = 'source' | 'bankTransfer'
export type RefundStatus = 'pending' | 'processing' | 'completed' | 'failed' | 'cancelled'
export type CancelledBy = 'customer' | 'seller' | 'admin' | 'system'

export const SHIPMENT_STATUS_LABELS: Record<ShipmentStatus, string> = {
  created: 'Label created',
  pickupScheduled: 'Pickup scheduled',
  inTransit: 'In transit',
  outForDelivery: 'Out for delivery',
  delivered: 'Delivered',
  deliveryFailed: 'Delivery attempt failed',
  rtoInitiated: 'Returning to seller',
  rtoDelivered: 'Returned to seller',
  cancelled: 'Cancelled',
}

export const RETURN_STATUS_LABELS: Record<ReturnStatus, string> = {
  requested: 'Waiting for approval',
  approved: 'Approved',
  rejected: 'Rejected',
  pickupScheduled: 'Pickup scheduled',
  pickedUp: 'Picked up',
  received: 'Received by seller',
  refunded: 'Refund issued',
  cancelled: 'Cancelled',
  replacementShipped: 'Replacement shipped',
  completed: 'Completed',
}

export const REFUND_STATUS_LABELS: Record<RefundStatus, string> = {
  pending: 'Pending',
  processing: 'Processing',
  completed: 'Completed',
  failed: 'Failed',
  cancelled: 'Cancelled',
}

export const REFUND_METHOD_LABELS: Record<RefundMethod, string> = {
  source: 'Original payment',
  bankTransfer: 'Bank transfer',
}

export const CANCELLED_BY_LABELS: Record<CancelledBy, string> = {
  customer: 'you',
  seller: 'the seller',
  admin: 'VIENTO',
  system: 'VIENTO (seller did not confirm in time)',
}

export const BUYER_CANCEL_REASONS = [
  { code: 'changedMind', label: 'I changed my mind' },
  { code: 'orderedByMistake', label: 'Ordered by mistake' },
  { code: 'betterPrice', label: 'Found a better price' },
  { code: 'deliveryTooLate', label: 'Delivery date is too late' },
  { code: 'other', label: 'Other reason' },
]

export const SELLER_CANCEL_REASONS = [
  { code: 'outOfStock', label: 'Out of stock' },
  { code: 'cannotShip', label: 'Cannot ship to this address' },
  { code: 'pricingError', label: 'Price was wrong' },
  { code: 'other', label: 'Other reason' },
]

export const RETURN_REASONS = [
  { code: 'damaged', label: 'Item arrived damaged', photo: true },
  { code: 'defective', label: 'Item is defective / not working', photo: true },
  { code: 'wrongItem', label: 'Received a different item', photo: true },
  { code: 'notAsDescribed', label: 'Not as described', photo: false },
  { code: 'sizeIssue', label: 'Size or fit issue', photo: false },
  { code: 'qualityIssue', label: 'Quality not as expected', photo: false },
  { code: 'missingParts', label: 'Parts or accessories missing', photo: false },
  { code: 'changedMind', label: 'No longer needed', photo: false },
  { code: 'other', label: 'Other reason', photo: false },
]

export const reasonLabel = (code: string) =>
  [...RETURN_REASONS, ...BUYER_CANCEL_REASONS, ...SELLER_CANCEL_REASONS].find((r) => r.code === code)?.label ??
  (code === 'notAccepted' ? 'Not confirmed by the seller in time' : code)

export interface TrackingEvent {
  status?: ShipmentStatus
  description?: string
  location?: string
  at: string
}

export interface Shipment {
  id: number
  direction: ShipmentDirection
  mode: ShipmentMode
  provider: string
  courierName?: string
  awb?: string
  trackingUrl?: string
  status: ShipmentStatus
  hasLabel: boolean
  codAmount?: number
  weightGrams?: number
  pickupScheduledAt?: string
  pickedUpAt?: string
  deliveredAt?: string
  createdAt: string
  events: TrackingEvent[]
}

export interface DocumentRef {
  id: number
  kind: 'invoice' | 'creditNote'
  number: string
  issuedAt: string
  total: number
  /** Path under /api/v1 for the viewer (buyer, seller or admin). */
  downloadPath: string
}

export interface RefundSummary {
  refundNumber: string
  amount: number
  method: RefundMethod
  status: RefundStatus
  reason: string
  utrNumber?: string
  bankAccountLast4?: string
  createdAt: string
  completedAt?: string
}

export interface OrderReturnSummary {
  returnNumber: string
  subOrderNumber: string
  type: ReturnType
  status: ReturnStatus
  refundAmount: number
  requestedAt: string
}

export interface CancellationInfo {
  by: CancelledBy
  reasonCode: string
  reason?: string
  at: string
}

export interface Parcel {
  weightGrams: number
  lengthCm: number
  breadthCm: number
  heightCm: number
}

export interface CancelResult {
  orderNumber: string
  orderStatus: string
  cancelledItems: number
  refundAmount: number
  refundNumber?: string
}

export interface ReturnListItem {
  returnNumber: string
  orderNumber: string
  subOrderNumber: string
  sellerName?: string
  buyerName?: string
  type: ReturnType
  reasonCode: string
  status: ReturnStatus
  refundMethod?: RefundMethod
  refundAmount: number
  /** Buyer's share of the return pickup charge, taken off the refund. */
  returnShippingDeduction?: number
  /** What the buyer gets back: refundAmount - returnShippingDeduction. */
  netRefundAmount?: number
  requestedAt: string
  closedAt?: string
  itemCount: number
  firstItemName?: string
  firstItemImageUrl?: string
  city?: string
  pincode?: string
}

export type ReturnAction = 'cancel' | 'approve' | 'reject' | 'pickedUp' | 'received' | 'shipReplacement' | 'complete'

export interface ReturnDetail {
  returnNumber: string
  orderNumber: string
  subOrderNumber: string
  sellerName?: string
  buyerName?: string
  buyerMobile?: string
  paymentMethod: PaymentMethod
  type: ReturnType
  reasonCode: string
  comment?: string
  status: ReturnStatus
  refundMethod?: RefundMethod
  /** Value of the returned items. */
  refundAmount: number
  /** Return pickup charge of this seller's parcel (absent until the courier pickup is booked). */
  reverseShippingCost?: number
  /** Buyer's share of the pickup charge, taken off the refund. */
  returnShippingDeduction?: number
  /** Seller's share of the pickup charge (seller and admin views only). */
  sellerReturnShippingDeduction?: number
  customerReturnShippingSharePercent?: number
  sellerReturnShippingSharePercent?: number
  /** What the buyer gets back: refundAmount - returnShippingDeduction. */
  netRefundAmount?: number
  sellerNote?: string
  bankAccountLast4?: string
  bankIfsc?: string
  pickupAddress: { contactName: string; contactMobile: string; line1: string; line2?: string; landmark?: string; city: string; state: string; pincode: string }
  requestedAt: string
  approvedAt?: string
  pickedUpAt?: string
  receivedAt?: string
  closedAt?: string
  items: Array<{
    orderItemId: number
    productName: string
    productSlug?: string
    variantText?: string
    sku: string
    imageUrl?: string
    unitPrice: number
    quantity: number
    refundAmount: number
    exchangeVariantId?: number
    exchangeVariantText?: string
  }>
  images: Array<{ id: number; path: string }>
  shipments: Shipment[]
  refunds: RefundSummary[]
  creditNotes: DocumentRef[]
  allowedActions: ReturnAction[]
}

export interface ReturnListParams {
  statuses?: string
  search?: string
  pageNumber?: number
  pageSize?: number
}

export interface CreateReturnInput {
  subOrderNumber: string
  type: ReturnType
  reasonCode: string
  comment?: string
  items: Array<{ orderItemId: number; quantity: number; exchangeVariantId?: number }>
  imageKeys?: string[]
  bank?: { holderName: string; accountNumber: string; ifsc: string }
}

export interface Refund {
  id: number
  refundNumber: string
  orderNumber?: string
  method: RefundMethod
  amount: number
  reason: string
  refType: string
  status: RefundStatus
  gateway?: string
  gatewayPaymentId?: string
  gatewayRefundId?: string
  bankHolderName?: string
  bankAccountLast4?: string
  bankIfsc?: string
  utrNumber?: string
  attempts: number
  lastError?: string
  createdAt: string
  processedAt?: string
  completedAt?: string
}

export interface RefundListParams {
  status?: RefundStatus
  method?: RefundMethod
  search?: string
  pageNumber?: number
  pageSize?: number
}

export interface PaidNotPlaced {
  intentId: string
  gateway: string
  gatewayOrderId?: string
  gatewayPaymentId?: string
  paymentMethodName?: string
  amount: number
  problem?: string
  createdAt: string
  refundNumber?: string
  refundStatus?: RefundStatus
}

export interface Courier {
  id: number
  code: string
  name: string
}

export interface ShippingSetup {
  provider: 'simulated' | 'shiprocket' | 'none' | string
  aggregatorAvailable: boolean
  acceptSlaHours: number
  couriers: Courier[]
}

export interface ShipmentInput {
  mode: ShipmentMode
  courierId?: number
  courierName?: string
  awb?: string
  trackingUrl?: string
  dispatchNow?: boolean
}
