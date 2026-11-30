import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { Category, CategoryIcon, Shop } from '@/types'
import { CATEGORY_ICONS } from '@/types'
import type { ApiCategory, PublicShop } from '@/types/catalog'
import { catalogService } from '@/services/catalogService'
import { ApiError } from '@/lib/apiError'


/* ------------------------------------------------------------------------------------------------
 * Catalogue (real API since Phase 3): category tree and approved shops, loaded once and shared.
 * Products are never loaded in bulk any more; pages ask the API for the page they show.
 * ---------------------------------------------------------------------------------------------- */

const FALLBACK_COLOUR = '#0b1f45'
const SHOP_COLOURS = ['#db2777', '#7c3aed', '#2563eb', '#0891b2', '#059669', '#ca8a04', '#ea580c', '#e11d48']

const toIcon = (key?: string): CategoryIcon => (CATEGORY_ICONS as readonly string[]).includes(key ?? '') ? (key as CategoryIcon) : 'shopping-bag'

/** API category → the storefront's Category shape (id = slug, so links stay /collections/{slug}). */
export const toCategory = (c: ApiCategory, all: ApiCategory[]): Category => ({
  id: c.slug,
  apiId: c.id,
  parentId: c.parentId ? all.find((p) => p.id === c.parentId)?.slug : undefined,
  name: c.name,
  description: c.description ?? '',
  color: c.colour ?? FALLBACK_COLOUR,
  icon: toIcon(c.iconKey),
  image: c.imageUrl,
  isActive: c.isActive,
  sortOrder: c.sortOrder,
  depth: c.depth,
  isLeaf: c.isLeaf,
  liveProductCount: c.liveProductCount,
})

const hash = (s: string) => [...s].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) >>> 0, 7)

export const toShop = (s: PublicShop): Shop => ({
  id: s.id,
  slug: s.slug,
  shopName: s.storeName,
  description: s.description ?? '',
  logoUrl: s.logoUrl,
  city: s.city,
  state: s.state,
  isOfficial: s.isOfficialStore,
  color: s.isOfficialStore ? FALLBACK_COLOUR : SHOP_COLOURS[hash(s.slug) % SHOP_COLOURS.length],
  categoryIds: s.categorySlugs,
  liveProductCount: s.liveProductCount ?? 0,
  approvedAt: s.approvedAt,
})

interface CatalogState {
  /** Top-level visible categories, in display order. */
  categories: Category[]
  /** Every visible category (all levels), in tree order. */
  allCategories: Category[]
  /** Approved shops, official store first. */
  shops: Shop[]
  loading: boolean
  error: string | null
  reload: () => Promise<void>
}

const CatalogContext = createContext<CatalogState | null>(null)

export function CatalogProvider({ children }: { children: ReactNode }) {
  const [allCategories, setAllCategories] = useState<Category[]>([])
  const [shops, setShops] = useState<Shop[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const reload = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const [cats, sellers] = await Promise.all([catalogService.categories(), catalogService.shops(100)])
      setAllCategories(cats.map((c) => toCategory(c, cats)))
      setShops(sellers.map(toShop))
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Unable to load the catalogue.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void reload()
  }, [reload])

  const value = useMemo<CatalogState>(
    () => ({ categories: allCategories.filter((c) => !c.parentId), allCategories, shops, loading, error, reload }),
    [allCategories, shops, loading, error, reload],
  )
  return <CatalogContext.Provider value={value}>{children}</CatalogContext.Provider>
}

/** Categories and shops shown to customers. */
export const useCatalog = () => {
  const ctx = useContext(CatalogContext)
  if (!ctx) throw new Error('useCatalog must be used inside CatalogProvider')
  return ctx
}

/** Look-up helpers for labels on cards and order lines. Category ids are slugs. */
export const useLookups = () => {
  const { allCategories, shops } = useCatalog()
  return useMemo(
    () => ({
      category: (slug: string | undefined) => allCategories.find((c) => c.id === slug),
      /** The top-level category a category belongs to (itself when it is top level). */
      rootCategory: (slug: string | undefined) => {
        let c = allCategories.find((x) => x.id === slug)
        while (c?.parentId) c = allCategories.find((x) => x.id === c!.parentId)
        return c
      },
      children: (slug: string | undefined) => allCategories.filter((c) => c.parentId === slug),
      shop: (slugOrId: string | number | undefined) => shops.find((s) => s.slug === slugOrId || s.id === slugOrId),
    }),
    [allCategories, shops],
  )
}
