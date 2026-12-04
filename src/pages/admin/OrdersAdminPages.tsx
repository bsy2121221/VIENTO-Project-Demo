import { useCallback, useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ArrowLeft, Search } from 'lucide-react'
import { AdminPageHeader } from '@/components/layout/AdminLayout'
import { ErrorState, OrderStatusBadge, PageLoader, PaymentBadge, ProductImage } from '@/components/ui'
import { adminOrdersService } from '@/services/commerceService'
import type { OrderDetail, OrderListItem, OrderListParams, PaymentMethod, PaymentStatus } from '@/types/commerce'
import { PAYMENT_METHOD_LABELS } from '@/types/commerce'
import type { PagedResult } from '@/lib/apiClient'
import { formatDateTime } from '@/lib/format'
import { OrderDetailView } from '@/pages/store/OrdersPages'
import { formatPrice2 } from '@/pages/store/CartPage'
import { ReasonDialog } from '@/components/orders/FulfilmentUi'
import { useToast } from '@/context/ToastContext'
import { errorMessage } from '@/components/seller/SellerNav'
import { adminFulfilmentService } from '@/services/fulfilmentService'
import { BUYER_CANCEL_REASONS } from '@/types/fulfilment'

/** All orders (needs orders.manage). The detail page has the fulfilment actions for every seller part of the order. */
export function OrdersAdminPage() {
  const [params, setParams] = useState<OrderListParams>({ pageNumber: 1, pageSize: 20, sortBy: 'placedAt', sortDir: 'desc' })
  const [search, setSearch] = useState('')
  const [page, setPage] = useState<PagedResult<OrderListItem> | null>(null)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    setError(null)
    try {
      setPage(await adminOrdersService.list(params))
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load orders.')
    }
  }, [params])

  useEffect(() => {
    void load()
  }, [load])

  const set = (patch: Partial<OrderListParams>) => setParams((p) => ({ ...p, pageNumber: 1, ...patch }))

  return (
    <>
      <AdminPageHeader title="Orders" description="Every order placed on the marketplace. Open an order to accept, ship, cancel or update delivery for any seller." />
      <div className="card mb-4 flex flex-col gap-3 p-4 lg:flex-row lg:items-center">
        <form
          className="relative flex-1"
          onSubmit={(e) => {
            e.preventDefault()
            set({ search: search.trim() || undefined })
          }}
        >
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden />
          <input className="input pl-9" placeholder="Order number, buyer name or mobile" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search orders" />
        </form>
        <select className="input lg:w-44" value={params.paymentMethod ?? ''} onChange={(e) => set({ paymentMethod: (e.target.value || undefined) as PaymentMethod | undefined })} aria-label="Payment method">
          <option value="">All payment methods</option>
          <option value="online">Online</option>
          <option value="cod">Cash on delivery</option>
        </select>
        <select className="input lg:w-44" value={params.paymentStatus ?? ''} onChange={(e) => set({ paymentStatus: (e.target.value || undefined) as PaymentStatus | undefined })} aria-label="Payment status">
          <option value="">All payment statuses</option>
          <option value="paid">Paid</option>
          <option value="pending">Pending (COD)</option>
          <option value="refunded">Refunded</option>
        </select>
      </div>

      {error && <ErrorState message={error} onRetry={load} />}
      {!page && !error && <PageLoader label="Loading orders…" />}
      {page && (
        <div className="card overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-left text-xs font-semibold tracking-wide text-slate-500 uppercase">
              <tr>
                <th className="px-4 py-3">Order</th>
                <th className="px-4 py-3">Buyer</th>
                <th className="px-4 py-3">Items</th>
                <th className="px-4 py-3">Payment</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {page.items.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-slate-500">
                    No orders match.
                  </td>
                </tr>
              )}
              {page.items.map((o) => (
                <tr key={o.orderNumber} className="hover:bg-slate-50">
                  <td className="px-4 py-3">
                    <Link to={`/admin/orders/${o.orderNumber}`} className="font-semibold text-navy-900 hover:underline">
                      {o.orderNumber}
                    </Link>
                    <p className="text-xs text-slate-500">{formatDateTime(o.placedAt)}</p>
                  </td>
                  <td className="px-4 py-3">
                    <p className="text-navy-900">{o.buyerName}</p>
                    <p className="text-xs text-slate-500">
                      {o.buyerMobile} · {o.shipCity} {o.shipPincode}
                    </p>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <ProductImage src={o.firstItemImageUrl} alt="" className="h-9 w-9 rounded" />
                      <span className="text-xs text-slate-600">
                        {o.itemCount} item{o.itemCount === 1 ? '' : 's'}
                        {o.sellerCount > 1 && ` · ${o.sellerCount} sellers`}
                      </span>
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <p className="text-xs text-slate-600">{PAYMENT_METHOD_LABELS[o.paymentMethod]}</p>
                    <PaymentBadge status={o.paymentStatus} method={o.paymentMethod} />
                  </td>
                  <td className="px-4 py-3">
                    <OrderStatusBadge status={o.status} />
                  </td>
                  <td className="px-4 py-3 text-right font-semibold">
                    {formatPrice2(o.grandTotal)}
                    {o.couponCode && <p className="text-xs font-normal text-emerald-700">{o.couponCode}</p>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {page.totalPages > 1 && (
            <div className="flex items-center justify-between border-t border-slate-100 px-4 py-3 text-sm">
              <span className="text-slate-500">
                {page.totalCount} orders · page {page.pageNumber} of {page.totalPages}
              </span>
              <div className="flex gap-2">
                <button className="btn btn-outline btn-sm" disabled={!page.hasPreviousPage} onClick={() => setParams((p) => ({ ...p, pageNumber: (p.pageNumber ?? 1) - 1 }))}>
                  Previous
                </button>
                <button className="btn btn-outline btn-sm" disabled={!page.hasNextPage} onClick={() => setParams((p) => ({ ...p, pageNumber: (p.pageNumber ?? 1) + 1 }))}>
                  Next
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </>
  )
}

export function OrderDetailAdminPage() {
  const { id = '' } = useParams()
  const [order, setOrder] = useState<OrderDetail | null>(null)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    setError(null)
    try {
      setOrder(await adminOrdersService.get(id))
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load the order.')
    }
  }, [id])

  useEffect(() => {
    void load()
  }, [load])

  if (error) return <ErrorState message={error} onRetry={load} />
  if (!order) return <PageLoader label="Loading order…" />

  return (
    <>
      <Link to="/admin/orders" className="mb-4 inline-flex items-center gap-1 text-sm font-semibold text-navy-700 hover:underline">
        <ArrowLeft className="h-4 w-4" aria-hidden /> All orders
      </Link>
      <AdminPageHeader
        title={`Order ${order.orderNumber}`}
        description={`Placed ${formatDateTime(order.placedAt)} by ${order.buyerName} (${order.buyerMobile}${order.buyerEmail ? `, ${order.buyerEmail}` : ''})`}
        actions={
          <div className="flex items-center gap-2">
            <OrderStatusBadge status={order.status} />
            <AdminCancelButton order={order} onDone={() => void load()} />
          </div>
        }
      />
      <OrderDetailView order={order} audience="admin" onChanged={() => void load()} />
    </>
  )
}

/** Cancels every line of the order that has not shipped yet (refunds the buyer when paid online). */
function AdminCancelButton({ order, onDone }: { order: OrderDetail; onDone: () => void }) {
  const toast = useToast()
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const cancellable = order.sellerOrders.some((so) => so.allowedActions.includes('cancel'))
  if (!cancellable) return null
  return (
    <>
      <button className="btn btn-outline btn-sm text-red-700" onClick={() => setOpen(true)}>
        Cancel order
      </button>
      <ReasonDialog
        open={open}
        title={`Cancel ${order.orderNumber}`}
        reasons={[...BUYER_CANCEL_REASONS]}
        busy={busy}
        confirmLabel="Cancel all unshipped items"
        onClose={() => setOpen(false)}
        onSubmit={async (code, note) => {
          setBusy(true)
          try {
            const r = await adminFulfilmentService.cancelOrder(order.orderNumber, { reasonCode: code, reason: note })
            toast.success('Order cancelled', r.refundAmount > 0 ? `Refund of ${formatPrice2(r.refundAmount)} started.` : `${r.cancelledItems} item(s) cancelled.`)
            setOpen(false)
            onDone()
          } catch (e) {
            toast.error('Could not cancel', errorMessage(e, 'Please try again.'))
          } finally {
            setBusy(false)
          }
        }}
      />
    </>
  )
}
