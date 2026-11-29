import { useCallback, useEffect, useState } from 'react'
import { AlertTriangle, Boxes, PackageX, Search, Warehouse } from 'lucide-react'
import { AdminPageHeader } from '@/components/layout/AdminLayout'
import { EmptyState, ErrorState, PageLoader, ProductImage } from '@/components/ui'
import type { PagedResult } from '@/lib/apiClient'
import { cn, formatDateTime, formatPrice } from '@/lib/format'
import { adminCatalogService as api } from '@/services/catalogService'
import type { StockItem, StockSummary } from '@/types/catalog'
import { Pager, ProductStatusBadge, apiMessage } from './ProductsAdminPage'

/* ======================================================================
   /admin/inventory: read-only stock across all sellers (API, needs catalog.approve).
   Sellers change their own stock in the seller panel.
   ====================================================================== */

type Filter = 'all' | 'low' | 'out'
const PAGE_SIZE = 50
const PERMISSION = 'catalog.approve'

export function StockLevelBadge({ available, threshold }: { available: number; threshold: number }) {
  const level = available <= 0 ? 'out' : available <= threshold ? 'low' : 'in'
  const styles = { in: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20', low: 'bg-amber-50 text-amber-800 ring-amber-600/25', out: 'bg-slate-100 text-slate-600 ring-slate-400/30' }[level]
  const text = { in: 'In stock', low: 'Low stock', out: 'Out of stock' }[level]
  return <span className={cn('inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap ring-1 ring-inset', styles)}>{text}</span>
}

export default function InventoryPage() {
  const [filter, setFilter] = useState<Filter>('low')
  const [query, setQuery] = useState('')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [data, setData] = useState<PagedResult<StockItem> | null>(null)
  const [summary, setSummary] = useState<StockSummary | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const t = setTimeout(() => {
      setSearch(query.trim())
      setPage(1)
    }, 300)
    return () => clearTimeout(t)
  }, [query])

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const [list, s] = await Promise.all([
        api.inventory({ filter: filter === 'all' ? undefined : filter, search: search || undefined, pageNumber: page, pageSize: PAGE_SIZE }),
        api.inventorySummary(),
      ])
      setData(list)
      setSummary(s)
    } catch (e) {
      setError(apiMessage(e, 'Could not load stock.', PERMISSION))
    } finally {
      setLoading(false)
    }
  }, [filter, search, page])

  useEffect(() => {
    void load()
  }, [load])

  if (error) return <ErrorState message={error} onRetry={load} />
  if (!data || !summary) return <PageLoader label="Loading stock…" />

  const tiles = [
    { label: 'Variants tracked', value: summary.variantCount, icon: Boxes, filter: 'all' as Filter },
    { label: 'Units available', value: summary.unitsAvailable, icon: Warehouse, filter: 'all' as Filter },
    { label: 'Low stock', value: summary.lowStockCount, icon: AlertTriangle, filter: 'low' as Filter, warn: summary.lowStockCount > 0 },
    { label: 'Out of stock', value: summary.outOfStockCount, icon: PackageX, filter: 'out' as Filter, warn: summary.outOfStockCount > 0 },
  ]

  return (
    <>
      <AdminPageHeader title="Inventory" description="Stock of every seller, per variant. Read only: sellers update their own stock and prices in the seller panel." />

      <div className="mb-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {tiles.map((t) => (
          <button
            key={t.label}
            type="button"
            onClick={() => {
              setFilter(t.filter)
              setPage(1)
            }}
            className="card p-5 text-left transition hover:border-navy-200 hover:shadow-md"
          >
            <div className="flex items-center justify-between">
              <p className="text-sm font-medium text-slate-500">{t.label}</p>
              <span className={cn('flex h-9 w-9 items-center justify-center rounded-lg', t.warn ? 'bg-amber-50 text-amber-600' : 'bg-navy-50 text-navy-700')}>
                <t.icon className="h-[18px] w-[18px]" aria-hidden />
              </span>
            </div>
            <p className="mt-3 font-display text-3xl font-extrabold text-navy-900 tabular-nums">{t.value.toLocaleString('en-IN')}</p>
          </button>
        ))}
      </div>

      <div className="card mb-4 flex flex-col gap-3 p-4 lg:flex-row lg:items-center">
        <div className="flex gap-1" role="group" aria-label="Filter by stock">
          {(['low', 'out', 'all'] as Filter[]).map((f) => (
            <button
              key={f}
              type="button"
              aria-pressed={filter === f}
              onClick={() => {
                setFilter(f)
                setPage(1)
              }}
              className={cn('rounded-lg px-3 py-2 text-sm font-semibold transition', filter === f ? 'bg-navy-900 text-white' : 'text-slate-600 hover:bg-slate-100')}
            >
              {f === 'low' ? 'Low stock' : f === 'out' ? 'Out of stock' : 'All'}
            </button>
          ))}
        </div>
        <div className="relative lg:ml-auto lg:w-80">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden />
          <label htmlFor="stock-search" className="sr-only">
            Search stock
          </label>
          <input id="stock-search" type="search" className="input pl-9" placeholder="Product, SKU or product code" value={query} onChange={(e) => setQuery(e.target.value)} />
        </div>
      </div>

      <div className={cn('card overflow-hidden transition-opacity', loading && 'opacity-60')}>
        {data.items.length === 0 ? (
          <EmptyState icon={<Boxes className="h-8 w-8" />} title="Nothing here" description={filter === 'all' ? 'No stock matches your search.' : 'No variants are at this stock level.'} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-left text-xs text-slate-500">
                <tr>
                  <th className="px-5 py-3 font-medium">Product</th>
                  <th className="px-5 py-3 font-medium">Seller</th>
                  <th className="px-5 py-3 text-right font-medium">Price</th>
                  <th className="px-5 py-3 text-right font-medium">On hand</th>
                  <th className="px-5 py-3 text-right font-medium">Reserved</th>
                  <th className="px-5 py-3 text-right font-medium">Available</th>
                  <th className="px-5 py-3 font-medium">Level</th>
                  <th className="px-5 py-3 font-medium">Updated</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.items.map((s) => (
                  <tr key={s.variantId} className={cn('hover:bg-slate-50/70', !s.isActive && 'text-slate-400')}>
                    <td className="px-5 py-3">
                      <div className="flex items-center gap-3">
                        <ProductImage src={s.imageUrl} alt="" className="h-10 w-10 shrink-0 rounded-lg" />
                        <div className="min-w-0">
                          <p className="line-clamp-1 font-semibold text-navy-900">{s.productName}</p>
                          <p className="text-xs text-slate-500">
                            {s.variantText ? `${s.variantText} · ` : ''}
                            <span className="font-mono">{s.sku}</span>
                          </p>
                          <div className="mt-1">
                            <ProductStatusBadge status={s.productStatus} />
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="px-5 py-3 whitespace-nowrap text-navy-900">{s.seller?.name ?? '-'}</td>
                    <td className="px-5 py-3 text-right whitespace-nowrap tabular-nums">{formatPrice(s.sellingPrice)}</td>
                    <td className="px-5 py-3 text-right tabular-nums">{s.onHand}</td>
                    <td className="px-5 py-3 text-right tabular-nums text-slate-500">{s.reserved}</td>
                    <td className="px-5 py-3 text-right font-semibold tabular-nums">
                      {s.available}
                      <span className="block text-xs font-normal text-slate-400">alert at {s.lowStockThreshold}</span>
                    </td>
                    <td className="px-5 py-3">
                      <StockLevelBadge available={s.available} threshold={s.lowStockThreshold} />
                    </td>
                    <td className="px-5 py-3 text-xs whitespace-nowrap text-slate-500">{formatDateTime(s.updatedAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <Pager data={data} noun="variants" onPage={setPage} />
      </div>
    </>
  )
}
