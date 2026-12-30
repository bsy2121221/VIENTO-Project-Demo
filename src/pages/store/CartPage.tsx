import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { AlertTriangle, ArrowLeft, ArrowRight, Bookmark, ShieldCheck, ShoppingBag, Tag, Trash2, X } from 'lucide-react'
import { Breadcrumbs, ConfirmDialog, EmptyState, PageLoader, ProductImage, QuantitySelector, Spinner } from '@/components/ui'
import { useCart } from '@/context/CartContext'
import { useToast } from '@/context/ToastContext'
import { useCustomerAuth } from '@/context/CustomerAuthContext'
import { cartService } from '@/services/commerceService'
import type { CartLine, CartTotals, PublicCoupon } from '@/types/commerce'
import { cn, formatPrice } from '@/lib/format'

/** Totals block shared by the cart and checkout. Prices include GST. */
export function TotalsSummary({
  totals,
  codFee,
  codPerSeller,
  codSellers,
  children,
}: {
  totals: Pick<CartTotals, 'mrpTotal' | 'itemsTotal' | 'discount' | 'shipping' | 'shippingDiscount' | 'tax' | 'total'>
  codFee?: number
  /** COD fee per seller shipment and the number of sellers, to show "₹35 × 2 sellers". */
  codPerSeller?: number
  codSellers?: number
  children?: React.ReactNode
}) {
  const mrpSavings = totals.mrpTotal - totals.itemsTotal
  const grand = totals.total + (codFee ?? 0)
  return (
    <div className="space-y-3 text-sm">
      <Row label="Price (MRP)" value={formatPrice2(totals.mrpTotal)} />
      {mrpSavings > 0 && <Row label="Discount on MRP" value={`− ${formatPrice2(mrpSavings)}`} accent />}
      {totals.discount > 0 && <Row label="Coupon discount" value={`− ${formatPrice2(totals.discount)}`} accent />}
      <Row
        label="Delivery"
        value={totals.shipping === 0 ? (totals.shippingDiscount > 0 ? `Free Delivery (saved ${formatPrice2(totals.shippingDiscount)})` : 'Free Delivery') : formatPrice2(totals.shipping)}
        accent={totals.shipping === 0}
      />
      {codFee !== undefined && codFee > 0 && (
        <div>
          <Row label="Cash on delivery fee" value={formatPrice2(codFee)} />
          {codPerSeller !== undefined && codSellers !== undefined && codSellers > 0 && (
            <p className="mt-0.5 text-right text-xs text-slate-500">
              {formatPrice2(codPerSeller)} × {codSellers} seller{codSellers === 1 ? '' : 's'} = {formatPrice2(codPerSeller * codSellers)}
              {codSellers > 1 && ' (each seller ships separately)'}
            </p>
          )}
        </div>
      )}
      {children}
      <div className="flex items-baseline justify-between border-t border-slate-200 pt-4">
        <span className="font-semibold text-navy-900">Total</span>
        <span className="font-display text-2xl font-extrabold text-navy-900">{formatPrice2(grand)}</span>
      </div>
      <p className="text-xs text-slate-500">Inclusive of all taxes (GST {formatPrice2(totals.tax)})</p>
    </div>
  )
}

function Row({ label, value, accent = false }: { label: string; value: string; accent?: boolean }) {
  return (
    <div className="flex justify-between gap-4">
      <span className="text-slate-600">{label}</span>
      <span className={cn('font-semibold', accent ? 'text-emerald-700' : 'text-navy-900')}>{value}</span>
    </div>
  )
}

/** Rupees with paise when there are any (₹2,076.30), whole rupees otherwise. */
export const formatPrice2 = (value: number) =>
  Number.isInteger(value) ? formatPrice(value) : new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: 2 }).format(value)

