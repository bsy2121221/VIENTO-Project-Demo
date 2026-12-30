import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { AlertTriangle, Banknote, Check, Clock, CreditCard, Lock, MapPin, Pencil, Plus, ShoppingBag } from 'lucide-react'
import { Breadcrumbs, EmptyState, ErrorState, PageLoader, ProductImage, Spinner } from '@/components/ui'
import { useCart } from '@/context/CartContext'
import { useToast } from '@/context/ToastContext'
import { AddressFormModal } from './AccountPages'
import { TotalsSummary, formatPrice2 } from './CartPage'
import { profileService, type Address } from '@/services/profileService'
import { checkoutService } from '@/services/commerceService'
import type { CheckoutSession, PaymentMethod } from '@/types/commerce'
import { isApiError } from '@/lib/apiError'
import { openRazorpay, paymentDetails } from '@/lib/razorpay'
import { cn } from '@/lib/format'

const errorText = (e: unknown, fallback: string) => (isApiError(e) || e instanceof Error ? e.message : fallback)

/** mm:ss until the stock hold ends. */
function useCountdown(until?: string) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!until) return
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [until])
  if (!until) return null
  const left = Math.max(0, Math.floor((new Date(until).getTime() - now) / 1000))
  return { left, text: `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}` }
}

function StepTitle({ n, title, done, onEdit }: { n: number; title: string; done?: boolean; onEdit?: () => void }) {
  return (
    <div className="flex items-center justify-between">
      <h2 className="flex items-center gap-3 text-lg font-bold">
        <span className={cn('flex h-7 w-7 items-center justify-center rounded-full text-sm', done ? 'bg-emerald-600 text-white' : 'bg-navy-900 text-white')}>
          {done ? <Check className="h-4 w-4" aria-hidden /> : n}
        </span>
        {title}
      </h2>
      {onEdit && (
        <button className="inline-flex items-center gap-1 text-sm font-semibold text-navy-700 hover:underline" onClick={onEdit}>
          <Pencil className="h-3.5 w-3.5" aria-hidden /> Change
        </button>
      )}
    </div>
  )
}

/**
 * Checkout: 1) choose a delivery address, 2) review the priced order (stock is held for 15 minutes), 3) pay online or
 * choose cash on delivery. Prices come from the server session, so the amount shown is the amount charged.
 */
