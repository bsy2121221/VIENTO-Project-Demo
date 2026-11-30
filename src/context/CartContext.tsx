import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { Cart } from '@/types/commerce'
import { cartService, guestCartToken } from '@/services/commerceService'
import { hasRole, useSession } from '@/lib/tokenStore'
import { isApiError } from '@/lib/apiError'

/**
 * Server cart (Phase 4). Signed-in customers have their own cart; visitors get a guest cart whose token is kept in
 * localStorage and sent in the X-Cart-Token header. On sign-in the guest cart is merged into the customer's cart.
 * Prices, stock and the coupon are re-checked by the API every time the cart is read.
 */

/** What a page knows about the variant being added (used for the toast text). */
export interface AddToCartInput {
  variantId: number
  name: string
  /** Units available right now when known; 0 blocks the add without a call. */
  available?: number
}

export type CartActionResult = { ok: true } | { ok: false; message: string }

interface CartState {
  cart: Cart | null
  /** Units in the cart (not saved for later). */
  count: number
  /** True while the first load is running. */
  loading: boolean
  /** True while a change is being saved. */
  busy: boolean
  /** Automatic changes the API made because stock or availability changed. */
  notice: string | null
  dismissNotice: () => void
  quantityOf: (variantId: number) => number
  add: (input: AddToCartInput, quantity?: number) => Promise<CartActionResult>
  setQuantity: (variantId: number, quantity: number) => Promise<CartActionResult>
  remove: (variantId: number) => Promise<CartActionResult>
  saveForLater: (variantId: number, saved: boolean) => Promise<CartActionResult>
  clear: () => Promise<CartActionResult>
  applyCoupon: (code: string) => Promise<CartActionResult>
  removeCoupon: () => Promise<CartActionResult>
  refresh: () => Promise<void>
}

const CartContext = createContext<CartState | null>(null)

const messageOf = (e: unknown) => (isApiError(e) || e instanceof Error ? e.message : 'Something went wrong. Please try again.')

export function CartProvider({ children }: { children: ReactNode }) {
  const session = useSession()
  const isCustomer = hasRole(session.user, 'Customer')
  const userKey = session.status === 'loading' ? null : isCustomer ? `user:${session.user!.id}` : 'guest'

  const [cart, setCart] = useState<Cart | null>(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const lastKey = useRef<string | null>(null)

  const accept = useCallback((c: Cart) => {
    setCart(c)
    if (c.notices.length) setNotice(c.notices.join(' '))
    return c
  }, [])

  const refresh = useCallback(async () => {
    try {
      accept(await cartService.get())
    } catch {
      // Keep what is shown; the next action or refresh will try again.
    } finally {
      setLoading(false)
    }
  }, [accept])

  // Load once the session is known; on sign-in merge the guest cart, on sign-out switch to the (empty) guest cart.
  useEffect(() => {
    if (userKey === null || userKey === lastKey.current) return
    const signedIn = userKey !== 'guest'
    const wasGuest = lastKey.current === null || lastKey.current === 'guest'
    lastKey.current = userKey
    setLoading(true)
    if (signedIn && wasGuest && guestCartToken.get()) {
      cartService
        .merge()
        .then(accept)
        .catch(() => refresh())
        .finally(() => setLoading(false))
    } else {
      void refresh()
    }
  }, [userKey, accept, refresh])

  // Re-check prices and stock when the tab becomes visible again.
  useEffect(() => {
    const onVisible = () => document.visibilityState === 'visible' && void refresh()
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [refresh])

  const run = useCallback(
    async (action: () => Promise<Cart>): Promise<CartActionResult> => {
      setBusy(true)
      try {
        accept(await action())
        return { ok: true }
      } catch (e) {
        // The cart may have changed (e.g. stock): reload so the page shows the truth.
        void refresh()
        return { ok: false, message: messageOf(e) }
      } finally {
        setBusy(false)
      }
    },
    [accept, refresh],
  )

  const value = useMemo<CartState>(
    () => ({
      cart,
      count: cart?.count ?? 0,
      loading,
      busy,
      notice,
      dismissNotice: () => setNotice(null),
      quantityOf: (variantId) => cart?.items.find((i) => i.variantId === variantId)?.quantity ?? 0,
      add: (input, quantity = 1) =>
        input.available === 0
          ? Promise.resolve({ ok: false, message: `${input.name} is currently out of stock.` })
          : run(() => cartService.add(input.variantId, quantity)),
      setQuantity: (variantId, quantity) => run(() => cartService.setQuantity(variantId, quantity)),
      remove: (variantId) => run(() => cartService.remove(variantId)),
      saveForLater: (variantId, saved) => run(() => cartService.saveForLater(variantId, saved)),
      clear: () => run(() => cartService.clear()),
      applyCoupon: (code) => run(() => cartService.applyCoupon(code)),
      removeCoupon: () => run(() => cartService.removeCoupon()),
      refresh,
    }),
    [cart, loading, busy, notice, run, refresh],
  )

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>
}

export const useCart = () => {
  const ctx = useContext(CartContext)
  if (!ctx) throw new Error('useCart must be used inside CartProvider')
  return ctx
}
