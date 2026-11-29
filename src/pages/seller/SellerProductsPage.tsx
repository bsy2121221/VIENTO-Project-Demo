import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { AlertTriangle, ChevronLeft, ChevronRight, Package, Pause, Pencil, Play, Plus, Search, Send, Trash2, Undo2 } from 'lucide-react'
import SellerNav, { NotApprovedPanel, ProductStatusBadge, errorMessage, isNotApproved } from '@/components/seller/SellerNav'
import { ConfirmDialog, EmptyState, ErrorState, ProductImage, Spinner } from '@/components/ui'
import { useToast } from '@/context/ToastContext'
import { cn, formatDate, formatPrice } from '@/lib/format'
import type { PagedResult } from '@/lib/apiClient'
import { sellerCatalogService as api } from '@/services/catalogService'
import { PRODUCT_STATUSES, PRODUCT_STATUS_LABELS, type ProductListItem, type ProductStatus } from '@/types/catalog'

/* ======================================================================
   /seller/products: the approved seller's own products
   ====================================================================== */

type Action = 'submit' | 'pause' | 'resume' | 'withdraw'

const PAGE_SIZE = 20

export default function SellerProductsPage() {
  const toast = useToast()
  const [status, setStatus] = useState<ProductStatus | undefined>()
  const [search, setSearch] = useState('')
  const [query, setQuery] = useState('')
  const [lowStock, setLowStock] = useState(false)
  const [page, setPage] = useState(1)
  const [data, setData] = useState<PagedResult<ProductListItem> | null>(null)
  const [counts, setCounts] = useState<Partial<Record<ProductStatus, number>>>({})
  const [error, setError] = useState<string | null>(null)
  const [notApproved, setNotApproved] = useState(false)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState<number | null>(null)
  const [toDelete, setToDelete] = useState<ProductListItem | null>(null)

  // Debounce the search box.
  useEffect(() => {
    const t = setTimeout(() => {
      setQuery(search.trim())
      setPage(1)
    }, 300)
    return () => clearTimeout(t)
  }, [search])

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const [list, c] = await Promise.all([
        api.list({ status, search: query || undefined, lowStock: lowStock || undefined, pageNumber: page, pageSize: PAGE_SIZE }),
        api.counts(),
      ])
      setData(list)
      setCounts(c)
    } catch (e) {
      if (isNotApproved(e)) setNotApproved(true)
      else setError(errorMessage(e, 'Could not load your products.'))
    } finally {
      setLoading(false)
    }
  }, [status, query, lowStock, page])

  useEffect(() => {
    void load()
  }, [load])

  const act = async (p: ProductListItem, action: Action) => {
    setBusy(p.id)
    try {
      const updated = await api[action](p.id)
      const done: Record<Action, string> = {
        submit: updated.status === 'live' ? 'Product is live' : 'Sent for approval',
        pause: 'Product paused',
        resume: 'Product is live again',
        withdraw: 'Moved back to draft',
      }
      toast.success(done[action], p.name)
      await load()
    } catch (e) {
      toast.error('Could not update the product', errorMessage(e, 'Please try again.'))
    } finally {
      setBusy(null)
    }
  }

  const remove = async () => {
    if (!toDelete) return
    setBusy(toDelete.id)
    try {
      await api.remove(toDelete.id)
      toast.success('Product deleted', toDelete.name)
      setToDelete(null)
      await load()
    } catch (e) {
      toast.error('Could not delete the product', errorMessage(e, 'Please try again.'))
    } finally {
      setBusy(null)
    }
  }

  const total = Object.values(counts).reduce((a, b) => a + (b ?? 0), 0)

  return (
    <div className="container-page py-8 lg:py-10">
      <SellerNav />
      {notApproved ? (
        <NotApprovedPanel />
      ) : (
        <>
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h1 className="text-2xl font-extrabold sm:text-3xl">My products</h1>
              <p className="mt-1 text-sm text-slate-600">Create products as drafts, add photos, then send them for approval. Live products appear in the store.</p>
            </div>
            <Link to="/seller/products/new" className="btn btn-primary">
              <Plus className="h-4 w-4" aria-hidden /> Add product
            </Link>
          </div>

          {/* Status tabs */}
          <div className="no-scrollbar mt-6 flex gap-2 overflow-x-auto" role="tablist" aria-label="Filter by status">
            <StatusTab label="All" count={total} active={!status} onClick={() => (setStatus(undefined), setPage(1))} />
            {PRODUCT_STATUSES.map((s) => (
              <StatusTab key={s} label={PRODUCT_STATUS_LABELS[s]} count={counts[s] ?? 0} active={status === s} onClick={() => (setStatus(s), setPage(1))} />
            ))}
          </div>

          <div className="card mt-4 flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
            <div className="relative flex-1">
              <label htmlFor="product-search" className="sr-only">
                Search products
              </label>
              <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden />
              <input id="product-search" type="search" className="input pl-10" placeholder="Search by name, product code or SKU" value={search} onChange={(e) => setSearch(e.target.value)} />
            </div>
            <label className="inline-flex cursor-pointer items-center gap-2 text-sm font-medium whitespace-nowrap">
              <input type="checkbox" className="h-4 w-4 rounded border-slate-300 accent-navy-900" checked={lowStock} onChange={(e) => (setLowStock(e.target.checked), setPage(1))} />
              Low stock only
            </label>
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
                  icon={<Package className="h-8 w-8" />}
                  title={total === 0 ? 'No products yet' : 'No products match'}
                  description={total === 0 ? 'Add your first product with its variants, prices and stock.' : 'Try another status or search.'}
                  action={
                    total === 0 ? (
                      <Link to="/seller/products/new" className="btn btn-primary">
                        <Plus className="h-4 w-4" aria-hidden /> Add product
                      </Link>
                    ) : undefined
                  }
                />
              </div>
            ) : (
              <div className={cn('card divide-y divide-slate-100', loading && 'opacity-60')}>
                {data.items.map((p) => (
                  <ProductRow key={p.id} p={p} busy={busy === p.id} onAct={(a) => void act(p, a)} onDelete={() => setToDelete(p)} />
                ))}
              </div>
            )}
          </div>

          {data && data.totalPages > 1 && (
            <div className="mt-4 flex items-center justify-between text-sm text-slate-600">
              <p>
                Page {data.pageNumber} of {data.totalPages} · {data.totalCount} products
              </p>
              <div className="flex gap-2">
                <button className="btn btn-outline px-3 py-2" disabled={page <= 1} onClick={() => setPage((x) => x - 1)} aria-label="Previous page">
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button className="btn btn-outline px-3 py-2" disabled={!data.hasNextPage} onClick={() => setPage((x) => x + 1)} aria-label="Next page">
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}
        </>
      )}

      <ConfirmDialog
        open={!!toDelete}
        title="Delete product?"
        message={
          <>
            <strong>{toDelete?.name}</strong> will be removed from your products. This cannot be undone.
          </>
        }
        confirmLabel="Delete"
        danger
        busy={busy === toDelete?.id}
        onConfirm={() => void remove()}
        onCancel={() => setToDelete(null)}
      />
    </div>
  )
}

