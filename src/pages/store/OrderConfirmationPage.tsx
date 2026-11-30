import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { CheckCircle2, FileSearch, Package, Truck } from 'lucide-react'
import { EmptyState, PageLoader, PaymentBadge, ProductImage } from '@/components/ui'
import { myOrdersService } from '@/services/commerceService'
import type { OrderDetail } from '@/types/commerce'
import { PAYMENT_METHOD_LABELS } from '@/types/commerce'
import { formatDate } from '@/lib/format'
import { formatPrice2 } from './CartPage'

export default function OrderConfirmationPage() {
  const { orderNumber = '' } = useParams()
  const [order, setOrder] = useState<OrderDetail | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    myOrdersService
      .get(orderNumber)
      .then(setOrder)
      .catch(() => setOrder(null))
      .finally(() => setLoading(false))
  }, [orderNumber])

  if (loading) return <PageLoader />
  if (!order)
    return (
      <div className="container-page py-16">
        <EmptyState
          icon={<FileSearch className="h-8 w-8" />}
          title="Order not found"
          description="We couldn't find this order in your account."
          action={
            <Link to="/orders" className="btn btn-primary">
              My orders
            </Link>
          }
        />
      </div>
    )

  const items = order.sellerOrders.flatMap((s) => s.items)
  const a = order.shippingAddress
  return (
    <div className="container-page max-w-4xl py-12">
      <div className="animate-fade-up text-center">
        <span className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-emerald-50 ring-8 ring-emerald-50/50">
          <CheckCircle2 className="h-11 w-11 text-emerald-600" aria-hidden />
        </span>
        <p className="eyebrow mt-6">Order confirmed</p>
        <h1 className="mt-2 text-3xl font-extrabold sm:text-4xl">Thank you, {order.buyerName.split(' ')[0]}!</h1>
        <p className="mx-auto mt-3 max-w-lg text-slate-600">
          Your order has been placed. We have sent the details by SMS{order.sellerOrders.length > 1 && `. It ships in ${order.sellerOrders.length} parcels, one from each seller`}.
        </p>
      </div>

      <div className="card mt-10 overflow-hidden">
        <div className="grid gap-px bg-slate-100 sm:grid-cols-4">
          {[
            ['Order number', order.orderNumber],
            ['Order date', formatDate(order.placedAt)],
            ['Expected delivery', `${formatDate(order.estimatedDeliveryFrom)} - ${formatDate(order.estimatedDeliveryTo)}`],
            ['Total', formatPrice2(order.grandTotal)],
          ].map(([k, v]) => (
            <div key={k} className="bg-white p-5">
              <p className="text-xs font-medium tracking-wide text-slate-500 uppercase">{k}</p>
              <p className="mt-1 font-display text-lg font-extrabold break-all text-navy-900">{v}</p>
            </div>
          ))}
        </div>
        <div className="grid gap-8 p-6 sm:grid-cols-2 sm:p-8">
          <div>
            <h2 className="flex items-center gap-2 text-sm font-bold">
              <Package className="h-4 w-4 text-navy-600" aria-hidden /> Items
            </h2>
            <ul className="mt-4 space-y-3">
              {items.map((i) => (
                <li key={i.variantId} className="flex items-center gap-3">
                  <ProductImage src={i.imageUrl} alt="" className="h-12 w-12 rounded-lg" />
                  <p className="flex-1 text-sm text-navy-900">
                    {i.productName}
                    {i.variantText && <span className="text-slate-500"> ({i.variantText})</span>} <span className="text-slate-500">× {i.quantity}</span>
                  </p>
                  <p className="text-sm font-semibold">{formatPrice2(i.lineTotal)}</p>
                </li>
              ))}
            </ul>
          </div>
          <div className="space-y-5 text-sm">
            {a && (
              <div>
                <h2 className="flex items-center gap-2 font-bold">
                  <Truck className="h-4 w-4 text-navy-600" aria-hidden /> Shipping to
                </h2>
                <p className="mt-2 leading-relaxed text-slate-600">
                  {a.contactName}
                  <br />
                  {a.line1}
                  {a.line2 && `, ${a.line2}`}
                  <br />
                  {a.city}, {a.state} {a.pincode}
                </p>
              </div>
            )}
            <div>
              <h2 className="font-bold">Payment</h2>
              <p className="mt-2 flex flex-wrap items-center gap-2 text-slate-600">
                {PAYMENT_METHOD_LABELS[order.paymentMethod]} <PaymentBadge status={order.paymentStatus} method={order.paymentMethod} />
              </p>
              {order.savings > 0 && <p className="mt-2 font-semibold text-emerald-700">You saved {formatPrice2(order.savings)}</p>}
            </div>
          </div>
        </div>
      </div>

      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <Link to={`/orders/${order.orderNumber}`} className="btn btn-primary btn-lg">
          View order
        </Link>
        <Link to="/products" className="btn btn-outline btn-lg">
          Continue shopping
        </Link>
      </div>
    </div>
  )
}
