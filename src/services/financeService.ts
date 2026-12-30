import { apiClient, type PagedResult } from '@/lib/apiClient'
import type {
  AdminDashboard,
  AuditEntry,
  AuditParams,
  CodCollectionList,
  CommissionPreview,
  CommissionRule,
  CommissionScope,
  FinanceOverview,
  LedgerEntry,
  LedgerParams,
  ListReport,
  Posting,
  PostingParams,
  PostingRunResult,
  Reconciliation,
  ReportParams,
  ReturnsReport,
  SalesReport,
  SaveCommissionRule,
  SellerBalance,
  SellerPayables,
  SellerSalesDashboard,
  Settlement,
  SettlementListItem,
  SettlementParams,
  Statement,
  TopProduct,
  TopSeller,
  MarketplaceSettings,
} from '@/types/finance'

/** Saves a downloaded Blob under the given file name. */
export function saveBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = fileName
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}

/** yyyy-MM-dd of a local date (report periods are India-time dates). */
export const isoDay = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

export const daysAgo = (n: number) => {
  const d = new Date()
  d.setDate(d.getDate() - n)
  return isoDay(d)
}

const enc = encodeURIComponent

/** The seller's own payments and sales reports (/seller/...). */
export const sellerFinanceService = {
  dashboard: (params: ReportParams = {}) => apiClient.get<SellerSalesDashboard>('/seller/reports/dashboard', { query: { ...params } }),
  sales: (params: ReportParams = {}) => apiClient.get<SalesReport>('/seller/reports/sales', { query: { ...params } }),
  salesCsv: (params: ReportParams = {}) => apiClient.getBlob('/seller/reports/sales', { query: { ...params, format: 'csv' } }),
  topProducts: (params: ReportParams = {}) => apiClient.get<ListReport<TopProduct>>('/seller/reports/top-products', { query: { ...params } }),
  summary: () => apiClient.get<SellerBalance>('/seller/payments/summary'),
  ledger: (params: LedgerParams = {}) => apiClient.get<PagedResult<LedgerEntry>>('/seller/ledger', { query: { ...params } }),
  postings: (params: PostingParams = {}) => apiClient.get<PagedResult<Posting>>('/seller/payments/orders', { query: { ...params } }),
  settlements: (params: SettlementParams = {}) => apiClient.get<PagedResult<SettlementListItem>>('/seller/settlements', { query: { ...params } }),
  settlement: (settlementNumber: string) => apiClient.get<Settlement>(`/seller/settlements/${enc(settlementNumber)}`),
  statement: (from?: string, to?: string) => apiClient.get<Statement>('/seller/statement', { query: { from, to } }),
  statementFile: (format: 'csv' | 'pdf', from?: string, to?: string) => apiClient.getBlob('/seller/statement', { query: { from, to, format } }),
}

