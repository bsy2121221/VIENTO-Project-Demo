/* Phase 7: finance (commission, ledger, settlements, statements), reports and the audit log. Shapes match the API DTOs. */

export type CommissionScope = 'default' | 'category' | 'seller'
export type LedgerEntryType = 'sale' | 'refund' | 'commission' | 'commissionGst' | 'tcs' | 'shippingFee' | 'adjustment' | 'payout'
  | 'forwardShipping' | 'rtoShipping' | 'returnShipping'
export type SettlementStatus = 'pending' | 'paid' | 'cancelled'

export const LEDGER_TYPE_LABELS: Record<LedgerEntryType, string> = {
  sale: 'Sale',
  refund: 'Refund',
  commission: 'Commission',
  commissionGst: 'GST on commission',
  tcs: 'TCS',
  shippingFee: 'Shipping',
  adjustment: 'Adjustment',
  payout: 'Payout',
  forwardShipping: 'Shipping charge',
  rtoShipping: 'RTO charge',
  returnShipping: 'Return shipping (your share)',
}

export const SETTLEMENT_STATUS_LABELS: Record<SettlementStatus, string> = { pending: 'Pending', paid: 'Paid', cancelled: 'Cancelled' }

// ---------------------------------------------------------------- Balance and ledger

export interface SellerBalance {
  available: number
  onHold: number
  nextReleaseAt?: string
  inSettlement: number
  pendingSettlementCount: number
  paidTotal: number
  lastPaidAmount?: number
  lastPaidAt?: string
  lastSettlementNumber?: string
  awaitingPostingOrders: number
  awaitingPostingValue: number
  lifetimeSales: number
  lifetimeRefunds: number
  lifetimeCommission: number
  lifetimeCommissionGst: number
  lifetimeTcs: number
  postedOrders: number
  payoutSchedule: string
}

export interface LedgerEntry {
  id: number
  sellerId: number
  sellerCode?: string
  sellerName?: string
  entryType: LedgerEntryType
  entryLabel: string
  amount: number
  balance?: number
  description: string
  orderNumber?: string
  subOrderNumber?: string
  availableOn: string
  settlementNumber?: string
  settlementStatus?: SettlementStatus
  createdAt: string
}

export interface LedgerParams {
  sellerId?: number
  entryType?: LedgerEntryType
  settled?: boolean
  from?: string
  to?: string
  search?: string
  pageNumber?: number
  pageSize?: number
}

export interface PostingLine {
  orderItemId: number
  product: string
  sku?: string
  qty: number
  refundedQty: number
  saleValue: number
  platformDiscount: number
  refundValue: number
  netValue: number
  taxableValue: number
  commissionPercent: number
  commissionSource: string
  commission: number
}

export interface Posting {
  sellerOrderId: number
  sellerId: number
  sellerCode: string
  sellerName?: string
  orderNumber: string
  subOrderNumber: string
  placedAt: string
  deliveredAt?: string
  returnWindowEndAt?: string
  saleAmount: number
  refundAmount: number
  taxableValue: number
  commission: number
  commissionGst: number
  tcs: number
  tcsPercent: number
  shippingCredit: number
  netAmount: number
  /** COD fee the buyer paid for this parcel (kept by VIENTO, not part of the payout). */
  codFeeAmount?: number
  /** Courier charge of this seller's parcel (100% charged to the seller). */
  forwardShippingDeduction?: number
  /** RTO charge when the parcel was not delivered. */
  rtoShippingDeduction?: number
  /** Seller's share of return pickup charges. */
  returnShippingDeduction?: number
  /** Not delivered (RTO): no sale and no commission, only shipping charges. */
  isRto?: boolean
  lines: PostingLine[]
  postedAt: string
}

/** Admin: marketplace commercial settings (finance.MarketplaceConfig). */
export interface MarketplaceSettings {
  commissionPercent: number
  codFeeAmount: number
  customerReturnShippingSharePercent: number
  sellerReturnShippingSharePercent: number
  freeDeliveryForCustomers: boolean
  rtoChargePercentOfForward: number
  updatedAt?: string
  rowVersion?: string
}

export interface PostingParams {
  sellerId?: number
  from?: string
  to?: string
  search?: string
  pageNumber?: number
  pageSize?: number
}

export interface PostingRunResult {
  checked: number
  posted: number
  failed: number
  netPosted: number
  errors: string[]
}

// ---------------------------------------------------------------- Settlements

