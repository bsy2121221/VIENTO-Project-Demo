import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { AlertTriangle, Boxes, ChevronLeft, ChevronRight, PackageX, RotateCcw, Save, Search } from 'lucide-react'
import SellerNav, { NotApprovedPanel, ProductStatusBadge, errorMessage, isNotApproved } from '@/components/seller/SellerNav'
import { EmptyState, ErrorState, ProductImage, Spinner } from '@/components/ui'
import { useToast } from '@/context/ToastContext'
import { cn } from '@/lib/format'
import type { PagedResult } from '@/lib/apiClient'
import { sellerCatalogService as api } from '@/services/catalogService'
import type { InventoryUpdateItem, StockItem, StockSummary } from '@/types/catalog'

/* ======================================================================
   /seller/inventory: stock and quick price changes per variant.
   Changes here never send a product back for review.
   ====================================================================== */

type Edit = { onHand: string; lowStockThreshold: string; mrp: string; sellingPrice: string }

const PAGE_SIZE = 50

const toEdit = (s: StockItem): Edit => ({
  onHand: String(s.onHand),
  lowStockThreshold: String(s.lowStockThreshold),
  mrp: String(s.mrp),
  sellingPrice: String(s.sellingPrice),
})

export default function SellerInventoryPage() {
  const toast = useToast()
  const [search, setSearch] = useState('')
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<'' | 'low' | 'out'>('')
  const [page, setPage] = useState(1)
  const [data, setData] = useState<PagedResult<StockItem> | null>(null)
  const [summary, setSummary] = useState<StockSummary | null>(null)
  const [edits, setEdits] = useState<Record<number, Edit>>({})
  const [reason, setReason] = useState<'restock' | 'adjustment'>('restock')
  const [note, setNote] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [notApproved, setNotApproved] = useState(false)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    const t = setTimeout(() => {
      setQuery(search.trim())
      setPage(1)
    }, 300)
    return () => clearTimeout(t)
  }, [search])

  const load = useCallback(async () => {
    setError(null)
    try {
      const [list, s] = await Promise.all([
        api.inventory({ search: query || undefined, filter: filter || undefined, pageNumber: page, pageSize: PAGE_SIZE }),
        api.inventorySummary(),
      ])
      setData(list)
      setSummary(s)
      setEdits({})
    } catch (e) {
      if (isNotApproved(e)) setNotApproved(true)
      else setError(errorMessage(e, 'Could not load your stock.'))
    }
  }, [query, filter, page])

  useEffect(() => {
    void load()
  }, [load])

  const valueOf = (s: StockItem): Edit => edits[s.variantId] ?? toEdit(s)
  const setField = (s: StockItem, field: keyof Edit, value: string) => setEdits((e) => ({ ...e, [s.variantId]: { ...valueOf(s), [field]: value } }))

  /** Only rows whose values differ from what the server returned, with only the changed parts. */
  const changes = useMemo(() => {
    if (!data) return { items: [] as InventoryUpdateItem[], problem: null as string | null }
    const items: InventoryUpdateItem[] = []
    for (const s of data.items) {
      const e = edits[s.variantId]
      if (!e) continue
      const onHand = Number(e.onHand)
      const alert = Number(e.lowStockThreshold)
      const mrp = Number(e.mrp)
      const price = Number(e.sellingPrice)
      const label = `${s.productName}${s.variantText ? ` (${s.variantText})` : ''}`
      if (!Number.isInteger(onHand) || onHand < 0) return { items: [], problem: `Enter a whole number of units for ${label}.` }
      if (!Number.isInteger(alert) || alert < 0) return { items: [], problem: `Enter a whole-number alert level for ${label}.` }
      if (!(mrp > 0) || !(price > 0)) return { items: [], problem: `Enter the MRP and selling price for ${label}.` }
      if (price > mrp) return { items: [], problem: `The selling price of ${label} is higher than its MRP.` }
      if (onHand < s.reserved) return { items: [], problem: `${label} has ${s.reserved} units reserved by shoppers checking out; stock cannot go below that.` }

      const stockChanged = onHand !== s.onHand || alert !== s.lowStockThreshold
      const priceChanged = mrp !== s.mrp || price !== s.sellingPrice
      if (!stockChanged && !priceChanged) continue
      items.push({
        variantId: s.variantId,
        ...(stockChanged ? { onHand, lowStockThreshold: alert } : {}),
        ...(priceChanged ? { mrp, sellingPrice: price } : {}),
      })
    }
    return { items, problem: null }
  }, [data, edits])

  const save = async () => {
    if (changes.problem || changes.items.length === 0) return
    setSaving(true)
    try {
      setSummary(await api.updateInventory(changes.items, reason, note.trim() || undefined))
      toast.success('Inventory updated', `${changes.items.length} variant${changes.items.length === 1 ? '' : 's'} saved.`)
      setNote('')
      await load()
    } catch (e) {
      toast.error('Could not save the changes', errorMessage(e, 'Please try again.'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="container-page py-8 lg:py-10">
      <SellerNav />
      {notApproved ? (
        <NotApprovedPanel />
      ) : (
        <>
          <h1 className="text-2xl font-extrabold sm:text-3xl">Inventory</h1>
          <p className="mt-1 text-sm text-slate-600">Update stock and prices for each variant. These changes go live at once and do not need approval.</p>

          {summary && (
            <div className="mt-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
              <Tile icon={<Boxes className="h-5 w-5" />} label="Variants tracked" value={summary.variantCount} />
              <Tile icon={<Boxes className="h-5 w-5" />} label="Units available" value={summary.unitsAvailable} />
              <Tile icon={<AlertTriangle className="h-5 w-5" />} label="Low stock" value={summary.lowStockCount} tone="amber" onClick={() => (setFilter('low'), setPage(1))} />
              <Tile icon={<PackageX className="h-5 w-5" />} label="Out of stock" value={summary.outOfStockCount} tone="red" onClick={() => (setFilter('out'), setPage(1))} />
            </div>
          )}

          <div className="card mt-6 flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
            <div className="relative flex-1">
              <label htmlFor="stock-search" className="sr-only">
                Search
              </label>
              <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden />
              <input id="stock-search" type="search" className="input pl-10" placeholder="Search by product name, code or SKU" value={search} onChange={(e) => setSearch(e.target.value)} />
            </div>
            <label htmlFor="stock-filter" className="sr-only">
              Stock filter
            </label>
            <select id="stock-filter" className="input sm:w-48" value={filter} onChange={(e) => (setFilter(e.target.value as typeof filter), setPage(1))}>
              <option value="">All variants</option>
              <option value="low">Low stock</option>
              <option value="out">Out of stock</option>
            </select>
          </div>

          <div className="mt-4">
            {error ? (
              <ErrorState message={error} onRetry={load} />
            ) : !data ? (
              <div className="flex justify-center py-16">
                <Spinner className="h-6 w-6" />
              </div>
            ) : data.items.length === 0 ? (
              <div className="card">
                <EmptyState
                  icon={<Boxes className="h-8 w-8" />}
                  title="Nothing to show"
                  description={filter || query ? 'No variants match this filter.' : 'Add a product to start tracking stock.'}
                  action={
                    !filter && !query ? (
                      <Link to="/seller/products/new" className="btn btn-primary">
                        Add product
                      </Link>
                    ) : undefined
                  }
                />
              </div>
            ) : (
              <div className="card overflow-x-auto">
                <table className="w-full min-w-[900px] text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 text-left text-xs font-semibold tracking-wide text-slate-500 uppercase">
                      <th className="px-4 py-3">Product</th>
                      <th className="px-2 py-3">SKU</th>
                      <th className="px-2 py-3">On hand</th>
                      <th className="px-2 py-3">Reserved</th>
                      <th className="px-2 py-3">Available</th>
                      <th className="px-2 py-3">Alert at</th>
                      <th className="px-2 py-3">MRP ₹</th>
                      <th className="px-2 py-3">Price ₹</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.items.map((s) => {
                      const v = valueOf(s)
                      const dirty = !!edits[s.variantId] && JSON.stringify(edits[s.variantId]) !== JSON.stringify(toEdit(s))
                      return (
                        <tr key={s.variantId} className={cn(dirty && 'bg-gold-50/60', !s.isActive && 'opacity-60')}>
                          <td className="px-4 py-2">
                            <div className="flex items-center gap-3">
                              <ProductImage src={s.imageUrl} alt={s.productName} className="h-10 w-10 shrink-0 rounded-md" />
                              <div className="min-w-0">
                                <Link to={`/seller/products/${s.productId}`} className="line-clamp-1 font-semibold text-navy-900 hover:underline">
                                  {s.productName}
                                </Link>
                                <p className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                                  {s.variantText ?? 'Standard'}
                                  <ProductStatusBadge status={s.productStatus} />
                                </p>
                              </div>
                            </div>
                          </td>
                          <td className="px-2 py-2 font-mono text-xs">{s.sku}</td>
                          <td className="px-2 py-2">
                            <Cell label="On hand" value={v.onHand} onChange={(x) => setField(s, 'onHand', x)} step={1} />
                          </td>
                          <td className="px-2 py-2 text-slate-500">{s.reserved}</td>
                          <td className={cn('px-2 py-2 font-semibold', s.available <= 0 ? 'text-red-600' : s.isLow ? 'text-amber-700' : 'text-navy-900')}>{s.available}</td>
                          <td className="px-2 py-2">
                            <Cell label="Low stock alert" value={v.lowStockThreshold} onChange={(x) => setField(s, 'lowStockThreshold', x)} step={1} />
                          </td>
                          <td className="px-2 py-2">
                            <Cell label="MRP" value={v.mrp} onChange={(x) => setField(s, 'mrp', x)} />
                          </td>
                          <td className="px-2 py-2">
                            <Cell label="Selling price" value={v.sellingPrice} onChange={(x) => setField(s, 'sellingPrice', x)} invalid={Number(v.sellingPrice) > Number(v.mrp)} />
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {data && data.totalPages > 1 && (
            <div className="mt-4 flex items-center justify-between text-sm text-slate-600">
              <p>
                Page {data.pageNumber} of {data.totalPages} · {data.totalCount} variants
              </p>
              <div className="flex gap-2">
                <button className="btn btn-outline px-3 py-2" disabled={page <= 1 || changes.items.length > 0} onClick={() => setPage((x) => x - 1)} aria-label="Previous page">
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button className="btn btn-outline px-3 py-2" disabled={!data.hasNextPage || changes.items.length > 0} onClick={() => setPage((x) => x + 1)} aria-label="Next page">
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}

          {(changes.items.length > 0 || changes.problem) && (
            <div className="sticky bottom-0 z-10 mt-6 -mx-4 border-t border-slate-200 bg-white/95 px-4 py-4 backdrop-blur sm:mx-0 sm:rounded-xl sm:border">
              {changes.problem && (
                <p className="mb-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">
                  {changes.problem}
                </p>
              )}
              <div className="flex flex-wrap items-center gap-3">
                <p className="text-sm font-semibold text-navy-900">
                  {changes.items.length} change{changes.items.length === 1 ? '' : 's'}
                </p>
                <label htmlFor="reason" className="sr-only">
                  Reason
                </label>
                <select id="reason" className="input w-auto py-2" value={reason} onChange={(e) => setReason(e.target.value as typeof reason)}>
                  <option value="restock">Restock</option>
                  <option value="adjustment">Adjustment (count correction, damage …)</option>
                </select>
                <label htmlFor="note" className="sr-only">
                  Note
                </label>
                <input id="note" className="input min-w-40 flex-1 py-2" maxLength={200} placeholder="Note (optional)" value={note} onChange={(e) => setNote(e.target.value)} />
                <button type="button" className="btn btn-outline" onClick={() => setEdits({})} disabled={saving}>
                  <RotateCcw className="h-4 w-4" aria-hidden /> Discard
                </button>
                <button type="button" className="btn btn-primary" onClick={() => void save()} disabled={saving || !!changes.problem || changes.items.length === 0}>
                  {saving ? <Spinner className="h-4 w-4" /> : <Save className="h-4 w-4" aria-hidden />} Save changes
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  )
}

function Tile({ icon, label, value, tone, onClick }: { icon: React.ReactNode; label: string; value: number; tone?: 'amber' | 'red'; onClick?: () => void }) {
  const colours = tone === 'amber' ? 'bg-amber-50 text-amber-700' : tone === 'red' ? 'bg-red-50 text-red-600' : 'bg-navy-50 text-navy-900'
  const body = (
    <>
      <span className={cn('flex h-10 w-10 items-center justify-center rounded-xl', colours)}>{icon}</span>
      <p className="mt-3 text-2xl font-extrabold text-navy-900">{value.toLocaleString('en-IN')}</p>
      <p className="text-sm text-slate-500">{label}</p>
    </>
  )
  return onClick ? (
    <button type="button" onClick={onClick} className="card p-5 text-left transition hover:border-slate-300 hover:shadow">
      {body}
    </button>
  ) : (
    <div className="card p-5">{body}</div>
  )
}

function Cell({ label, value, onChange, step = 0.01, invalid = false }: { label: string; value: string; onChange: (v: string) => void; step?: number; invalid?: boolean }) {
  return (
    <input
      aria-label={label}
      type="number"
      min={0}
      step={step}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className={cn('input w-24 py-1.5', invalid && 'border-red-400 ring-1 ring-red-200')}
    />
  )
}