function CouponBox() {
  const cart = useCart()
  const toast = useToast()
  const [code, setCode] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [offers, setOffers] = useState<PublicCoupon[]>([])
  const applied = cart.cart?.coupon

  useEffect(() => {
    cartService.offers().then(setOffers).catch(() => setOffers([]))
  }, [])

  const apply = async (value: string) => {
    setError(null)
    if (value.trim().length < 3) return setError('Enter a coupon code.')
    const r = await cart.applyCoupon(value.trim())
    if (r.ok) {
      setCode('')
      toast.success('Coupon applied', value.trim().toUpperCase())
    } else setError(r.message)
  }

  return (
    <div className="rounded-xl border border-dashed border-slate-300 p-4">
      <p className="flex items-center gap-2 text-sm font-semibold text-navy-900">
        <Tag className="h-4 w-4 text-navy-600" aria-hidden /> Coupons
      </p>
      {applied ? (
        <div className={cn('mt-3 flex items-start justify-between gap-3 rounded-lg p-3 text-sm', applied.isApplied ? 'bg-emerald-50 text-emerald-800' : 'bg-amber-50 text-amber-900')}>
          <div>
            <p className="font-bold">{applied.code}</p>
            <p className="text-xs">{applied.isApplied ? `You save ${formatPrice2(applied.discount)}${applied.title ? ` · ${applied.title}` : ''}` : applied.message}</p>
          </div>
          <button className="text-xs font-semibold underline" onClick={() => void cart.removeCoupon()} disabled={cart.busy}>
            Remove
          </button>
        </div>
      ) : (
        <form
          className="mt-3 flex gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            void apply(code)
          }}
        >
          <input className="input uppercase" placeholder="Enter code" value={code} onChange={(e) => setCode(e.target.value)} aria-label="Coupon code" maxLength={30} />
          <button className="btn btn-outline" disabled={cart.busy}>
            Apply
          </button>
        </form>
      )}
      {error && <p className="mt-2 text-xs text-red-600" role="alert">{error}</p>}
      {!applied && offers.length > 0 && (
        <ul className="mt-3 space-y-2">
          {offers.slice(0, 4).map((o) => (
            <li key={o.code} className="flex items-center justify-between gap-3 text-xs">
              <span>
                <span className="font-bold text-navy-900">{o.code}</span> · {o.summary}
                {o.sellerName && <span className="text-slate-500"> · {o.sellerName} only</span>}
              </span>
              <button className="font-semibold text-navy-700 underline" onClick={() => void apply(o.code)} disabled={cart.busy}>
                Apply
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function LineRow({ line, saved = false }: { line: CartLine; saved?: boolean }) {
  const cart = useCart()
  const toast = useToast()
  const act = async (fn: () => Promise<{ ok: boolean; message?: string }>, success?: string) => {
    const r = await fn()
    if (!r.ok) toast.error('Cart not updated', (r as { message: string }).message)
    else if (success) toast.info(success, line.productName)
  }

  return (
    <div className={cn('flex gap-4 p-5 sm:gap-6', saved && 'opacity-90')}>
      <Link to={`/products/${line.productSlug}`} className="shrink-0 overflow-hidden rounded-xl bg-slate-50">
        <ProductImage src={line.imageUrl} alt={line.productName} className="h-24 w-24 sm:h-28 sm:w-28" />
      </Link>
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <Link to={`/products/${line.productSlug}`} className="font-bold text-navy-900 hover:text-navy-600">
              {line.productName}
            </Link>
            <p className="mt-0.5 text-xs text-slate-500">
              {line.variantText && <span className="font-semibold text-slate-700">{line.variantText} · </span>}SKU {line.sku}
              {line.seller.name && <> · Sold by {line.seller.name}</>}
            </p>
            <p className="mt-1 text-sm text-slate-600">
              {formatPrice2(line.unitPrice)} each
              {line.mrp > line.unitPrice && <span className="ml-2 text-xs text-slate-400 line-through">{formatPrice2(line.mrp)}</span>}
            </p>
            {!line.isCodAllowed && !saved && <p className="mt-1 text-xs text-slate-500">Prepaid only (no cash on delivery)</p>}
          </div>
          <div className="text-right">
            <p className="font-display text-lg font-extrabold whitespace-nowrap text-navy-900">{formatPrice2(line.lineTotal - line.discount)}</p>
            {line.discount > 0 && <p className="text-xs text-emerald-700">Coupon −{formatPrice2(line.discount)}</p>}
          </div>
        </div>
        <div className="mt-auto flex flex-wrap items-center justify-between gap-3 pt-4">
          {saved ? (
            line.isAvailable ? (
              <button className="btn btn-outline btn-sm" onClick={() => act(() => cart.saveForLater(line.variantId, false), 'Moved to cart')} disabled={cart.busy}>
                Move to cart
              </button>
            ) : (
              <span className="text-xs font-semibold text-slate-500">Currently unavailable</span>
            )
          ) : (
            <div className="flex items-center gap-3">
              <QuantitySelector
                size="sm"
                value={line.quantity}
                max={Math.max(1, Math.min(line.available, cart.cart?.maxQuantityPerItem ?? 10))}
                onChange={(q) => void act(() => cart.setQuantity(line.variantId, q))}
                label={`Quantity for ${line.productName}`}
              />
              {line.available <= 5 && <span className="text-xs font-medium text-amber-700">Only {line.available} left</span>}
            </div>
          )}
          <div className="flex items-center gap-4">
            {!saved && (
              <button className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-navy-900" onClick={() => act(() => cart.saveForLater(line.variantId, true), 'Saved for later')} disabled={cart.busy}>
                <Bookmark className="h-4 w-4" aria-hidden /> Save for later
              </button>
            )}
            <button className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-red-600" onClick={() => act(() => cart.remove(line.variantId), 'Removed')} disabled={cart.busy}>
              <Trash2 className="h-4 w-4" aria-hidden /> Remove
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

export default function CartPage() {
  const cart = useCart()
  const toast = useToast()
  const navigate = useNavigate()
  const { user } = useCustomerAuth()
  const [confirmClear, setConfirmClear] = useState(false)
  const data = cart.cart

  if (cart.loading && !data) return <PageLoader label="Loading your cart…" />

  const items = data?.items ?? []
  const saved = data?.savedForLater ?? []

  return (
    <div className="container-page py-8">
      <Breadcrumbs items={[{ label: 'Home', to: '/' }, { label: 'Cart' }]} />
      <h1 className="mt-4 flex items-center gap-3 text-3xl font-extrabold">
        Shopping cart {cart.busy && <Spinner className="h-5 w-5 text-slate-400" />}
      </h1>

      {cart.notice && (
        <div className="mt-6 flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900" role="status">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden />
          <p className="flex-1">{cart.notice}</p>
          <button onClick={cart.dismissNotice} aria-label="Dismiss" className="rounded p-0.5 hover:bg-amber-100">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {items.length === 0 ? (
        <div className="card mt-8">
          <EmptyState
            icon={<ShoppingBag className="h-8 w-8" />}
            title="Your cart is empty"
            description={saved.length ? 'Move an item from Saved for later, or keep shopping.' : 'Browse the marketplace to add products.'}
            action={
              <Link to="/products" className="btn btn-primary">
                Start shopping
              </Link>
            }
          />
        </div>
      ) : (
        <div className="mt-8 grid gap-8 lg:grid-cols-3">
          <section className="lg:col-span-2" aria-label="Cart items">
            <div className="card divide-y divide-slate-100">
              {items.map((line) => (
                <LineRow key={line.variantId} line={line} />
              ))}
            </div>
            <div className="mt-5 flex flex-wrap justify-between gap-3">
              <Link to="/products" className="btn btn-outline">
                <ArrowLeft className="h-4 w-4" aria-hidden /> Continue Shopping
              </Link>
              <button className="btn btn-ghost text-red-600 hover:bg-red-50" onClick={() => setConfirmClear(true)}>
                <Trash2 className="h-4 w-4" aria-hidden /> Clear cart
              </button>
            </div>
          </section>

          <aside className="card h-fit space-y-5 p-6 lg:sticky lg:top-28" aria-label="Order summary">
            <div>
              <h2 className="text-lg font-bold">Order summary</h2>
              <p className="mt-1 text-sm text-slate-500">
                {data!.count} item{data!.count === 1 ? '' : 's'}
                {data!.totals.sellerCount > 1 && ` from ${data!.totals.sellerCount} sellers (shipped separately)`}
              </p>
            </div>
            <CouponBox />
            <TotalsSummary totals={data!.totals}>
              {!data!.totals.isFreeDelivery && data!.totals.addForFreeShipping !== undefined && data!.totals.addForFreeShipping > 0 && (
                <p className="rounded-lg bg-navy-50 px-3 py-2 text-xs text-navy-700">Add {formatPrice2(data!.totals.addForFreeShipping)} more for free delivery.</p>
              )}
            </TotalsSummary>
            {data!.totals.savings > 0 && <p className="rounded-lg bg-emerald-50 px-3 py-2 text-sm font-semibold text-emerald-800">You save {formatPrice2(data!.totals.savings)} on this order</p>}
            <button className="btn btn-primary btn-lg w-full" onClick={() => navigate(user ? '/checkout' : '/login', user ? undefined : { state: { from: '/checkout' } })}>
              {user ? 'Proceed to Checkout' : 'Sign in to Checkout'} <ArrowRight className="h-4 w-4" aria-hidden />
            </button>
            <p className="flex items-center justify-center gap-1.5 text-xs text-slate-500">
              <ShieldCheck className="h-4 w-4" aria-hidden />{' '}
              {data!.totals.isFreeDelivery
                ? `Free delivery on every order. Cash on delivery adds ${formatPrice2(data!.totals.codFeePerSeller ?? 0)} per seller shipment.`
                : 'Delivery and cash on delivery are confirmed for your address at checkout.'}
            </p>
          </aside>
        </div>
      )}

      {saved.length > 0 && (
        <section className="mt-10" aria-label="Saved for later">
          <h2 className="text-xl font-bold">Saved for later ({saved.length})</h2>
          <div className="card mt-4 divide-y divide-slate-100">
            {saved.map((line) => (
              <LineRow key={line.variantId} line={line} saved />
            ))}
          </div>
        </section>
      )}

      <ConfirmDialog
        open={confirmClear}
        title="Clear your cart?"
        message="All items will be removed from your cart. Saved-for-later items stay."
        confirmLabel="Clear cart"
        danger
        onCancel={() => setConfirmClear(false)}
        onConfirm={async () => {
          await cart.clear()
          setConfirmClear(false)
          toast.info('Cart cleared')
        }}
      />
    </div>
  )
}