export interface SettlementListItem {
  id: number
  settlementNumber: string
  sellerId: number
  sellerCode: string
  sellerName?: string
  periodFrom: string
  periodTo: string
  entryCount: number
  orderCount: number
  gross: number
  deductions: number
  netAmount: number
  status: SettlementStatus
  bankAccountLast4?: string
  bankIfsc?: string
  utrNumber?: string
  paidAt?: string
  createdAt: string
}

export interface SettlementBreakdownLine {
  entryType: LedgerEntryType
  label: string
  amount: number
  count: number
}

export interface Settlement extends SettlementListItem {
  bankHolderName?: string
  bankName?: string
  note?: string
  rowVersion?: string
  breakdown: SettlementBreakdownLine[]
  entries: LedgerEntry[]
  orders: SettlementOrder[]
}

export interface SettlementOrder {
  sellerOrderId: number
  orderNumber: string
  subOrderNumber: string
  placedAt: string
  deliveredAt: string
  saleAmount: number
  refundAmount: number
  commission: number
  commissionGst: number
  tcs: number
  shippingCredit: number
  netAmount: number
}

export interface SettlementParams {
  sellerId?: number
  status?: SettlementStatus
  from?: string
  to?: string
  search?: string
  pageNumber?: number
  pageSize?: number
}

// ---------------------------------------------------------------- Statements

export interface StatementTotals {
  openingBalance: number
  sales: number
  refunds: number
  commission: number
  commissionGst: number
  tcs: number
  shipping: number
  adjustments: number
  payouts: number
  closingBalance: number
  entryCount: number
}

export interface Statement {
  sellerId: number
  sellerCode: string
  storeName?: string
  legalName?: string
  gstin?: string
  from: string
  to: string
  totals: StatementTotals
  entries: LedgerEntry[]
}

// ---------------------------------------------------------------- Admin finance

export interface CommissionRule {
  id: number
  scope: CommissionScope
  categoryId?: number
  categoryName?: string
  sellerId?: number
  sellerName?: string
  sellerCode?: string
  percent: number
  fixedFee: number
  effectiveFrom: string
  effectiveTo?: string
  isActive: boolean
  isCurrent: boolean
  note?: string
  createdAt?: string
  rowVersion?: string
}

export interface SaveCommissionRule {
  scope: CommissionScope
  categoryId?: number
  sellerId?: number
  percent: number
  fixedFee: number
  effectiveFrom?: string
  effectiveTo?: string
  isActive: boolean
  note?: string
  rowVersion?: string
}

export interface CommissionPreview {
  percent: number
  fixedFee: number
  source: string
  ruleId?: number
}

export interface FinanceOverview {
  totals: {
    availableToSettle: number
    onHold: number
    pendingPayoutAmount: number
    pendingPayoutCount: number
    paidLast30Days: number
    deliveredAwaitingPosting: number
    commissionLast30Days: number
    tcsLast30Days: number
  }
  topBalances: Array<{ sellerId: number; sellerCode: string; sellerName?: string; available: number; onHold: number; nextReleaseAt?: string }>
  payoutSchedule: string
  tcsPercent: number
  commissionGstPercent: number
  settlementDelayDays: number
}

export interface CodCollection {
  id: number
  sellerOrderId: number
  orderId: number
  orderNumber: string
  subOrderNumber: string
  amount: number
  collectedAt: string
  courierName?: string
  awb?: string
  remittedAt?: string
  remittanceRef?: string
}

export interface CodCollectionList {
  page: import('@/lib/apiClient').PagedResult<CodCollection>
  totals: { collected: number; remitted: number; outstanding: number; outstandingCount: number }
}

// ---------------------------------------------------------------- Reports

export interface ReportPeriod {
  from: string
  to: string
  fromUtc: string
  toUtc: string
}

export interface ReportParams {
  from?: string
  to?: string
  sellerId?: number
  top?: number
  sortBy?: 'revenue' | 'units'
}

export interface DailyPoint {
  day: string
  orders: number
  amount: number
}

export interface LabelledCount {
  key: string
  label: string
  count: number
  amount: number
}

export interface TopProduct {
  productId: number
  productName: string
  productSlug?: string
  imageUrl?: string
  sellerId?: number
  sellerName?: string
  orders: number
  units: number
  revenue: number
  returnedUnits: number
}

export interface TopSeller {
  sellerId: number
  sellerCode: string
  sellerName?: string
  rating?: number
  isOfficialStore: boolean
  orders: number
  cancelled: number
  rto: number
  delivered: number
  units: number
  gmv: number
  returns: number
}

