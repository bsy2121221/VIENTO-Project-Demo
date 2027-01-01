// Real API (Phase 5): cancellations, returns, fulfilment, shipping, refunds and GST documents.
//   Buyer:  POST /me/orders/{no}/cancel, POST /me/orders/{no}/returns, POST /me/returns/images, GET /me/returns(/{no}),
//           POST /me/returns/{no}/cancel, GET /me/documents/{kind}/{id}
//   Seller: /seller/orders/{sub}/accept|pack|shipment|dispatch|delivery|cancel|label, /seller/shipping/setup,
//           /seller/returns(/{no}/approve|reject|picked-up|received|replacement|complete), /seller/documents/{kind}/{id}
//   Admin:  /admin/seller-orders/{sub}/..., /admin/orders/{no}/cancel, /admin/returns..., /admin/refunds...,
//           /admin/payments/paid-not-placed, /admin/payments/{intentId}/refund
//   Dev:    POST /shipping/simulated/{awb}/events (simulated courier scans)
import { apiClient, type PagedResult } from '@/lib/apiClient'
import type { OrderDetail } from '@/types/commerce'
import type {
  CancelResult,
  CreateReturnInput,
  PaidNotPlaced,
  Refund,
  RefundListParams,
  ReturnDetail,
  ReturnListItem,
  ReturnListParams,
  ShipmentInput,
  ShipmentStatus,
  ShippingSetup,
} from '@/types/fulfilment'

const enc = encodeURIComponent

export const buyerFulfilmentService = {
  cancel: (orderNumber: string, body: { itemIds?: number[]; reasonCode: string; reason?: string }) =>
    apiClient.post<CancelResult>(`/me/orders/${enc(orderNumber)}/cancel`, body),
  createReturn: (orderNumber: string, input: CreateReturnInput) => apiClient.post<ReturnDetail>(`/me/orders/${enc(orderNumber)}/returns`, input),
  uploadPhoto: (file: File) => {
    const form = new FormData()
    form.append('file', file)
    return apiClient.post<{ key: string; contentType: string; sizeBytes: number }>('/me/returns/images', form)
  },
  listReturns: (params: ReturnListParams = {}) => apiClient.get<PagedResult<ReturnListItem>>('/me/returns', { query: { ...params } }),
  getReturn: (returnNumber: string) => apiClient.get<ReturnDetail>(`/me/returns/${enc(returnNumber)}`),
  cancelReturn: (returnNumber: string) => apiClient.post<ReturnDetail>(`/me/returns/${enc(returnNumber)}/cancel`),
}

/** Seller (their own orders) or admin (any order): the same fulfilment steps under different base paths. */
export const fulfilmentService = (scope: 'seller' | 'admin') => {
  const base = scope === 'seller' ? '/seller/orders' : '/admin/seller-orders'
  return {
    setup: () => apiClient.get<ShippingSetup>(`/${scope}/shipping/setup`),
    /** Seller only: where couriers collect this seller's parcels (own Shiprocket pickup location). */
    pickupLocation: () => apiClient.get<{ nickname?: string; bookingNickname: string; status?: string; isOfficialStore: boolean }>(`/seller/shipping/pickup-location`),
    accept: (sub: string) => apiClient.post<OrderDetail>(`${base}/${enc(sub)}/accept`),
    pack: (sub: string, parcel: { weightGrams: number; lengthCm: number; breadthCm: number; heightCm: number }) =>
      apiClient.post<OrderDetail>(`${base}/${enc(sub)}/pack`, parcel),
    createShipment: (sub: string, input: ShipmentInput) => apiClient.post<OrderDetail>(`${base}/${enc(sub)}/shipment`, input),
    cancelShipment: (sub: string) => apiClient.delete<OrderDetail>(`${base}/${enc(sub)}/shipment`),
    dispatch: (sub: string) => apiClient.post<OrderDetail>(`${base}/${enc(sub)}/dispatch`),
    delivery: (sub: string, status: ShipmentStatus, note?: string) => apiClient.post<OrderDetail>(`${base}/${enc(sub)}/delivery`, { status, note }),
    cancel: (sub: string, reasonCode: string, reason?: string) => apiClient.post<CancelResult>(`${base}/${enc(sub)}/cancel`, { reasonCode, reason }),
    label: (sub: string) => apiClient.getBlob(`${base}/${enc(sub)}/label`),
  }
}

export const returnsService = (scope: 'seller' | 'admin') => {
  const base = `/${scope}/returns`
  return {
    list: (params: ReturnListParams = {}) => apiClient.get<PagedResult<ReturnListItem>>(base, { query: { ...params } }),
    get: (returnNumber: string) => apiClient.get<ReturnDetail>(`${base}/${enc(returnNumber)}`),
    approve: (returnNumber: string, note?: string) => apiClient.post<ReturnDetail>(`${base}/${enc(returnNumber)}/approve`, { note }),
    reject: (returnNumber: string, note: string) => apiClient.post<ReturnDetail>(`${base}/${enc(returnNumber)}/reject`, { note }),
    pickedUp: (returnNumber: string) => apiClient.post<ReturnDetail>(`${base}/${enc(returnNumber)}/picked-up`),
    received: (returnNumber: string, note?: string) => apiClient.post<ReturnDetail>(`${base}/${enc(returnNumber)}/received`, { note }),
    shipReplacement: (returnNumber: string, input: ShipmentInput) => apiClient.post<ReturnDetail>(`${base}/${enc(returnNumber)}/replacement`, input),
    complete: (returnNumber: string) => apiClient.post<ReturnDetail>(`${base}/${enc(returnNumber)}/complete`),
  }
}

export const adminFulfilmentService = {
  cancelOrder: (orderNumber: string, body: { itemIds?: number[]; reasonCode: string; reason?: string }) =>
    apiClient.post<CancelResult>(`/admin/orders/${enc(orderNumber)}/cancel`, body),
  refunds: (params: RefundListParams = {}) => apiClient.get<PagedResult<Refund>>('/admin/refunds', { query: { ...params } }),
  bankDetails: (id: number) =>
    apiClient.get<{ refundNumber: string; amount: number; holderName: string; accountNumber: string; ifsc: string }>(`/admin/refunds/${id}/bank`),
  markPaid: (id: number, utrNumber: string) => apiClient.post<Refund>(`/admin/refunds/${id}/mark-paid`, { utrNumber }),
  retry: (id: number) => apiClient.post<Refund>(`/admin/refunds/${id}/retry`),
  paidNotPlaced: () => apiClient.get<PaidNotPlaced[]>('/admin/payments/paid-not-placed'),
  refundPayment: (intentId: string) => apiClient.post<Refund>(`/admin/payments/${intentId}/refund`),
}

/** Development only: a courier scan for a simulated parcel. */
export const simulateTracking = (awb: string, status: ShipmentStatus) =>
  apiClient.post<{ status: string; result: string }>(`/shipping/simulated/${enc(awb)}/events`, { status })

/** Downloads a private file (invoice, credit note, label) with the access token and opens it in a new tab. */
export async function openPrivateFile(pathOrBlob: string | Promise<Blob>, fileName?: string) {
  const blob = typeof pathOrBlob === 'string' ? await apiClient.getBlob(pathOrBlob) : await pathOrBlob
  const url = URL.createObjectURL(blob)
  const opened = window.open(url, '_blank')
  if (!opened) {
    const a = document.createElement('a')
    a.href = url
    a.download = fileName ?? 'document.pdf'
    a.click()
  }
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}
