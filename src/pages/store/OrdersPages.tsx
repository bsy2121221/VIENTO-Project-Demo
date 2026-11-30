import { useCallback, useEffect, useState } from 'react'
import { Link, Navigate, useParams } from 'react-router-dom'
import { ArrowRight, CalendarClock, FileSearch, MapPin, PackageSearch, Receipt } from 'lucide-react'
import OrderTimeline from '@/components/product/OrderTimeline'
import { Breadcrumbs, EmptyState, ErrorState, OrderStatusBadge, PageLoader, PaymentBadge, ProductImage } from '@/components/ui'
import { myOrdersService } from '@/services/commerceService'
import type { OrderDetail, OrderListItem } from '@/types/commerce'
import { PAYMENT_METHOD_LABELS } from '@/types/commerce'
import type { PagedResult } from '@/lib/apiClient'
import { formatDate } from '@/lib/format'
import { isApiError } from '@/lib/apiError'
import { formatPrice2 } from './CartPage'

/** Orders are now in the customer's account, so "Track order" sends signed-in shoppers to My orders. */
export function TrackOrderPage() {
  return <Navigate to="/orders" replace />
}

/* ---------- My orders ---------- */
export function MyOrdersPage() {
  const [page, setPage] = useState<PagedResult<OrderListItem> | null>(null)
  const [pageNumber, setPageNumber] = useState(1)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    setError(null)
    try {
      setPage(await myOrdersService.list({ pageNumber, pageSize: 10 }))
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load your orders.')
    }
  }, [pageNumber])

  useEffect(() => {
    void load()
  }, [load])

  return (
    <div className="container-page py-8">
      <Breadcrumbs items={[{ label: 'Home', to: '/' }, { label: 'My orders' }]} />
      <h1 className="mt-4 text-3xl font-extrabold">My orders</h1>
      {error && <ErrorState message={error} onRetry={load} />}
      {!page && !error && <PageLoader label="Loading your orders…" />}
      {page && page.items.length === 0 && (
        <div className="card mt-8">
          <EmptyState
            icon={<PackageSearch className="h-8 w-8" />}
            title="No orders yet"
            description="Orders you place will appear here."
            action={
              <Link to="/products" className="btn btn-primary">
                Start shopping
              </Link>
            }
          />
        </div>
      )}
      {page && page.items.length > 0 && (
        <>
          <ul className="mt-8 space-y-4">
            {page.items.map((o) => (
              <li key={o.orderNumber}>
                <Link to={`/orders/${o.orderNumber}`} className="card flex flex-wrap items-center gap-4 p-5 transition hover:border-slate-300 hover:shadow-md">
                  <ProductImage src={o.firstItemImageUrl} alt="" className="h-16 w-16 rounded-lg" />
                  <div className="min-w-0 flex-1">
                    <p className="font-bold text-navy-900">
                      {o.firstItemName}
                      {o.lineCount > 1 && <span className="font-normal text-slate-500"> and {o.lineCount - 1} more</span>}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {o.orderNumber} · {formatDate(o.placedAt)} · {o.itemCount} item{o.itemCount === 1 ? '' : 's'}
                    </p>
                    <div className="mt-2 flex flex-wrap gap-2">
                      <OrderStatusBadge status={o.status} />
                      <PaymentBadge status={o.paymentStatus} method={o.paymentMethod} />
                    </div>
                  </div>
                  <p className="font-display text-lg font-extrabold text-navy-900">{formatPrice2(o.grandTotal)}</p>
                  <ArrowRight className="h-5 w-5 text-slate-400" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
          {page.totalPages > 1 && (
            <div className="mt-6 flex justify-center gap-3">
              <button className="btn btn-outline btn-sm" disabled={!page.hasPreviousPage} onClick={() => setPageNumber((n) => n - 1)}>
                Previous
              </button>
              <span className="self-center text-sm text-slate-500">
                Page {page.pageNumber} of {page.totalPages}
              </span>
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

/** Order details: sections per seller parcel, price breakdown, address and status timeline. Used by buyer, seller and admin pages. */
export function OrderDetailView({ order, audience }: { order: OrderDetail; audience: 'buyer' | 'seller' | 'admin' }) {
  const a = order.shippingAddress
  return (
    <>
      <div className="card mt-6 p-6 sm:p-8">
        <OrderTimeline order={order} />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <section className="space-y-4 lg:col-span-2" aria-label="Items">
          {order.sellerOrders.map((so) => (
            <div key={so.subOrderNumber} className="card">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 py-3 text-sm">
                <span>
                  <span className="font-semibold text-navy-900">{audience === 'seller' ? 'Your items' : `Sold by ${so.seller.name}`}</span>
                  <span className="ml-2 text-xs text-slate-500">{so.subOrderNumber}</span>
                </span>
                <OrderStatusBadge status={so.status} />
              </div>
              <ul className="divide-y divide-slate-100">
                {so.items.map((i) => (
                  <li key={i.variantId} className="flex items-center gap-4 px-5 py-4">
                    <ProductImage src={i.imageUrl} alt="" className="h-16 w-16 rounded-lg" />
                    <div className="min-w-0 flex-1 text-sm">
                      {i.productSlug && audience === 'buyer' ? (
                        <Link to={`/products/${i.productSlug}`} className="font-semibold text-navy-900 hover:underline">
                          {i.productName}
                        </Link>
                      ) : (
                        <p className="font-semibold text-navy-900">{i.productName}</p>
                      )}
                      <p className="text-xs text-slate-500">
                        {i.variantText && `${i.variantText} · `}SKU {i.sku} · Qty {i.quantity} × {formatPrice2(i.unitPrice)}
                        {audience !== 'buyer' && i.hsnCode && ` · HSN ${i.hsnCode}`} · GST {i.gstRate}%
                      </p>
                      {i.discount > 0 && <p className="text-xs text-emerald-700">Coupon −{formatPrice2(i.discount)}</p>}
                      <p className="text-xs text-slate-500">{i.returnPolicyDays > 0 ? `${i.returnPolicyDays}-day return` : 'No returns'}</p>
                    </div>
                    <p className="text-sm font-bold whitespace-nowrap">{formatPrice2(i.lineTotal)}</p>
                  </li>
                ))}
              </ul>
              {audience !== 'buyer' && (so.platformDiscount || so.sellerDiscount) ? (
                <p className="border-t border-slate-100 px-5 py-2 text-xs text-slate-500">
                  Discount funded by VIENTO {formatPrice2(so.platformDiscount ?? 0)} · by seller {formatPrice2(so.sellerDiscount ?? 0)}
                </p>
              ) : null}
            </div>
          ))}
        </section>

        <aside className="space-y-6">
          <div className="card p-6 text-sm">
            <h2 className="flex items-center gap-2 font-bold">
              <Receipt className="h-4 w-4 text-navy-600" aria-hidden /> Payment
            </h2>
            <div className="mt-4 space-y-2">
              <div className="flex justify-between">
                <span className="text-slate-600">Items</span>
                <span>{formatPrice2(order.itemsTotal)}</span>
              </div>
              {order.discount > 0 && (
                <div className="flex justify-between text-emerald-700">
                  <span>Coupon {order.couponCode}</span>
                  <span>−{formatPrice2(order.discount)}</span>
                </div>
              )}
              <div className="flex justify-between">
                <span className="text-slate-600">Delivery</span>
                <span>{order.shipping === 0 ? 'Free' : formatPrice2(order.shipping)}</span>
              </div>
              {order.codFee > 0 && (
                <div className="flex justify-between">
                  <span className="text-slate-600">COD fee</span>
                  <span>{formatPrice2(order.codFee)}</span>
                </div>
              )}
              <div className="flex justify-between border-t border-slate-200 pt-2 text-base font-bold text-navy-900">
                <span>{audience === 'seller' ? 'Your total' : 'Total'}</span>
                <span>{formatPrice2(order.grandTotal)}</span>
              </div>
              <p className="text-xs text-slate-500">Includes GST {formatPrice2(order.tax)}</p>
            </div>
            <p className="mt-4 flex flex-wrap items-center gap-2 text-slate-600">
              {PAYMENT_METHOD_LABELS[order.paymentMethod]} <PaymentBadge status={order.paymentStatus} method={order.paymentMethod} />
            </p>
            {order.payment && (
              <p className="mt-2 text-xs text-slate-500">
                {order.payment.method && `${order.payment.method.toUpperCase()} · `}
                {order.payment.gatewayPaymentId}
                {audience === 'admin' && order.payment.gatewayOrderId && ` · ${order.payment.gatewayOrderId} (${order.payment.gateway})`}
              </p>
            )}
          </div>

          {a && (
            <div className="card p-6 text-sm">
              <h2 className="flex items-center gap-2 font-bold">
                <MapPin className="h-4 w-4 text-navy-600" aria-hidden /> Delivery address
              </h2>
              <p className="mt-3 leading-relaxed text-slate-600">
                <span className="font-semibold text-navy-900">{a.contactName}</span>
                <br />
                {a.line1}
                {a.line2 && `, ${a.line2}`}
                {a.landmark && `, ${a.landmark}`}
                <br />
                {a.city}, {a.state} {a.pincode}
                <br />
                Phone {a.contactMobile}
              </p>
            </div>
          )}

          <div className="card p-6 text-sm">
            <h2 className="flex items-center gap-2 font-bold">
              <CalendarClock className="h-4 w-4 text-navy-600" aria-hidden /> Expected delivery
            </h2>
            <p className="mt-2 text-slate-600">
              {formatDate(order.estimatedDeliveryFrom)} - {formatDate(order.estimatedDeliveryTo)}
            </p>
          </div>
        </aside>
      </div>
    </>
  )
}

export function OrderTrackingPage() {
  const { orderNumber = '' } = useParams()
  const [order, setOrder] = useState<OrderDetail | null>(null)
  const [error, setError] = useState<{ message: string; notFound: boolean } | null>(null)

  const load = useCallback(async () => {
    setError(null)
    try {
      setOrder(await myOrdersService.get(orderNumber))
    } catch (e) {
      setError({ message: e instanceof Error ? e.message : 'Could not load the order.', notFound: isApiError(e) && e.status === 404 })
    }
  }, [orderNumber])

  useEffect(() => {
    void load()
  }, [load])

  if (error?.notFound)
    return (
      <div className="container-page py-16">
        <EmptyState
          icon={<FileSearch className="h-8 w-8" />}
          title="Order not found"
          description="This order is not in your account."
          action={
            <Link to="/orders" className="btn btn-primary">
              My orders
            </Link>
          }
        />
      </div>
    )
  if (error) return <ErrorState message={error.message} onRetry={load} />
  if (!order) return <PageLoader label="Loading order…" />

  return (
    <div className="container-page py-8">
      <Breadcrumbs items={[{ label: 'Home', to: '/' }, { label: 'My orders', to: '/orders' }, { label: order.orderNumber }]} />
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-3xl font-extrabold">Order {order.orderNumber}</h1>
          <p className="mt-1 text-sm text-slate-500">Placed on {formatDate(order.placedAt)}</p>
        </div>
        <OrderStatusBadge status={order.status} />
      </div>
      <OrderDetailView order={order} audience="buyer" />
    </div>
  )
}