export default function CheckoutPage() {
  const cart = useCart()
  const toast = useToast()
  const navigate = useNavigate()
  const [addresses, setAddresses] = useState<Address[] | null>(null)
  const [addressError, setAddressError] = useState<string | null>(null)
  const [selectedId, setSelectedId] = useState<number | null>(null)
  const [editing, setEditing] = useState<Address | null | undefined>(undefined)
  const [session, setSession] = useState<CheckoutSession | null>(null)
  const [creating, setCreating] = useState(false)
  const [sessionError, setSessionError] = useState<{ message: string; reviewCart: boolean } | null>(null)
  const [method, setMethod] = useState<PaymentMethod>('online')
  const [paying, setPaying] = useState(false)
  const countdown = useCountdown(session?.expiresAt)
  const expired = !!session && countdown !== null && countdown.left === 0

  const loadAddresses = useCallback(async () => {
    setAddressError(null)
    try {
      const list = await profileService.listAddresses()
      setAddresses(list)
      setSelectedId((cur) => cur ?? list.find((a) => a.isDefault)?.id ?? list[0]?.id ?? null)
    } catch (e) {
      setAddressError(errorText(e, 'Could not load your addresses.'))
    }
  }, [])

  useEffect(() => {
    void loadAddresses()
  }, [loadAddresses])

  const createSession = async () => {
    if (!selectedId) return toast.error('Choose a delivery address')
    setCreating(true)
    setSessionError(null)
    try {
      const s = await checkoutService.createSession(selectedId)
      setSession(s)
      setMethod(s.isCodAvailable ? method : 'online')
    } catch (e) {
      const code = isApiError(e) ? e.code : undefined
      setSessionError({
        message: errorText(e, 'Could not prepare your order.'),
        reviewCart: code === 'Ordering.CartChanged' || code === 'Inventory.InsufficientStock' || code === 'Ordering.EmptyCart',
      })
      void cart.refresh()
    } finally {
      setCreating(false)
    }
  }

  const pay = async () => {
    if (!session) return
    setPaying(true)
    try {
      const result = await checkoutService.pay(session.sessionId, method)
      if (result.status === 'placed' && result.orderNumber) {
        void cart.refresh()
        navigate(`/order-confirmation/${result.orderNumber}`, { replace: true })
        return
      }
      const p = result.payment!
      paymentDetails.save(p)
      if (p.gateway === 'razorpay') {
        await openRazorpay(p, () => navigate(`/checkout/payment/${p.intentId}`, { replace: true }))
        setPaying(false)
      } else {
        navigate(`/checkout/payment/${p.intentId}`, { replace: true })
      }
    } catch (e) {
      setPaying(false)
      const code = isApiError(e) ? e.code : undefined
      toast.error('Order not placed', errorText(e, 'Please try again.'))
      if (code === 'Ordering.SessionExpired') setSession(null)
    }
  }

  if (cart.loading && !cart.cart) return <PageLoader label="Preparing checkout…" />

  if (!session && (cart.cart?.items.length ?? 0) === 0)
    return (
      <div className="container-page py-16">
        <div className="card">
          <EmptyState
            icon={<ShoppingBag className="h-8 w-8" />}
            title="Nothing to check out yet"
            description="Your cart is empty."
            action={
              <Link to="/products" className="btn btn-primary">
                Browse products
              </Link>
            }
          />
        </div>
      </div>
    )

  const selected = addresses?.find((a) => a.id === selectedId)

  return (
    <div className="container-page py-8">
      <Breadcrumbs items={[{ label: 'Home', to: '/' }, { label: 'Cart', to: '/cart' }, { label: 'Checkout' }]} />
      <h1 className="mt-4 text-3xl font-extrabold">Checkout</h1>

      <div className="mt-8 grid gap-8 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          {/* 1. Address */}
          <section className="card p-6 sm:p-8" aria-label="Delivery address">
            <StepTitle n={1} title="Delivery address" done={!!session} onEdit={session ? () => setSession(null) : undefined} />
            {addressError && <ErrorState message={addressError} onRetry={loadAddresses} />}
            {!addresses && !addressError && <PageLoader label="Loading addresses…" />}
            {session ? (
              <p className="mt-4 flex items-start gap-2 text-sm text-slate-700">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-navy-600" aria-hidden />
                <span>
                  <strong className="text-navy-900">{session.address.contactName}</strong>, {session.address.line1}
                  {session.address.line2 && `, ${session.address.line2}`}, {session.address.city}, {session.address.stateName} {session.address.pincode}
                  <span className="block text-slate-500">Phone {session.address.contactMobile}</span>
                </span>
              </p>
            ) : (
              addresses && (
                <>
                  <div className="mt-5 grid gap-3" role="radiogroup" aria-label="Saved addresses">
                    {addresses.map((a) => (
                      <label
                        key={a.id}
                        className={cn('flex cursor-pointer items-start gap-3 rounded-xl border-2 p-4 transition', selectedId === a.id ? 'border-navy-900 bg-navy-50/50' : 'border-slate-200 hover:border-slate-300')}
                      >
                        <input type="radio" name="address" className="mt-1 h-4 w-4 accent-navy-900" checked={selectedId === a.id} onChange={() => setSelectedId(a.id)} />
                        <span className="flex-1 text-sm">
                          <span className="font-semibold text-navy-900">
                            {a.contactName} <span className="ml-1 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold tracking-wide text-slate-600 uppercase">{a.label}</span>
                          </span>
                          <span className="mt-1 block text-slate-600">
                            {a.line1}
                            {a.line2 && `, ${a.line2}`}, {a.city}, {a.stateName} {a.pincode}
                          </span>
                          <span className="block text-slate-500">Phone {a.contactMobile}</span>
                        </span>
                        <button type="button" className="text-xs font-semibold text-navy-700 hover:underline" onClick={() => setEditing(a)}>
                          Edit
                        </button>
                      </label>
                    ))}
                  </div>
                  <button className="btn btn-outline mt-4" onClick={() => setEditing(null)}>
                    <Plus className="h-4 w-4" aria-hidden /> Add a new address
                  </button>
                  {sessionError && (
                    <div className="mt-5 flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900" role="alert">
                      <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden />
                      <p className="flex-1">
                        {sessionError.message}{' '}
                        {sessionError.reviewCart && (
                          <Link to="/cart" className="font-semibold underline">
                            Review cart
                          </Link>
                        )}
                      </p>
                    </div>
                  )}
                  <button className="btn btn-primary btn-lg mt-6 w-full sm:w-auto" disabled={!selected || creating} onClick={createSession}>
                    {creating ? <Spinner className="h-5 w-5" /> : null} Deliver here & continue
                  </button>
                </>
              )
            )}
          </section>

          {/* 2. Review */}
          <section className={cn('card p-6 sm:p-8', !session && 'opacity-60')} aria-label="Review items">
            <StepTitle n={2} title="Review your order" done={false} />
            {session && (
              <div className="mt-5 space-y-5">
                {session.sellers.map((g) => (
                  <div key={g.seller.id} className="rounded-xl border border-slate-200">
                    <div className="flex items-center justify-between border-b border-slate-100 px-4 py-2.5 text-xs">
                      <span className="font-semibold text-navy-900">Sold by {g.seller.name}</span>
                      <span className="text-slate-500">
                        {g.shipping === 0 ? <span className="font-semibold text-emerald-700">Free Delivery</span> : `Delivery ${formatPrice2(g.shipping)}`}
                        {method === 'cod' && (g.codFee ?? 0) > 0 && ` · COD fee ${formatPrice2(g.codFee ?? 0)}`}
                      </span>
                    </div>
                    <ul className="divide-y divide-slate-100">
                      {g.items.map((l) => (
                        <li key={l.variantId} className="flex items-center gap-3 px-4 py-3">
                          <ProductImage src={l.imageUrl} alt="" className="h-14 w-14 rounded-lg" />
                          <p className="min-w-0 flex-1 text-sm font-medium text-navy-900">
                            {l.productName}
                            <span className="block text-xs font-normal text-slate-500">
                              {l.variantText && `${l.variantText} · `}Qty {l.quantity} × {formatPrice2(l.unitPrice)}
                              {l.discount > 0 && <span className="text-emerald-700"> · coupon −{formatPrice2(l.discount)}</span>}
                            </span>
                          </p>
                          <p className="text-sm font-semibold whitespace-nowrap">{formatPrice2(l.lineTotal)}</p>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
                {session.coupon && !session.coupon.isApplied && (
                  <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
                    Coupon {session.coupon.code} was not applied: {session.coupon.message}
                  </p>
                )}
              </div>
            )}
          </section>

          {/* 3. Payment */}
          <section className={cn('card p-6 sm:p-8', !session && 'opacity-60')} aria-label="Payment">
            <StepTitle n={3} title="Payment" />
            {session && (
              <div className="mt-5 grid gap-3" role="radiogroup" aria-label="Payment method">
                <label className={cn('flex cursor-pointer items-start gap-4 rounded-xl border-2 p-4 transition', method === 'online' ? 'border-navy-900 bg-navy-50/50' : 'border-slate-200 hover:border-slate-300')}>
                  <input type="radio" name="payment" className="mt-1 h-4 w-4 accent-navy-900" checked={method === 'online'} onChange={() => setMethod('online')} />
                  <CreditCard className="mt-0.5 h-5 w-5 shrink-0 text-navy-700" aria-hidden />
                  <span>
                    <span className="block font-semibold text-navy-900">Pay online · {formatPrice2(session.total)}</span>
                    <span className="block text-sm text-slate-500">
                      UPI, cards, netbanking and wallets{session.onlineGateway === 'simulated' && ' (simulated payment in this test environment)'}
                    </span>
                  </span>
                </label>
                <label
                  className={cn(
                    'flex items-start gap-4 rounded-xl border-2 p-4 transition',
                    !session.isCodAvailable ? 'cursor-not-allowed border-slate-100 bg-slate-50 opacity-70' : method === 'cod' ? 'cursor-pointer border-navy-900 bg-navy-50/50' : 'cursor-pointer border-slate-200 hover:border-slate-300',
                  )}
                >
                  <input type="radio" name="payment" className="mt-1 h-4 w-4 accent-navy-900" disabled={!session.isCodAvailable} checked={method === 'cod'} onChange={() => setMethod('cod')} />
                  <Banknote className="mt-0.5 h-5 w-5 shrink-0 text-navy-700" aria-hidden />
                  <span>
                    <span className="block font-semibold text-navy-900">Cash on delivery · {formatPrice2(session.codTotal)}</span>
                    <span className="block text-sm text-slate-500">
                      {session.isCodAvailable
                        ? (session.codSellerCount ?? 1) > 1
                          ? `Includes a COD fee of ${formatPrice2(session.codFeePerSeller ?? 0)} × ${session.codSellerCount} sellers = ${formatPrice2(session.codFee)} (each seller ships separately).`
                          : `Includes a ${formatPrice2(session.codFee)} cash on delivery fee.`
                        : session.codUnavailableReason}
                    </span>
                  </span>
                </label>
              </div>
            )}
          </section>
        </div>

        <aside className="card h-fit space-y-5 p-6 lg:sticky lg:top-28" aria-label="Order summary">
          <h2 className="text-lg font-bold">Price details</h2>
          {session ? (
            <>
              <TotalsSummary
                totals={{ mrpTotal: session.mrpTotal, itemsTotal: session.itemsTotal, discount: session.discount, shipping: session.shipping, shippingDiscount: session.shippingDiscount, tax: session.tax, total: session.total }}
                codFee={method === 'cod' ? session.codFee : undefined}
                codPerSeller={session.codFeePerSeller}
                codSellers={session.codSellerCount}
              />
              {countdown && (
                <p className={cn('flex items-center gap-2 rounded-lg px-3 py-2 text-xs', expired ? 'bg-red-50 text-red-700' : 'bg-slate-50 text-slate-600')}>
                  <Clock className="h-4 w-4" aria-hidden />
                  {expired ? 'The stock hold has ended. Go back to step 1 to check again.' : `Items held for you for ${countdown.text}`}
                </p>
              )}
              <button className="btn btn-gold btn-lg w-full" onClick={pay} disabled={paying || expired}>
                {paying ? (
                  <>
                    <Spinner className="h-5 w-5" /> Please wait…
                  </>
                ) : method === 'cod' ? (
                  <>Place order · {formatPrice2(session.codTotal)}</>
                ) : (
                  <>
                    <Lock className="h-4 w-4" aria-hidden /> Pay {formatPrice2(session.total)}
                  </>
                )}
              </button>
            </>
          ) : cart.cart ? (
            <TotalsSummary totals={cart.cart.totals}>
              <p className="text-xs text-slate-500">Delivery and cash on delivery are confirmed for your address in the next step.</p>
            </TotalsSummary>
          ) : null}
          <p className="text-center text-xs text-slate-500">
            By placing the order you agree to the <Link to="/policies/terms" className="underline">terms</Link> and <Link to="/policies/returns" className="underline">return policy</Link>.
          </p>
        </aside>
      </div>

      {editing !== undefined && (
        <AddressFormModal
          address={editing}
          onClose={() => setEditing(undefined)}
          onSaved={async (a) => {
            setEditing(undefined)
            setSelectedId(a.id)
            await loadAddresses()
          }}
        />
      )}
    </div>
  )
}
