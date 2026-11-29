import { useCallback, useEffect, useRef, useState } from 'react'
import { Loader2 } from 'lucide-react'
import type { ProductCardItem, ProductSearchParams, ProductSearchResult } from '@/types/catalog'
import { SkeletonCard } from '@/components/ui'
import { catalogService } from '@/services/catalogService'
import { ApiError } from '@/lib/apiError'
import { cn } from '@/lib/format'

/** Responsive product grid: 2 columns on phones, growing with the viewport. */
export const PRODUCT_GRID = 'grid grid-cols-2 gap-3 sm:gap-5 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6'

export interface ProductSearchState {
  items: ProductCardItem[]
  /** The first page's full response (facets, total, category). */
  result: ProductSearchResult | null
  loading: boolean
  loadingMore: boolean
  error: string | null
  hasMore: boolean
  loadMore: () => void
  reload: () => void
}

/**
 * Server-side paged search (GET /products). Loads page 1 whenever the filters change, then appends the next page
 * on demand. Stale responses (from an older filter) are ignored.
 */
export function useProductSearch(params: ProductSearchParams, enabled = true): ProductSearchState {
  const key = JSON.stringify(params)
  const [items, setItems] = useState<ProductCardItem[]>([])
  const [result, setResult] = useState<ProductSearchResult | null>(null)
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(enabled)
  const [loadingMore, setLoadingMore] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)
  const keyRef = useRef(key)

  useEffect(() => {
    if (!enabled) return
    keyRef.current = key
    const controller = new AbortController()
    setLoading(true)
    setError(null)
    catalogService
      .search({ ...params, page: 1 }, controller.signal)
      .then((r) => {
        if (keyRef.current !== key) return
        setResult(r)
        setItems(r.items)
        setPage(1)
      })
      .catch((e) => {
        if (controller.signal.aborted) return
        setError(e instanceof ApiError ? e.message : 'Unable to load products.')
      })
      .finally(() => !controller.signal.aborted && setLoading(false))
    return () => controller.abort()
  }, [key, enabled, attempt])

  const hasMore = !!result && page < result.totalPages

  const loadMore = useCallback(() => {
    if (!hasMore || loadingMore || loading) return
    const next = page + 1
    const requestKey = key
    setLoadingMore(true)
    catalogService
      .search({ ...params, page: next })
      .then((r) => {
        if (keyRef.current !== requestKey) return
        setItems((list) => [...list, ...r.items.filter((x) => !list.some((y) => y.id === x.id))])
        setPage(next)
      })
      .catch(() => {
        /* the sentinel will try again on the next scroll */
      })
      .finally(() => setLoadingMore(false))
  }, [hasMore, loadingMore, loading, page, key])

  return { items, result, loading, loadingMore, error, hasMore, loadMore, reload: () => setAttempt((a) => a + 1) }
}

/** Grid that asks for the next page when the shopper scrolls near the end ("load more as you scroll"). */
export default function InfiniteProductGrid({
  state,
  render,
  className,
  skeleton = <SkeletonCard />,
}: {
  state: ProductSearchState
  render: (p: ProductCardItem) => React.ReactNode
  className?: string
  skeleton?: React.ReactNode
}) {
  const sentinel = useRef<HTMLDivElement>(null)
  const { items, hasMore, loadingMore, loadMore, result } = state

  useEffect(() => {
    const el = sentinel.current
    if (!el || !hasMore) return
    const io = new IntersectionObserver(([entry]) => entry?.isIntersecting && loadMore(), { rootMargin: '400px 0px' })
    io.observe(el)
    return () => io.disconnect()
  }, [hasMore, loadMore])

  return (
    <>
      <div className={cn(PRODUCT_GRID, className)}>
        {items.map(render)}
        {loadingMore && Array.from({ length: 4 }, (_, i) => <div key={`sk-${i}`}>{skeleton}</div>)}
      </div>
      {hasMore ? (
        <div ref={sentinel} className="flex items-center justify-center gap-2 py-8 text-sm font-medium text-slate-500" aria-live="polite">
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Loading more products…
        </div>
      ) : (
        result && result.totalCount > result.pageSize && <p className="py-8 text-center text-sm text-slate-400">You've seen all {result.totalCount} products</p>
      )}
    </>
  )
}