/** Admin finance (finance.view to read, finance.payout to change money). */
export const adminFinanceService = {
  overview: () => apiClient.get<FinanceOverview>('/admin/finance/overview'),

  marketplace: () => apiClient.get<MarketplaceSettings>('/admin/finance/marketplace-config'),
  saveMarketplace: (body: MarketplaceSettings) => apiClient.put<MarketplaceSettings>('/admin/finance/marketplace-config', body),

  rules: (params: { scope?: CommissionScope; sellerId?: number; categoryId?: number } = {}) =>
    apiClient.get<CommissionRule[]>('/admin/finance/commission-rules', { query: { ...params } }),
  createRule: (body: SaveCommissionRule) => apiClient.post<CommissionRule>('/admin/finance/commission-rules', body),
  updateRule: (id: number, body: SaveCommissionRule) => apiClient.put<CommissionRule>(`/admin/finance/commission-rules/${id}`, body),
  deleteRule: (id: number) => apiClient.delete(`/admin/finance/commission-rules/${id}`),
  preview: (sellerId: number, categoryId?: number, at?: string) =>
    apiClient.get<CommissionPreview>('/admin/finance/commission-rules/preview', { query: { sellerId, categoryId, at } }),

  runPosting: (sellerOrderId?: number) => apiClient.post<PostingRunResult>('/admin/finance/postings/run', undefined, { query: { sellerOrderId } }),
  postings: (params: PostingParams = {}) => apiClient.get<PagedResult<Posting>>('/admin/finance/postings', { query: { ...params } }),
  ledger: (params: LedgerParams = {}) => apiClient.get<PagedResult<LedgerEntry>>('/admin/finance/ledger', { query: { ...params } }),
  adjust: (sellerId: number, amount: number, reason: string, subOrderNumber?: string) =>
    apiClient.post<LedgerEntry>('/admin/finance/adjustments', { sellerId, amount, reason, subOrderNumber: subOrderNumber || undefined }),
  statement: (sellerId: number, from?: string, to?: string) => apiClient.get<Statement>(`/admin/finance/sellers/${sellerId}/statement`, { query: { from, to } }),
  statementFile: (sellerId: number, format: 'csv' | 'pdf', from?: string, to?: string) =>
    apiClient.getBlob(`/admin/finance/sellers/${sellerId}/statement`, { query: { from, to, format } }),

  cod: (params: { remitted?: boolean; from?: string; to?: string; search?: string; pageNumber?: number; pageSize?: number } = {}) =>
    apiClient.get<CodCollectionList>('/admin/finance/cod-collections', { query: { ...params } }),
  codRemitted: (ids: number[], remittanceRef: string, remittedAt?: string) =>
    apiClient.post<{ updated: number; amount: number }>('/admin/finance/cod-collections/remitted', { ids, remittanceRef, remittedAt }),

  settlements: (params: SettlementParams = {}) => apiClient.get<PagedResult<SettlementListItem>>('/admin/settlements', { query: { ...params } }),
  generate: (body: { periodTo?: string; sellerId?: number; note?: string } = {}) => apiClient.post<SettlementListItem[]>('/admin/settlements/generate', body),
  settlement: (id: number) => apiClient.get<Settlement>(`/admin/settlements/${id}`),
  markPaid: (id: number, utrNumber: string, rowVersion?: string, paidAt?: string, note?: string) =>
    apiClient.post<Settlement>(`/admin/settlements/${id}/mark-paid`, { utrNumber, rowVersion, paidAt, note }),
  cancel: (id: number, reason: string, rowVersion?: string) => apiClient.post<Settlement>(`/admin/settlements/${id}/cancel`, { reason, rowVersion }),
}

export type ReportName = 'sales' | 'top-products' | 'top-sellers' | 'returns' | 'reconciliation' | 'seller-payables'

/** Admin dashboards and reports (reports.view). */
export const adminReportsService = {
  dashboard: (params: ReportParams = {}) => apiClient.get<AdminDashboard>('/admin/reports/dashboard', { query: { ...params } }),
  sales: (params: ReportParams = {}) => apiClient.get<SalesReport>('/admin/reports/sales', { query: { ...params } }),
  topProducts: (params: ReportParams = {}) => apiClient.get<ListReport<TopProduct>>('/admin/reports/top-products', { query: { ...params } }),
  topSellers: (params: ReportParams = {}) => apiClient.get<ListReport<TopSeller>>('/admin/reports/top-sellers', { query: { ...params } }),
  returns: (params: ReportParams = {}) => apiClient.get<ReturnsReport>('/admin/reports/returns', { query: { ...params } }),
  reconciliation: (params: ReportParams = {}) => apiClient.get<Reconciliation>('/admin/reports/reconciliation', { query: { ...params } }),
  sellerPayables: (params: ReportParams = {}) => apiClient.get<SellerPayables>('/admin/reports/seller-payables', { query: { ...params } }),
  csv: (report: ReportName, params: ReportParams = {}) => apiClient.getBlob(`/admin/reports/${report}/csv`, { query: { ...params } }),
}

/** The audit log (SuperAdmin). */
export const auditService = {
  list: (params: AuditParams = {}) => apiClient.get<PagedResult<AuditEntry>>('/admin/audit', { query: { ...params } }),
}
