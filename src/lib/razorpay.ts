// Razorpay Checkout (https://razorpay.com/docs/payments/payment-gateway/web-integration/standard/).
// The script is loaded on demand. The "success" callback only moves the buyer to the waiting page: the order is
// confirmed by the API after the gateway's signed webhook (or the API's own status check), never by the browser.
import type { GatewayCheckout } from '@/types/commerce'

const SCRIPT_URL = 'https://checkout.razorpay.com/v1/checkout.js'

interface RazorpayInstance {
  open: () => void
  on: (event: string, handler: (response: unknown) => void) => void
}
type RazorpayConstructor = new (options: Record<string, unknown>) => RazorpayInstance

declare global {
  interface Window {
    Razorpay?: RazorpayConstructor
  }
}

let loading: Promise<RazorpayConstructor> | null = null

export function loadRazorpay(): Promise<RazorpayConstructor> {
  if (window.Razorpay) return Promise.resolve(window.Razorpay)
  loading ??= new Promise<RazorpayConstructor>((resolve, reject) => {
    const script = document.createElement('script')
    script.src = SCRIPT_URL
    script.async = true
    script.onload = () => (window.Razorpay ? resolve(window.Razorpay) : reject(new Error('Razorpay did not load.')))
    script.onerror = () => {
      loading = null
      reject(new Error('Could not load the payment window. Check your internet connection.'))
    }
    document.body.appendChild(script)
  })
  return loading
}

/** Opens the Razorpay window. onDone runs when the buyer paid or closed the window (both go to the waiting page). */
export async function openRazorpay(p: GatewayCheckout, onDone: (reason: 'paid' | 'closed' | 'failed') => void) {
  const Razorpay = await loadRazorpay()
  const rzp = new Razorpay({
    key: p.keyId,
    order_id: p.gatewayOrderId,
    amount: p.amountPaise,
    currency: p.currency,
    name: p.businessName,
    description: p.description,
    prefill: { name: p.prefillName, email: p.prefillEmail, contact: p.prefillContact },
    theme: { color: '#0b1f45' },
    handler: () => onDone('paid'),
    modal: { ondismiss: () => onDone('closed'), confirm_close: true },
  })
  rzp.on('payment.failed', () => onDone('failed'))
  rzp.open()
}

const KEY = (intentId: string) => `viento.payment.${intentId}`

/** Keeps the gateway details for "Try again" on the waiting page. */
export const paymentDetails = {
  save: (p: GatewayCheckout) => sessionStorage.setItem(KEY(p.intentId), JSON.stringify(p)),
  get: (intentId: string): GatewayCheckout | null => {
    try {
      return JSON.parse(sessionStorage.getItem(KEY(intentId)) ?? 'null') as GatewayCheckout | null
    } catch {
      return null
    }
  },
}
