// Real API (Phase 2). Admin seller review queue (needs the sellers.review permission).
// Endpoints: GET /api/v1/admin/sellers, /counts, /{id}, /{id}/documents/{docId}/file
//            POST /{id}/start-review | request-changes | approve | reject | suspend | reinstate, /{id}/documents/{docId}/review
import { apiClient, type PagedResult } from '@/lib/apiClient'
import type { SellerApplication, SellerStatus } from './sellerOnboardingService'

export interface SellerListItem {
  id: number
  sellerCode: string
  storeName?: string
  slug?: string
  logoUrl?: string
  status: SellerStatus
  isOfficialStore: boolean
  ownerName?: string
  ownerMobile: string
  legalName?: string
  gstin?: string
  city?: string
  stateName?: string
  completedSteps: number
  totalSteps: number
  createdAt: string
  submittedAt?: string
  approvedAt?: string
}

export type SellerReviewAction = 'start-review' | 'request-changes' | 'approve' | 'reject' | 'suspend' | 'reinstate'

export interface SellerListParams {
  status?: SellerStatus
  search?: string
  pageNumber?: number
  pageSize?: number
  sortBy?: 'submittedAt' | 'createdAt' | 'storeName' | 'status'
  sortDir?: 'asc' | 'desc'
}

export const adminSellerService = {
  list: (params: SellerListParams) => apiClient.get<PagedResult<SellerListItem>>('/admin/sellers', { query: { ...params } }),

  counts: () => apiClient.get<Record<SellerStatus, number>>('/admin/sellers/counts'),

  get: (id: number) => apiClient.get<SellerApplication>(`/admin/sellers/${id}`),

  act: (id: number, action: SellerReviewAction, reason?: string, rowVersion?: string) =>
    apiClient.post<SellerApplication>(`/admin/sellers/${id}/${action}`, { reason: reason?.trim() || null, rowVersion }),

  reviewDocument: (id: number, documentId: number, approve: boolean, note?: string) =>
    apiClient.post<SellerApplication>(`/admin/sellers/${id}/documents/${documentId}/review`, { approve, note: note?.trim() || null }),

  downloadDocument: (id: number, documentId: number) => apiClient.getBlob(`/admin/sellers/${id}/documents/${documentId}/file`),
}
