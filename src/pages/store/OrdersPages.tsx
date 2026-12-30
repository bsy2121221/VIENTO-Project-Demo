import { useCallback, useEffect, useState } from 'react'
import { useSeo } from '@/lib/seo'
import { Link, Navigate, useParams } from 'react-router-dom'
import { ArrowRight, CalendarClock, FileSearch, LifeBuoy, MapPin, PackageSearch, Receipt, RotateCcw, Undo2, XCircle } from 'lucide-react'
import OrderTimeline from '@/components/product/OrderTimeline'
import {
  CancelOrderDialog,
  DocumentLinks,
  FulfilmentActions,
  RefundList,
  ReturnRequestDialog,
  ReturnStatusBadge,
  ShipmentTracking,
} from '@/components/orders/FulfilmentUi'
import { CANCELLED_BY_LABELS, reasonLabel } from '@/types/fulfilment'
import type { SellerOrder, SellerOrderShippingCosts } from '@/types/commerce'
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
  useSeo({ title: 'Track your order', noindex: true })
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
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-extrabold">My orders</h1>
        <Link to="/returns" className="btn btn-outline btn-sm">
          <RotateCcw className="h-4 w-4" aria-hidden /> My returns
        </Link>
      </div>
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

/**
 * Order details: sections per seller parcel (tracking, documents, actions), price breakdown, refunds, returns, address
 * and status timeline. Used by the buyer, seller and admin pages; sellers and admins get the fulfilment actions.
 */