function StatusTab({ label, count, active, onClick }: { label: string; count: number; active: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      onClick={onClick}
      className={cn('inline-flex shrink-0 items-center gap-2 rounded-full border px-4 py-1.5 text-sm font-semibold transition', active ? 'border-navy-900 bg-navy-900 text-white' : 'border-slate-300 bg-white text-slate-700 hover:border-navy-400')}
    >
      {label}
      <span className={cn('rounded-full px-1.5 text-xs', active ? 'bg-white/20' : 'bg-slate-100 text-slate-600')}>{count}</span>
    </button>
  )
}

function ProductRow({ p, busy, onAct, onDelete }: { p: ProductListItem; busy: boolean; onAct: (a: Action) => void; onDelete: () => void }) {
  return (
    <div className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center">
      <Link to={`/seller/products/${p.id}`} className="shrink-0">
        <ProductImage src={p.imageUrl} alt={p.name} className="h-16 w-16 rounded-lg" />
      </Link>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <Link to={`/seller/products/${p.id}`} className="font-bold text-navy-900 hover:underline">
            {p.name}
          </Link>
          <ProductStatusBadge status={p.status} />
          {p.lowStock && (
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-800">
              <AlertTriangle className="h-3 w-3" aria-hidden /> Low stock
            </span>
          )}
        </div>
        <p className="mt-1 text-xs text-slate-500">
          <span className="font-mono">{p.productCode}</span> · {p.categoryName}
          {p.brandName ? ` · ${p.brandName}` : ''} · {p.variantCount} variant{p.variantCount === 1 ? '' : 's'} · Updated {formatDate(p.updatedAt ?? p.createdAt)}
        </p>
        {(p.status === 'rejected' || p.status === 'disabled') && p.reviewNote && (
          <p className="mt-2 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">
            <strong>Reason:</strong> {p.reviewNote}
          </p>
        )}
      </div>
      <div className="flex shrink-0 items-center gap-6 text-sm">
        <div className="text-right">
          <p className="font-bold text-navy-900">{p.price != null ? formatPrice(p.price) : '—'}</p>
          {p.mrp != null && p.price != null && p.mrp > p.price && <p className="text-xs text-slate-400 line-through">{formatPrice(p.mrp)}</p>}
        </div>
        <div className="w-16 text-right">
          <p className={cn('font-bold', p.totalStock <= 0 ? 'text-red-600' : 'text-navy-900')}>{p.totalStock}</p>
          <p className="text-xs text-slate-500">in stock</p>
        </div>
      </div>
      <div className="flex shrink-0 flex-wrap gap-2">
        {busy ? (
          <Spinner className="h-5 w-5" />
        ) : (
          <>
            <Link to={`/seller/products/${p.id}`} className="btn btn-outline px-3 py-2" title="Edit">
              <Pencil className="h-4 w-4" aria-hidden /> <span className="sr-only sm:not-sr-only">Edit</span>
            </Link>
            {(p.status === 'draft' || p.status === 'rejected') && (
              <button className="btn btn-primary px-3 py-2" onClick={() => onAct('submit')}>
                <Send className="h-4 w-4" aria-hidden /> Submit
              </button>
            )}
            {p.status === 'live' && (
              <button className="btn btn-outline px-3 py-2" onClick={() => onAct('pause')}>
                <Pause className="h-4 w-4" aria-hidden /> Pause
              </button>
            )}
            {p.status === 'paused' && p.approvedAt && (
              <button className="btn btn-outline px-3 py-2" onClick={() => onAct('resume')}>
                <Play className="h-4 w-4" aria-hidden /> Resume
              </button>
            )}
            {p.status === 'pending' && (
              <button className="btn btn-outline px-3 py-2" onClick={() => onAct('withdraw')}>
                <Undo2 className="h-4 w-4" aria-hidden /> Withdraw
              </button>
            )}
            {p.status !== 'live' && (
              <button className="btn btn-outline px-3 py-2 text-red-600" onClick={onDelete} aria-label={`Delete ${p.name}`}>
                <Trash2 className="h-4 w-4" aria-hidden />
              </button>
            )}
          </>
        )}
      </div>
    </div>
  )
}
