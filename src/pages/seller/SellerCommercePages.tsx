import { useCallback, useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ArrowLeft, Search } from 'lucide-react'
import SellerNav, { NotApprovedPanel, errorMessage, isNotApproved } from '@/components/seller/SellerNav'
import CouponsManager from '@/components/commerce/CouponsManager'
import { Breadcrumbs, ErrorState, OrderStatusBadge, PageLoader, PaymentBadge, ProductImage } from '@/components/ui'
import { sellerOrdersService } from '@/services/commerceService'
import type { OrderDetail, SellerOrderListItem } from '@/types/commerce'
import type { PagedResult } from '@/lib/apiClient'
import { formatDateTime } from '@/lib/format'
import { OrderDetailView } from '@/pages/store/OrdersPages'
import { formatPrice2 } from '@/pages/store/CartPage'

/** Seller > Orders: the seller's part of each order (read-only; accept/pack/ship arrive in Phase 5). */
export function SellerOrdersPage() {
  const [page, setPage] = useState<PagedResult<SellerOrderListItem> | null>(null)
  const [pageNumber, setPageNumber] = useState(1)
  const [search, setSearch] = useState('')
  const [query, setQuery] = useState<string | undefined>()
  const [error, setError] = useState<unknown>(null)

  const load = useCallback(async () => {
    setError(null)
    try {
      setPage(await sellerOrdersService.list({ pageNumber, pageSize: 20, search: query }))
    } catch (e) {
      setError(e)
    }
  }, [pageNumber, query])

  useEffect(() => {
    void load()
  }, [load])

  return (
    <div className="container-page py-8">
      <Breadcrumbs items={[{ label: 'Seller panel', to: '/seller/dashboard' }, { label: 'Orders' }]} />
      <h1 className="mt-4 mb-6 text-3xl font-extrabold">Orders</h1>
      <SellerNav />
      {isNotApproved(error) ? (
        <NotApprovedPanel />
      ) : (
        <>
          <form
            className="relative mb-4 max-w-md"
            onSubmit={(e) => {
              e.preventDefault()
              setPageNumber(1)
              setQuery(search.trim() || undefined)
            }}
          >
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden />
            <input className="input pl-9" placeholder="Order number" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search orders" />
          </form>
          {error !== null && <ErrorState message={errorMessage(error, 'Could not load orders.')} onRetry={load} />}
          {!page && error === null && <PageLoader label="Loading orders…" />}
          {page && (
            <div className="card divide-y divide-slate-100">
              {page.items.length === 0 && <p className="p-10 text-center text-sm text-slate-500">No orders yet. New orders also arrive by SMS.</p>}
              {page.items.map((o) => (
                <Link key={o.sellerOrderId} to={`/seller/orders/${o.subOrderNumber}`} className="flex flex-wrap items-center gap-4 p-4 hover:bg-slate-50">
                  <ProductImage src={o.firstItemImageUrl} alt="" className="h-12 w-12 rounded-lg" />
                  <div className="min-w-0 flex-1 text-sm">
                    <p className="font-semibold text-navy-900">
                      {o.subOrderNumber} · {o.firstItemName}
                      {o.lineCount > 1 && <span className="font-normal text-slate-500"> and {o.lineCount - 1} more</span>}
                    </p>
                    <p className="text-xs text-slate-500">
                      {formatDateTime(o.placedAt)} · {o.itemCount} item{o.itemCount === 1 ? '' : 's'} · ship to {o.shipCity} {o.shipPincode}
                    </p>
                  </div>
                  <PaymentBadge status={o.paymentStatus} method={o.paymentMethod} />
                  <OrderStatusBadge status={o.status} />
                  <p className="w-24 text-right font-bold">{formatPrice2(o.total)}</p>
                </Link>
              ))}
            </div>
          )}
          {page && page.totalPages > 1 && (
            <div className="mt-4 flex justify-center gap-3">
              <button className="btn btn-outline btn-sm" disabled={!page.hasPreviousPage} onClick={() => setPageNumber((n) => n - 1)}>
                Previous
              </button>
              <button className="btn btn-outline btn-sm" disabled={!page.hasNextPage} onClick={() => setPageNumber((n) => n + 1)}>
                Next
              </button>
            </div>
          )}
        </>
      )}
    </div>
  )
}

export function SellerOrderDetailPage() {
  const { orderNumber = '' } = useParams()
  const [order, setOrder] = useState<OrderDetail | null>(null)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    setError(null)
    try {
      setOrder(await sellerOrdersService.get(orderNumber))
    } catch (e) {
      setError(errorMessage(e, 'Could not load the order.'))
    }
  }, [orderNumber])

  useEffect(() => {
    void load()
  }, [load])

  return (
    <div className="container-page py-8">
      <Link to="/seller/orders" className="inline-flex items-center gap-1 text-sm font-semibold text-navy-700 hover:underline">
        <ArrowLeft className="h-4 w-4" aria-hidden /> All orders
      </Link>
      {error && <ErrorState message={error} onRetry={load} />}
      {!order && !error && <PageLoader label="Loading order…" />}
      {order && (
        <>
          <h1 className="mt-4 text-3xl font-extrabold">Order {order.sellerOrders[0]?.subOrderNumber ?? order.orderNumber}</h1>
          <p className="mt-1 text-sm text-slate-500">
            Placed {formatDateTime(order.placedAt)} by {order.buyerName}
          </p>
          <OrderDetailView order={order} audience="seller" />
        </>
      )}
    </div>
  )
}

/** Seller > Coupons: seller-funded coupons that apply only to this seller's products. */
export function SellerCouponsPage() {
  return (
    <div className="container-page py-8">
      <Breadcrumbs items={[{ label: 'Seller panel', to: '/seller/dashboard' }, { label: 'Coupons' }]} />
      <h1 className="mt-4 mb-2 text-3xl font-extrabold">Coupons</h1>
      <p className="mb-6 text-sm text-slate-600">Your coupons apply only to your products, and you fund the discount.</p>
      <SellerNav />
      <CouponsManager scope="seller" />
    </div>
  )
}
