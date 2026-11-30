import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { CheckCircle2, CircleAlert, FlaskConical, Hourglass, RotateCcw } from 'lucide-react'
import { Spinner } from '@/components/ui'
import { useCart } from '@/context/CartContext'
import { useToast } from '@/context/ToastContext'
import { checkoutService } from '@/services/commerceService'
import type { PaymentStatusResult } from '@/types/commerce'
import { openRazorpay, paymentDetails } from '@/lib/razorpay'
import { formatPrice2 } from './CartPage'

const POLL_MS = 2500
const GIVE_UP_MS = 4 * 60 * 1000

/**
 * Waiting screen after an online payment. The order is confirmed by the API (gateway webhook or server-side status
 * check), so this page only polls GET payments/{intentId}/status and moves on when the order exists.
 * With the simulated gateway (development) it also shows buttons that act as the bank.
 */
export default function PaymentPage() {
  const { intentId = '' } = useParams()
  const navigate = useNavigate()
  const cart = useCart()
  const toast = useToast()
  const details = paymentDetails.get(intentId)
  const simulated = details?.gateway === 'simulated'
  const [status, setStatus] = useState<PaymentStatusResult | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const started = useRef(Date.now())
  const [timedOut, setTimedOut] = useState(false)

  const check = useCallback(async () => {
    try {
      const s = await checkoutService.paymentStatus(intentId)
      setStatus(s)
      setError(null)
      return s
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not check the payment.')
      return null
    }
  }, [intentId])

  useEffect(() => {
    let stop = false
    const tick = async () => {
      if (stop) return
      const s = await check()
      if (s?.status === 'paid' && s.orderNumber) {
        void cart.refresh()
        navigate(`/order-confirmation/${s.orderNumber}`, { replace: true })
        return
      }
      if (s && s.status !== 'pending') return
      if (Date.now() - started.current > GIVE_UP_MS) return setTimedOut(true)
      setTimeout(tick, POLL_MS)
    }
    void tick()
    return () => {
      stop = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [intentId])

  const simulate = async (success: boolean, sendWebhook = true) => {
    setBusy(true)
    try {
      const s = await checkoutService.completeSimulated(intentId, { success, sendWebhook, method: 'upi' })
      setStatus(s)
      if (!success) toast.error('Payment failed', s.message)
    } catch (e) {
      toast.error('Simulation failed', e instanceof Error ? e.message : undefined)
    } finally {
      setBusy(false)
    }
  }

  const retry = async () => {
    if (!details) return navigate('/checkout')
    if (details.gateway === 'razorpay') await openRazorpay(details, () => void check())
  }

  const s = status?.status
  return (
    <div className="container-page max-w-xl py-16">
      <div className="card p-8 text-center">
        {s === 'paidNotPlaced' || s === 'expired' ? (
          <CircleAlert className="mx-auto h-14 w-14 text-red-500" aria-hidden />
        ) : s === 'paid' ? (
          <CheckCircle2 className="mx-auto h-14 w-14 text-emerald-600" aria-hidden />
        ) : (
          <Hourglass className="mx-auto h-14 w-14 text-navy-600" aria-hidden />
        )}
        <h1 className="mt-5 text-2xl font-extrabold">
          {s === 'paid' ? 'Payment received' : s === 'paidNotPlaced' ? 'We could not place your order' : s === 'expired' ? 'Payment window closed' : 'Waiting for payment confirmation'}
        </h1>
        <p className="mt-3 text-sm text-slate-600">
          {s === 'pending' || !s
            ? `We are waiting for the payment gateway to confirm your payment${details ? ` of ${formatPrice2(details.amount)}` : ''}. This usually takes a few seconds. Please do not pay again.`
            : status?.message}
        </p>
        {s === 'pending' && status?.message && <p className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">Last attempt: {status.message}</p>}
        {error && <p className="mt-3 text-sm text-red-600">{error}</p>}
        {(s === 'pending' || !s) && !timedOut && (
          <p className="mt-5 flex items-center justify-center gap-2 text-sm text-slate-500">
            <Spinner className="h-4 w-4" /> Checking…
          </p>
        )}

        {simulated && s === 'pending' && (
          <div className="mt-6 rounded-xl border border-dashed border-violet-300 bg-violet-50 p-4 text-left">
            <p className="flex items-center gap-2 text-sm font-bold text-violet-900">
              <FlaskConical className="h-4 w-4" aria-hidden /> Simulated payment (test environment)
            </p>
            <p className="mt-1 text-xs text-violet-800">Act as the bank. The API receives a signed webhook exactly as it would from Razorpay.</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button className="btn btn-primary btn-sm" disabled={busy} onClick={() => simulate(true)}>
                Pay successfully
              </button>
              <button className="btn btn-outline btn-sm" disabled={busy} onClick={() => simulate(false)}>
                Fail the payment
              </button>
              <button className="btn btn-ghost btn-sm" disabled={busy} onClick={() => simulate(true, false)} title="The order is then placed by the status check">
                Pay, but lose the webhook
              </button>
            </div>
          </div>
        )}

        <div className="mt-8 flex flex-wrap justify-center gap-3">
          {details?.gateway === 'razorpay' && s === 'pending' && (
            <button className="btn btn-primary" onClick={retry}>
              <RotateCcw className="h-4 w-4" aria-hidden /> Try paying again
            </button>
          )}
          {(timedOut || s === 'expired') && (
            <Link to="/cart" className="btn btn-primary">
              Back to cart
            </Link>
          )}
          <Link to="/orders" className="btn btn-outline">
            My orders
          </Link>
        </div>
      </div>
    </div>
  )
}