export function OrderDetailView({ order, audience, onChanged }: { order: OrderDetail; audience: 'buyer' | 'seller' | 'admin'; onChanged?: () => void }) {
  const a = order.shippingAddress
  const [cancelOpen, setCancelOpen] = useState(false)
  const [returnFor, setReturnFor] = useState<SellerOrder | null>(null)
  const refresh = () => onChanged?.()
  return (
    <>
      {audience === 'buyer' && (
        <div className="mt-6 flex flex-wrap gap-2">
          {order.canCancel && (
            <button className="btn btn-outline text-red-700" onClick={() => setCancelOpen(true)}>
              <XCircle className="h-4 w-4" aria-hidden /> Cancel items
            </button>
          )}
          {order.canReturn && order.sellerOrders.filter((so) => so.items.some((i) => i.returnableQty > 0)).length === 1 && (
            <button className="btn btn-outline" onClick={() => setReturnFor(order.sellerOrders.find((so) => so.items.some((i) => i.returnableQty > 0)) ?? null)}>
              <RotateCcw className="h-4 w-4" aria-hidden /> Return or exchange
            </button>
          )}
          <Link to={`/account/tickets/new?order=${encodeURIComponent(order.orderNumber)}`} className="btn btn-outline">
            <LifeBuoy className="h-4 w-4" aria-hidden /> Need help?
          </Link>
        </div>
      )}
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
                      <p className="text-xs text-slate-500">
                        {i.returnPolicyDays > 0 ? `${i.returnPolicyDays}-day return` : 'No returns'}
                        {i.returnBy && i.returnableQty > 0 && ` · return by ${formatDate(i.returnBy)}`}
                        {i.returnedQty > 0 && ` · ${i.returnedQty} in return`}
                      </p>
                      {i.cancellation && (
                        <p className="text-xs text-red-700">
                          Cancelled by {audience === 'buyer' ? CANCELLED_BY_LABELS[i.cancellation.by] : i.cancellation.by} · {reasonLabel(i.cancellation.reasonCode)}
                          {i.cancellation.reason && `: ${i.cancellation.reason}`}
                        </p>
                      )}
                    </div>
                    <div className="text-right">
                      <p className="text-sm font-bold whitespace-nowrap">{formatPrice2(i.lineTotal)}</p>
                      {i.status !== so.status && <OrderStatusBadge status={i.status} />}
                      {audience === 'buyer' && so.deliveredAt && i.status !== 'cancelled' && (
                        <Link to={`/account/reviews?item=${i.id}`} className="mt-1 block text-xs font-semibold text-navy-700 hover:underline">
                          Rate &amp; review
                        </Link>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
              {so.shipments.length > 0 && (
                <div className="space-y-2 border-t border-slate-100 px-5 py-4">
                  {so.shipments.map((s) => (
                    <ShipmentTracking key={s.id} shipment={s} devScans={audience !== 'buyer'} onChanged={refresh} />
                  ))}
                </div>
              )}
              {(so.invoice || so.creditNotes.length > 0 || (audience === 'buyer' && so.items.some((i) => i.returnableQty > 0) && order.sellerOrders.length > 1)) && (
                <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 px-5 py-3">
                  <DocumentLinks invoice={so.invoice} creditNotes={so.creditNotes} />
                  {audience === 'buyer' && so.items.some((i) => i.returnableQty > 0) && order.sellerOrders.length > 1 && (
                    <button className="btn btn-outline btn-sm" onClick={() => setReturnFor(so)}>
                      <RotateCcw className="h-4 w-4" aria-hidden /> Return items from {so.seller.name}
                    </button>
                  )}
                </div>
              )}
              {audience !== 'buyer' && so.parcel && (
                <p className="border-t border-slate-100 px-5 py-2 text-xs text-slate-500">
                  Parcel {so.parcel.weightGrams / 1000} kg · {so.parcel.lengthCm} x {so.parcel.breadthCm} x {so.parcel.heightCm} cm
                  {so.codAmount !== undefined && so.codAmount !== null && ` · collect ${formatPrice2(so.codAmount)} on delivery`}
                </p>
              )}
              {audience !== 'buyer' && <FulfilmentActions scope={audience} sellerOrder={so} onChanged={refresh} />}
              {audience !== 'buyer' && (so.platformDiscount || so.sellerDiscount) ? (
                <p className="border-t border-slate-100 px-5 py-2 text-xs text-slate-500">
                  Discount funded by VIENTO {formatPrice2(so.platformDiscount ?? 0)} · by seller {formatPrice2(so.sellerDiscount ?? 0)}
                </p>
              ) : null}
              {audience !== 'buyer' && so.shippingCosts && <ShippingCostsLine costs={so.shippingCosts} />}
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
                <span className={order.shipping === 0 ? 'font-semibold text-emerald-700' : undefined}>{order.shipping === 0 ? 'Free Delivery' : formatPrice2(order.shipping)}</span>
              </div>
              {order.codFee > 0 && (
                <div>
                  <div className="flex justify-between">
                    <span className="text-slate-600">COD fee</span>
                    <span>{formatPrice2(order.codFee)}</span>
                  </div>
                  {(() => {
                    const fees = order.sellerOrders.map((s) => s.codFee ?? 0).filter((x) => x > 0)
                    return fees.length > 1 && fees.every((x) => x === fees[0]) ? (
                      <p className="text-right text-xs text-slate-500">
                        {formatPrice2(fees[0])} × {fees.length} seller shipments
                      </p>
                    ) : null
                  })()}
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

          {(order.refunds.length > 0 || order.refundedTotal > 0) && (
            <div className="card p-6 text-sm">
              <h2 className="flex items-center gap-2 font-bold">
                <Undo2 className="h-4 w-4 text-navy-600" aria-hidden /> Refunds
              </h2>
              {order.refundedTotal > 0 && <p className="mt-1 text-xs text-slate-500">Refunded so far: {formatPrice2(order.refundedTotal)}</p>}
              <div className="mt-3">
                <RefundList refunds={order.refunds} />
              </div>
            </div>
          )}

          {order.returns.length > 0 && (
            <div className="card p-6 text-sm">
              <h2 className="flex items-center gap-2 font-bold">
                <RotateCcw className="h-4 w-4 text-navy-600" aria-hidden /> Returns
              </h2>
              <ul className="mt-3 space-y-2">
                {order.returns.map((r) => (
                  <li key={r.returnNumber}>
                    <Link
                      to={audience === 'buyer' ? `/returns/${r.returnNumber}` : audience === 'seller' ? `/seller/returns/${r.returnNumber}` : `/admin/returns/${r.returnNumber}`}
                      className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-2 hover:bg-slate-100"
                    >
                      <span>
                        <span className="font-semibold text-navy-900">{r.returnNumber}</span>
                        <span className="block text-xs text-slate-500">
                          {r.type === 'return' ? `Return · ${formatPrice2(r.refundAmount)}` : 'Exchange'} · {formatDate(r.requestedAt)}
                        </span>
                      </span>
                      <ReturnStatusBadge status={r.status} />
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}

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
              {order.deliveredAt ? `Delivered on ${formatDate(order.deliveredAt)}` : `${formatDate(order.estimatedDeliveryFrom)} - ${formatDate(order.estimatedDeliveryTo)}`}
            </p>
          </div>
        </aside>
      </div>

      {audience === 'buyer' && (
        <>
          <CancelOrderDialog order={order} open={cancelOpen} onClose={() => setCancelOpen(false)} onDone={refresh} />
          {returnFor && (
            <ReturnRequestDialog order={order} sellerOrder={returnFor} open={returnFor !== null} onClose={() => setReturnFor(null)} onDone={refresh} />
          )}
        </>
      )}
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
      <OrderDetailView order={order} audience="buyer" onChanged={() => void load()} />
    </div>
  )
}

/** Seller / admin: what the courier costs for this seller's parcel. Every amount is charged to this seller. */
function ShippingCostsLine({ costs }: { costs: SellerOrderShippingCosts }) {
  const forward = costs.actualForward ?? costs.estimatedForward
  if (forward === undefined && costs.rto === undefined && costs.reverseTotal === 0) return null
  const parts: string[] = []
  if (forward !== undefined) parts.push(`Shipping ${formatPrice2(forward)}${costs.actualForward === undefined ? ' (estimate)' : ''}`)
  if (costs.rto !== undefined) parts.push(`RTO ${formatPrice2(costs.rto)}`)
  if (costs.reverseTotal > 0)
    parts.push(`Return pickup ${formatPrice2(costs.reverseTotal)}: your share ${formatPrice2(costs.sellerReturnShare)}, buyer ${formatPrice2(costs.buyerReturnShare)}`)
  return (
    <p className="border-t border-slate-100 px-5 py-2 text-xs text-slate-500">
      Courier charges{costs.courierName ? ` (${costs.courierName})` : ''}: {parts.join(' · ')} ·{' '}
      <span className="font-semibold text-navy-900">charged to seller {formatPrice2(costs.chargedToSeller)}</span>
    </p>
  )
}
