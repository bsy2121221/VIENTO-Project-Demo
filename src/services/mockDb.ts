// localStorage-backed demo store for ORDERS only. The catalogue (categories, sellers, products, stock) is served by
// the VIENTO API since Phase 3; orders, checkout and payments move to the API in Phase 4 and this file goes away.
import type { Order } from '@/types'
import { createSeedOrders } from '@/data/seed'

const KEYS = {
  orders: 'viento.demo.v1.orders',
} as const

/** Every key the demo store owns, so other tabs can tell when to resync. */
export const DB_KEYS: readonly string[] = Object.values(KEYS)

// Shared with the real API client so pages handle mock and API errors the same way.
import { ApiError } from '@/lib/apiError'
export { ApiError }

const read = <T>(key: string): T | null => {
  try {
    const raw = localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as T) : null
  } catch {
    return null
  }
}

const write = (key: string, value: unknown) => {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    throw new ApiError('Browser storage is full. Reset the demo orders and try again.', 507)
  }
}

export const db = {
  getOrders(): Order[] {
    const stored = read<Order[]>(KEYS.orders)
    if (stored) return stored
    const seeded = createSeedOrders()
    write(KEYS.orders, seeded)
    return seeded
  },
  saveOrders(orders: Order[]) {
    write(KEYS.orders, orders)
  },
  reset() {
    write(KEYS.orders, createSeedOrders())
    // Catalogue keys from before Phase 3 are no longer used; remove them so they do not take up storage.
    for (const old of ['viento.demo.v4.products', 'viento.demo.v1.categories', 'viento.demo.v1.sellers', 'viento.demo.v1.cart']) localStorage.removeItem(old)
  },
}

/** Simulates network latency so loading states behave like a real API. */
export const latency = (ms = 250) => new Promise((resolve) => setTimeout(resolve, ms))

export const newId = (prefix: string) => `${prefix}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
