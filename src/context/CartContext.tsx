import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { CartItem } from '@/types'
import type { VariantLookup } from '@/types/catalog'
import { calcShipping } from '@/lib/format'
import { catalogService } from '@/services/catalogService'
import { CART_KEY, DEMO_RESET_EVENT } from './StoreContext'

/**
 * Browser cart (until the server cart arrives in Phase 4). It stores only variant ids and quantities; the current
 * name, price, photo and stock always come from GET /variants, so a price change or a product going offline is
 * reflected as soon as the cart is shown.
 */

export interface CartLine {
  variantId: number
  quantity: number
  item: VariantLookup
}

/** What a page knows about the variant being added (enough to check stock before the cart refreshes). */
export interface AddToCartInput {
  variantId: number
  name: string
  /** Units available right now; leave out when unknown (the cart re-checks on its next refresh). */
  available?: number
}

type AddResult = { ok: true; quantity: number } | { ok: false; message: string }

interface CartState {
  lines: CartLine[]
  count: number
  subtotal: number
  shipping: number
  total: number
  /** True while the first price/stock check is running. */
  loading: boolean
  /** Explains automatic changes made because stock, price or availability changed. */
  notice: string | null
  dismissNotice: () => void
  quantityOf: (variantId: number) => number
  add: (input: AddToCartInput, quantity?: number) => AddResult
  setQuantity: (variantId: number, quantity: number) => void
  remove: (variantId: number) => void
  clear: () => void
  /** Re-checks price and stock with the API. */
  refresh: () => Promise<void>
}

const CartContext = createContext<CartState | null>(null)

const readCart = (): CartItem[] => {
  try {
    const parsed = JSON.parse(localStorage.getItem(CART_KEY) ?? '[]') as CartItem[]
    return Array.isArray(parsed) ? parsed.filter((i) => i && Number.isInteger(i.variantId) && i.quantity > 0) : []
  } catch {
    return []
  }
}

export function CartProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<CartItem[]>(readCart)
  const [details, setDetails] = useState<Record<number, VariantLookup>>({})
  const [loading, setLoading] = useState(items.length > 0)
  const [notice, setNotice] = useState<string | null>(null)
  const itemsRef = useRef(items)
  itemsRef.current = items

  useEffect(() => {
    localStorage.setItem(CART_KEY, JSON.stringify(items))
  }, [items])

  useEffect(() => {
    const onReset = () => setItems([])
    window.addEventListener(DEMO_RESET_EVENT, onReset)
    return () => window.removeEventListener(DEMO_RESET_EVENT, onReset)
  }, [])

  /** Fetches current details and removes or trims lines that can no longer be bought. */
  const refresh = useCallback(async () => {
    const current = itemsRef.current
    if (current.length === 0) {
      setLoading(false)
      return
    }
    try {
      const found = await catalogService.variants(current.map((i) => i.variantId))
      const map = Object.fromEntries(found.map((v) => [v.variantId, v]))
      setDetails(map)
      const changes: string[] = []
      setItems((list) =>
        list.flatMap((i) => {
          const v = map[i.variantId]
          if (!v || !v.isPurchasable || v.available <= 0) {
            changes.push(`${v?.productName ?? 'An item'} is no longer available and was removed.`)
            return []
          }
          if (i.quantity > v.available) {
            changes.push(`${v.productName} quantity reduced to ${v.available} (only ${v.available} in stock).`)
            return [{ ...i, quantity: v.available }]
          }
          return [i]
        }),
      )
      if (changes.length) setNotice(changes.join(' '))
    } catch {
      // Keep the cart as it is when the API cannot be reached; the next refresh will try again.
    } finally {
      setLoading(false)
    }
  }, [])

  // Check prices and stock on start, whenever a new variant is added, and when the tab becomes visible again.
  const idsKey = items.map((i) => i.variantId).sort((a, b) => a - b).join(',')
  useEffect(() => {
    void refresh()
  }, [idsKey, refresh])
  useEffect(() => {
    const onVisible = () => document.visibilityState === 'visible' && void refresh()
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [refresh])

  const lines = useMemo<CartLine[]>(
    () => items.flatMap((i) => (details[i.variantId] ? [{ variantId: i.variantId, quantity: i.quantity, item: details[i.variantId] }] : [])),
    [items, details],
  )

  const quantityOf = useCallback((id: number) => items.find((i) => i.variantId === id)?.quantity ?? 0, [items])

  const add = useCallback(
    (input: AddToCartInput, quantity = 1): AddResult => {
      const inCart = items.find((i) => i.variantId === input.variantId)?.quantity ?? 0
      const available = input.available ?? details[input.variantId]?.available
      if (available !== undefined) {
        if (available <= 0) return { ok: false, message: `${input.name} is currently out of stock.` }
        if (inCart + quantity > available) {
          const remaining = available - inCart
          return {
            ok: false,
            message: remaining > 0 ? `You can add only ${remaining} more. ${available} in stock.` : `You already have all ${available} available units in your cart.`,
          }
        }
      }
      setItems((list) =>
        inCart ? list.map((i) => (i.variantId === input.variantId ? { ...i, quantity: i.quantity + quantity } : i)) : [...list, { variantId: input.variantId, quantity }],
      )
      return { ok: true, quantity: inCart + quantity }
    },
    [items, details],
  )

  const value = useMemo<CartState>(() => {
    const subtotal = lines.reduce((sum, l) => sum + l.item.sellingPrice * l.quantity, 0)
    const shipping = calcShipping(subtotal)
    return {
      lines,
      count: items.reduce((sum, l) => sum + l.quantity, 0),
      subtotal,
      shipping,
      total: subtotal + shipping,
      loading,
      notice,
      dismissNotice: () => setNotice(null),
      quantityOf,
      add,
      setQuantity: (variantId, quantity) => {
        const max = details[variantId]?.available ?? 1
        const q = Math.max(1, Math.min(max, Math.floor(quantity) || 1))
        setItems((list) => list.map((i) => (i.variantId === variantId ? { ...i, quantity: q } : i)))
      },
      remove: (variantId) => setItems((list) => list.filter((i) => i.variantId !== variantId)),
      clear: () => {
        setItems([])
        setNotice(null)
      },
      refresh,
    }
  }, [lines, items, loading, notice, quantityOf, add, details, refresh])

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>
}

export const useCart = () => {
  const ctx = useContext(CartContext)
  if (!ctx) throw new Error('useCart must be used inside CartProvider')
  return ctx
}
