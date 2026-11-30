import { useState } from 'react'
import { MapPin } from 'lucide-react'
import { Spinner } from '@/components/ui'
import { checkoutService } from '@/services/commerceService'
import type { Serviceability } from '@/types/commerce'
import { cn } from '@/lib/format'

const PIN_KEY = 'viento.lastPincode'

/** "Check delivery" box on the product page: GET /pincodes/{pin}/serviceability. */
export function DeliveryCheck({ codAllowed }: { codAllowed: boolean }) {
  const [pin, setPin] = useState(() => localStorage.getItem(PIN_KEY) ?? '')
  const [result, setResult] = useState<Serviceability | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const check = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    setResult(null)
    if (!/^[1-9]\d{5}$/.test(pin)) return setError('Enter a valid 6-digit PIN code.')
    setBusy(true)
    try {
      const r = await checkoutService.serviceability(pin)
      setResult(r)
      localStorage.setItem(PIN_KEY, pin)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not check this PIN code.')
    } finally {
      setBusy(false)
    }
  }

  const cod = result?.isCodAvailable && codAllowed
  return (
    <form onSubmit={check} className="mt-6 rounded-2xl border border-slate-200 p-4" noValidate>
      <label htmlFor="delivery-pin" className="flex items-center gap-2 text-sm font-semibold text-navy-900">
        <MapPin className="h-4 w-4 text-navy-600" aria-hidden /> Check delivery
      </label>
      <div className="mt-2 flex gap-2">
        <input
          id="delivery-pin"
          className="input max-w-[10rem]"
          inputMode="numeric"
          maxLength={6}
          placeholder="PIN code"
          value={pin}
          onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
        />
        <button type="submit" className="btn btn-outline" disabled={busy}>
          {busy ? <Spinner className="h-4 w-4" /> : 'Check'}
        </button>
      </div>
      {error && <p className="mt-2 text-sm text-red-600" role="alert">{error}</p>}
      {result && (
        <p className={cn('mt-2 text-sm', result.isServiceable ? 'text-emerald-700' : 'text-red-600')} role="status">
          {result.isServiceable
            ? `Delivery in ${result.deliveryDaysMin}-${result.deliveryDaysMax} days${result.city ? ` to ${result.city}` : ''}. ${cod ? 'Cash on delivery available.' : 'Prepaid only.'}`
            : result.message}
        </p>
      )}
    </form>
  )
}