export interface AdminDashboard {
  period: ReportPeriod
  kpis: {
    orders: number
    units: number
    gmv: number
    cancelledValue: number
    returnedValue: number
    netSales: number
    averageOrderValue: number
    buyers: number
    newBuyers: number
    activeSellers: number
    deliveredUnits: number
    returnedUnits: number
    returnRatePercent: number
    commissionEarned: number
    tcsCollected: number
  }
  daily: DailyPoint[]
  orderStatuses: LabelledCount[]
  paymentMethods: LabelledCount[]
  topProducts: TopProduct[]
  topSellers: TopSeller[]
  queue: {
    sellersToReview: number
    productsToApprove: number
    ordersAwaitingAcceptance: number
    openReturns: number
    refundsToProcess: number
    paidNotPlaced: number
    openTickets: number
    reviewsToModerate: number
    settlementsToPay: number
    settlementsToPayAmount: number
    codNotRemitted: number
  }
}

export interface SalesDay {
  day: string
  orders: number
  units: number
  itemsValue: number
  discount: number
  shipping: number
  codFee: number
  gmv: number
  tax: number
  cancelled: number
  returned: number
  netSales: number
  codOrders: number
}

export interface SalesReport {
  period: ReportPeriod
  days: SalesDay[]
  totals: SalesDay
}

export interface ListReport<T> {
  period: ReportPeriod
  items: T[]
}

export interface ReturnsReport {
  period: ReportPeriod
  totals: {
    requests: number
    returns: number
    exchanges: number
    rejected: number
    cancelledByBuyer: number
    open: number
    refundValue: number
    unitsReturned: number
    unitsDelivered: number
    returnRatePercent: number
  }
  reasons: Array<{ reasonCode: string; label?: string; requests: number; exchanges: number; units: number; refundValue: number }>
  categories: Array<{ categoryId: number; categoryName: string; requests: number; units: number; refundValue: number }>
  sellers: Array<{ sellerId: number; sellerCode: string; sellerName?: string; requests: number; accepted: number; refundValue: number }>
}

export interface Reconciliation {
  period: ReportPeriod
  totals: {
    capturedCount: number
    capturedAmount: number
    onlineOrders: number
    onlineOrdersAmount: number
    gatewayRefunds: number
    bankRefunds: number
    codCollected: number
    codRemitted: number
    codOutstanding: number
    netGatewayAmount: number
  }
  isBalanced: boolean
  days: Array<{
    day: string
    capturedCount: number
    capturedAmount: number
    onlineOrders: number
    onlineOrdersAmount: number
    gatewayRefunds: number
    bankRefunds: number
    codCollected: number
    codRemitted: number
  }>
  payments: Array<{
    transactionId: number
    gateway: string
    gatewayPaymentId: string
    method?: string
    amount: number
    capturedAt: string
    intentAmount: number
    orderNumber?: string
    orderTotal?: number
    issue?: string
  }>
  exceptions: Array<{ type: string; reference?: string; orderNumber?: string; amount: number; at: string; detail: string }>
}

export interface SellerPayablesRow {
  sellerId: number
  sellerCode: string
  sellerName?: string
  legalName?: string
  gstin?: string
  gstStateCode?: string
  orders: number
  sales: number
  refunds: number
  netSales: number
  taxableValue: number
  commission: number
  commissionGst: number
  tcs: number
  shippingCredit: number
  netPayable: number
}

export interface SellerPayables {
  period: ReportPeriod
  sellers: SellerPayablesRow[]
  totals: SellerPayablesRow
}

export interface SellerSalesDashboard {
  period: ReportPeriod
  kpis: {
    orders: number
    units: number
    sales: number
    averageOrderValue: number
    cancelled: number
    rto: number
    delivered: number
    deliveredUnits: number
    returnedUnits: number
    returnRatePercent: number
    rating?: number
  }
  daily: DailyPoint[]
  queue: { toAccept: number; toPack: number; toShip: number; inTransit: number; openReturns: number; questionsToAnswer: number }
  topProducts: TopProduct[]
  payouts: SellerBalance
  lowStockCount: number
  outOfStockCount: number
}

// ---------------------------------------------------------------- Audit

export interface AuditEntry {
  id: number
  userId?: number
  userName?: string
  action: string
  entityType?: string
  entityId?: string
  oldValues?: string
  newValues?: string
  statusCode?: number
  correlationId?: string
  at: string
}

export interface AuditParams {
  entityType?: string
  action?: string
  from?: string
  to?: string
  failedOnly?: boolean
  search?: string
  pageNumber?: number
  pageSize?: number
}
