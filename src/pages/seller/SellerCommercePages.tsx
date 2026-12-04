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

const ORDER_TABS = [
  { key: 'placed', label: 'To accept', statuses: 'placed' },
  { key: 'confirmed', label: 'To pack', statuses: 'confirmed' },
  { key: 'toShip', label: 'To ship', statuses: 'packed,readyToShip' },
  { key: 'transit', label: 'In transit', statuses: 'shipped,outForDelivery' },
  { key: 'delivered', label: 'Delivered', statuses: 'delivered' },
  { key: 'closed', label: 'Cancelled / RTO', statuses: 'cancelled,rto' },
  { key: 'all', label: 'All', statuses: undefined },
] as const

/** Seller > Orders: the seller's part of each order, by fulfilment step. Open an order to accept, pack and ship it. */
export function SellerOrdersPage() {
  const [page, setPage] = useState<PagedResult<SellerOrderListItem> | null>(null)
  const [pageNumber, setPageNumber] = useState(1)
  const [search, setSearch] = useState('')
  const [query, setQuery] = useState<string | undefined>()
  const [tab, setTab] = useState<(typeof ORDER_TABS)[number]['key']>('placed')
  const [error, setError] = useState<unknown>(null)

  const load = useCallback(async () => {
    setError(null)
    try {
      const statuses = ORDER_TABS.find((t) => t.key === tab)?.statuses
      setPage(await sellerOrdersService.list({ pageNumber, pageSize: 20, search: query, statuses }))
    } catch (e) {
      setError(e)
    }
  }, [pageNumber, query, tab])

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
          <div className="no-scrollbar mb-4 flex gap-1 overflow-x-auto" role="tablist" aria-label="Order status">
            {ORDER_TABS.map((t) => (
              <button
                key={t.key}
                role="tab"
                aria-selected={tab === t.key}
                onClick={() => {
                  setTab(t.key)
                  setPageNumber(1)
                }}
                className={`shrink-0 rounded-full px-4 py-1.5 text-sm font-semibold ${tab === t.key ? 'bg-navy-900 text-white' : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50'}`}
              >
                {t.label}
              </button>
            ))}
          </div>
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
              {page.items.length === 0 && <p className="p-10 text-center text-sm text-slate-500">No orders here. New orders also arrive by SMS.</p>}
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
                    {o.acceptBy && <p className="text-xs font-semibold text-amber-700">Accept by {formatDateTime(o.acceptBy)}</p>}
                    {o.openReturns > 0 && <p className="text-xs font-semibold text-sky-700">{o.openReturns} open return{o.openReturns === 1 ? '' : 's'}</p>}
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
          <OrderDetailView order={order} audience="seller" onChanged={() => void load()} />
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
