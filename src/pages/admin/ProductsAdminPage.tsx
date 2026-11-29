import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Ban, CheckCircle2, ChevronLeft, ChevronRight, ExternalLink, Eye, Package, RotateCcw, Search, Star, XCircle } from 'lucide-react'
import { AdminPageHeader } from '@/components/layout/AdminLayout'
import { EmptyState, ErrorState, Field, Modal, PageLoader, ProductImage, Spinner } from '@/components/ui'
import { useCatalog } from '@/context/StoreContext'
import { useToast } from '@/context/ToastContext'
import { isApiError } from '@/lib/apiError'
import type { PagedResult } from '@/lib/apiClient'
import { cn, formatDate, formatDateTime, formatPrice } from '@/lib/format'
import { adminCatalogService as api, type AdminProductAction } from '@/services/catalogService'
import { PRODUCT_STATUS_LABELS, type ProductDetail, type ProductListItem, type ProductStatus } from '@/types/catalog'

/* ======================================================================
   /admin/products: product moderation (API, needs catalog.approve)
   ====================================================================== */

/** Message for an API error; a 403 means the admin account lacks the permission. */
export const apiMessage = (e: unknown, fallback: string, permission?: string) => {
  if (isApiError(e) && e.status === 403 && permission) return `Your admin account does not have the "${permission}" permission. Ask a super admin to grant it.`
  return isApiError(e) || e instanceof Error ? e.message : fallback
}

const STATUS_STYLES: Record<ProductStatus, string> = {
  draft: 'bg-slate-100 text-slate-600 ring-slate-300',
  pending: 'bg-amber-50 text-amber-800 ring-amber-200',
  live: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  rejected: 'bg-red-50 text-red-700 ring-red-200',
  disabled: 'bg-red-50 text-red-700 ring-red-200',
  paused: 'bg-slate-100 text-slate-600 ring-slate-300',
}

export function ProductStatusBadge({ status }: { status: ProductStatus }) {
  return <span className={cn('inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap ring-1', STATUS_STYLES[status])}>{PRODUCT_STATUS_LABELS[status]}</span>
}

/** Previous / next pager under admin tables. */
export function Pager({ data, noun, onPage }: { data: PagedResult<unknown>; noun: string; onPage: (page: number) => void }) {
  if (data.totalPages <= 1) return null
  return (
    <div className="flex items-center justify-between border-t border-slate-100 px-5 py-3 text-sm">
      <span className="text-slate-500">
        Page {data.pageNumber} of {data.totalPages} · {data.totalCount} {noun}
      </span>
      <div className="flex gap-2">
        <button type="button" className="btn btn-sm btn-outline" disabled={!data.hasPreviousPage} onClick={() => onPage(data.pageNumber - 1)} aria-label="Previous page">
          <ChevronLeft className="h-4 w-4" aria-hidden />
        </button>
        <button type="button" className="btn btn-sm btn-outline" disabled={!data.hasNextPage} onClick={() => onPage(data.pageNumber + 1)} aria-label="Next page">
          <ChevronRight className="h-4 w-4" aria-hidden />
        </button>
      </div>
    </div>
  )
}

type Filter = 'all' | ProductStatus
const FILTERS: Filter[] = ['pending', 'live', 'all', 'rejected', 'disabled', 'paused', 'draft']
const PAGE_SIZE = 20
const PERMISSION = 'catalog.approve'

export default function ProductsAdminPage() {
  const { allCategories } = useCatalog()
  const [filter, setFilter] = useState<Filter>('pending')
  const [query, setQuery] = useState('')
  const [search, setSearch] = useState('')
  const [categoryId, setCategoryId] = useState<number | undefined>()
  const [page, setPage] = useState(1)
  const [data, setData] = useState<PagedResult<ProductListItem> | null>(null)
  const [counts, setCounts] = useState<Record<ProductStatus, number> | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [openId, setOpenId] = useState<number | null>(null)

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
      const [list, c] = await Promise.all([
        api.products({ status: filter === 'all' ? undefined : filter, search: search || undefined, categoryId, pageNumber: page, pageSize: PAGE_SIZE }),
        api.productCounts(),
      ])
      setData(list)
      setCounts(c)
    } catch (e) {
      setError(apiMessage(e, 'Could not load products.', PERMISSION))
    } finally {
      setLoading(false)
    }
  }, [filter, search, categoryId, page])

  useEffect(() => {
    void load()
  }, [load])

  if (error) return <ErrorState message={error} onRetry={load} />
  if (!data || !counts) return <PageLoader label="Loading products…" />

  const total = Object.values(counts).reduce((a, b) => a + b, 0)
  const leafCategories = allCategories.filter((c) => c.isLeaf)

  return (
    <>
      <AdminPageHeader
        title="Products"
        description={`${counts.live} live · ${counts.pending} waiting for approval. Sellers add and edit their own products; the VIENTo Official Store is managed by signing in as its seller.`}
        actions={
          <Link to="/products" target="_blank" className="btn btn-outline">
            <ExternalLink className="h-4 w-4" aria-hidden /> View store
          </Link>
        }
      />

      <div className="card mb-4 flex flex-col gap-3 p-4 lg:flex-row lg:items-center">
        <div className="no-scrollbar flex gap-1 overflow-x-auto" role="group" aria-label="Filter by status">
          {FILTERS.map((f) => {
            const n = f === 'all' ? total : counts[f]
            const highlight = f === 'pending' && n > 0
            return (
              <button
                key={f}
                type="button"
                onClick={() => {
                  setFilter(f)
                  setPage(1)
                }}
                aria-pressed={filter === f}
                className={cn('shrink-0 rounded-lg px-3 py-2 text-sm font-semibold transition', filter === f ? 'bg-navy-900 text-white' : 'text-slate-600 hover:bg-slate-100')}
              >
                {f === 'all' ? 'All' : f === 'pending' ? 'Waiting' : PRODUCT_STATUS_LABELS[f]}
                <span className={cn('ml-1.5 rounded-full px-1.5 py-0.5 text-[11px]', filter === f ? 'bg-white/20' : highlight ? 'bg-amber-100 text-amber-800' : 'bg-slate-100')}>{n}</span>
              </button>
            )
          })}
        </div>
        <div className="grid gap-2 sm:grid-cols-2 lg:ml-auto lg:w-[34rem]">
          <div>
            <label htmlFor="product-category" className="sr-only">
              Category
            </label>
            <select
              id="product-category"
              className="input"
              value={categoryId ?? ''}
              onChange={(e) => {
                setCategoryId(e.target.value ? Number(e.target.value) : undefined)
                setPage(1)
              }}
            >
              <option value="">All categories</option>
              {leafCategories.map((c) => (
                <option key={c.apiId} value={c.apiId}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden />
            <label htmlFor="product-search" className="sr-only">
              Search products
            </label>
            <input id="product-search" type="search" className="input pl-9" placeholder="Name, product code or SKU" value={query} onChange={(e) => setQuery(e.target.value)} />
          </div>
        </div>
      </div>

      <div className={cn('card overflow-hidden transition-opacity', loading && 'opacity-60')}>
        {data.items.length === 0 ? (
          <EmptyState
            icon={<Package className="h-8 w-8" />}
            title="No products here"
            description={filter === 'pending' ? 'Nothing is waiting for approval.' : 'Try another filter or search.'}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-left text-xs text-slate-500">
                <tr>
                  <th className="px-5 py-3 font-medium">Product</th>
                  <th className="px-5 py-3 font-medium">Seller</th>
                  <th className="px-5 py-3 font-medium">Category</th>
                  <th className="px-5 py-3 text-right font-medium">Price</th>
                  <th className="px-5 py-3 text-right font-medium">Stock</th>
                  <th className="px-5 py-3 font-medium">Status</th>
                  <th className="px-5 py-3 text-right font-medium">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.items.map((p) => (
                  <tr key={p.id} className={cn('hover:bg-slate-50/70', p.status === 'pending' && 'bg-amber-50/40')}>
                    <td className="px-5 py-3">
                      <div className="flex items-center gap-3">
                        <ProductImage src={p.imageUrl} alt="" className="h-11 w-11 shrink-0 rounded-lg" />
                        <div className="min-w-0">
                          <p className="line-clamp-1 font-semibold text-navy-900">
                            {p.name}
                            {p.isFeatured && <Star className="ml-1 inline h-3.5 w-3.5 fill-gold-400 text-gold-400" aria-label="Featured" />}
                          </p>
                          <p className="text-xs text-slate-500">
                            <span className="font-mono">{p.productCode}</span> · {p.variantCount} variant{p.variantCount === 1 ? '' : 's'}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-5 py-3 whitespace-nowrap text-navy-900">
                      {p.seller.name ?? '-'}
                      {p.seller.isOfficialStore && <span className="ml-1.5 rounded bg-navy-50 px-1.5 py-0.5 text-[10px] font-bold text-navy-700">OFFICIAL</span>}
                    </td>
                    <td className="px-5 py-3 whitespace-nowrap text-slate-600">{p.categoryName}</td>
                    <td className="px-5 py-3 text-right whitespace-nowrap tabular-nums">
                      {p.price !== undefined ? formatPrice(p.price) : '-'}
                      {p.discountPercent > 0 && <span className="block text-xs text-slate-400">{p.discountPercent}% off</span>}
                    </td>
                    <td className={cn('px-5 py-3 text-right tabular-nums', p.lowStock ? 'font-semibold text-amber-700' : 'text-slate-600')}>{p.totalStock}</td>
                    <td className="px-5 py-3 whitespace-nowrap">
                      <ProductStatusBadge status={p.status} />
                      <p className="mt-1 text-xs text-slate-400">{p.submittedAt ? `Sent ${formatDate(p.submittedAt)}` : `Created ${formatDate(p.createdAt)}`}</p>
                    </td>
                    <td className="px-5 py-3 text-right">
                      <button type="button" className={cn('btn btn-sm', p.status === 'pending' ? 'btn-primary' : 'btn-outline')} onClick={() => setOpenId(p.id)}>
                        <Eye className="h-4 w-4" aria-hidden /> {p.status === 'pending' ? 'Review' : 'View'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <Pager data={data} noun="products" onPage={setPage} />
      </div>

      {openId !== null && <ProductReviewModal id={openId} onClose={() => setOpenId(null)} onChanged={() => void load()} />}
    </>
  )
}

/* ---------------------------------------------------------------------- review modal */

const ACTIONS: Record<AdminProductAction, { label: string; icon: typeof CheckCircle2; className: string; needsReason: boolean; done: string }> = {
  reject: { label: 'Reject', icon: XCircle, className: 'btn-outline text-red-600', needsReason: true, done: 'Product rejected' },
  approve: { label: 'Approve and publish', icon: CheckCircle2, className: 'bg-emerald-600 text-white hover:bg-emerald-700', needsReason: false, done: 'Product is live' },
  disable: { label: 'Disable', icon: Ban, className: 'btn-outline text-red-600', needsReason: true, done: 'Product disabled' },
  reinstate: { label: 'Reinstate', icon: RotateCcw, className: 'bg-emerald-600 text-white hover:bg-emerald-700', needsReason: false, done: 'Product is live again' },
}

const actionsFor = (status?: ProductStatus): AdminProductAction[] =>
  status === 'pending' ? ['reject', 'approve'] : status === 'live' ? ['disable'] : status === 'disabled' ? ['reinstate'] : []

function ProductReviewModal({ id, onClose, onChanged }: { id: number; onClose: () => void; onChanged: () => void }) {
  const toast = useToast()
  const [product, setProduct] = useState<ProductDetail | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState<string | null>(null)
  const [photo, setPhoto] = useState(0)

  useEffect(() => {
    api
      .product(id)
      .then(setProduct)
      .catch((e) => setError(apiMessage(e, 'Could not load the product.', PERMISSION)))
  }, [id])

  const act = async (action: AdminProductAction) => {
    if (!product) return
    if (ACTIONS[action].needsReason && !reason.trim()) {
      setError('Enter a reason. The seller will see it.')
      document.getElementById('product-reason')?.focus()
      return
    }
    setBusy(action)
    setError(null)
    try {
      const next = await api.actOnProduct(id, action, ACTIONS[action].needsReason ? reason : undefined, product.rowVersion)
      setProduct(next)
      setReason('')
      toast.success(ACTIONS[action].done, next.name)
      onChanged()
    } catch (e) {
      setError(apiMessage(e, 'Could not update the product.', PERMISSION))
    } finally {
      setBusy(null)
    }
  }

  const toggleFeatured = async () => {
    if (!product) return
    setBusy('featured')
    setError(null)
    try {
      const next = await api.setFeatured(id, !product.isFeatured)
      setProduct(next)
      toast.success(next.isFeatured ? 'Marked as featured' : 'Removed from featured', next.name)
      onChanged()
    } catch (e) {
      setError(apiMessage(e, 'Could not change featured.', PERMISSION))
    } finally {
      setBusy(null)
    }
  }

  const available = actionsFor(product?.status)
  const needsReason = available.some((a) => ACTIONS[a].needsReason)

  const footer = product ? (
    <div className="flex w-full flex-wrap items-center justify-end gap-2">
      {product.status === 'live' && (
        <button type="button" className="btn btn-outline mr-auto" disabled={!!busy} onClick={() => void toggleFeatured()}>
          {busy === 'featured' ? <Spinner className="h-4 w-4" /> : <Star className={cn('h-4 w-4', product.isFeatured && 'fill-gold-400 text-gold-400')} aria-hidden />}
          {product.isFeatured ? 'Unfeature' : 'Feature on home page'}
        </button>
      )}
      {available.map((a) => {
        const { label, icon: Icon, className } = ACTIONS[a]
        return (
          <button key={a} type="button" className={cn('btn', className)} disabled={!!busy} onClick={() => void act(a)}>
            {busy === a ? <Spinner className="h-4 w-4" /> : <Icon className="h-4 w-4" aria-hidden />} {label}
          </button>
        )
      })}
    </div>
  ) : undefined

  const row = (label: string, value: React.ReactNode) => (
    <div className="grid grid-cols-3 gap-3 py-2 text-sm">
      <dt className="text-slate-500">{label}</dt>
      <dd className="col-span-2 font-medium break-words text-navy-900">{value ?? <span className="text-slate-400">Not provided</span>}</dd>
    </div>
  )

  const valueName = (valueId: number) => {
    for (const o of product?.options ?? []) {
      const v = o.values.find((x) => x.id === valueId)
      if (v) return v.value
    }
    return undefined
  }

  return (
    <Modal open onClose={onClose} title={product?.status === 'pending' ? 'Review product' : 'Product details'} footer={footer} size="lg">
      {!product ? (
        error ? <p className="text-sm text-red-700">{error}</p> : <PageLoader label="Loading product…" />
      ) : (
        <>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs text-slate-500">{product.breadcrumb.map((b) => b.name).join(' › ')}</p>
              <p className="text-lg font-extrabold text-navy-900">{product.name}</p>
              <p className="text-xs text-slate-500">
                <span className="font-mono">{product.productCode}</span> · by {product.seller.name}
                {product.seller.isOfficialStore && ' (official store)'}
                {product.updatedAt && ` · updated ${formatDate(product.updatedAt)}`}
              </p>
            </div>
            {product.status && <ProductStatusBadge status={product.status} />}
          </div>
          {product.reviewNote && <p className="mt-3 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">Last note to seller: {product.reviewNote}</p>}

          {product.images.length > 0 && (
            <div className="mt-4">
              <ProductImage src={product.images[photo]?.url} alt={product.name} className="aspect-[4/3] w-full rounded-xl" />
              {product.images.length > 1 && (
                <div className="mt-2 flex gap-2 overflow-x-auto">
                  {product.images.map((img, i) => (
                    <button
                      key={img.id}
                      type="button"
                      onClick={() => setPhoto(i)}
                      className={cn('shrink-0 overflow-hidden rounded-lg ring-2', i === photo ? 'ring-navy-900' : 'ring-transparent')}
                      aria-label={`Photo ${i + 1}${img.attributeValueId ? ` (${valueName(img.attributeValueId) ?? ''})` : ''}`}
                    >
                      <ProductImage src={img.url} alt="" className="h-14 w-14" />
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
          {product.images.length === 0 && <p className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">This product has no photos.</p>}
          {product.imageNote && <p className="mt-2 text-xs text-slate-500">Photo note: {product.imageNote}</p>}

          <h3 className="mt-5 text-sm font-extrabold tracking-wide text-slate-500 uppercase">Details</h3>
          <dl className="divide-y divide-slate-100">
            {row('Short description', product.shortDescription)}
            {row('Description', product.description && <span className="font-normal whitespace-pre-line">{product.description}</span>)}
            {row('Brand', product.brandName ?? 'No brand')}
            {row('HSN / GST', `${product.hsnCode ?? 'No HSN'} · ${product.gstRate}% GST`)}
            {row('Returns / COD', `${product.returnPolicyDays ? `${product.returnPolicyDays}-day returns` : 'No returns'} · ${product.isCodAllowed ? 'COD allowed' : 'No COD'}`)}
            {product.details.map((d) => row(d.name, d.values.map((v) => v.value).join(', ')))}
          </dl>

          {product.highlights.length > 0 && (
            <>
              <h3 className="mt-5 text-sm font-extrabold tracking-wide text-slate-500 uppercase">Highlights</h3>
              <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-navy-900">
                {product.highlights.map((h) => (
                  <li key={h}>{h}</li>
                ))}
              </ul>
            </>
          )}

          <h3 className="mt-5 text-sm font-extrabold tracking-wide text-slate-500 uppercase">Variants ({product.variants.length})</h3>
          <div className="mt-2 overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-left text-xs text-slate-500">
                <tr>
                  <th className="px-3 py-2 font-medium">Variant</th>
                  <th className="px-3 py-2 font-medium">SKU</th>
                  <th className="px-3 py-2 text-right font-medium">MRP</th>
                  <th className="px-3 py-2 text-right font-medium">Price</th>
                  <th className="px-3 py-2 text-right font-medium">Stock</th>
                  <th className="px-3 py-2 text-right font-medium">Weight</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {product.variants.map((v) => (
                  <tr key={v.id} className={cn(v.isActive === false && 'text-slate-400')}>
                    <td className="px-3 py-2">
                      {v.variantText ?? 'Standard'}
                      {v.isActive === false && <span className="ml-1 text-xs">(inactive)</span>}
                    </td>
                    <td className="px-3 py-2 font-mono text-xs">{v.sku}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{formatPrice(v.mrp)}</td>
                    <td className="px-3 py-2 text-right font-semibold tabular-nums">
                      {formatPrice(v.sellingPrice)}
                      {v.discountPercent > 0 && <span className="block text-xs font-normal text-slate-400">{v.discountPercent}% off</span>}
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums">
                      {v.available ?? 0}
                      {!!v.reserved && <span className="block text-xs text-slate-400">{v.reserved} reserved</span>}
                    </td>
                    <td className="px-3 py-2 text-right whitespace-nowrap text-slate-500">{v.weightGrams ? `${v.weightGrams} g` : '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {product.specs.length > 0 && (
            <>
              <h3 className="mt-5 text-sm font-extrabold tracking-wide text-slate-500 uppercase">Specifications</h3>
              <dl className="divide-y divide-slate-100">{product.specs.map((s) => row(s.label, s.value))}</dl>
            </>
          )}

          {product.history && product.history.length > 0 && (
            <>
              <h3 className="mt-5 text-sm font-extrabold tracking-wide text-slate-500 uppercase">History</h3>
              <ol className="mt-2 space-y-2 text-sm">
                {product.history.map((h, i) => (
                  <li key={i} className="flex gap-3">
                    <span className="w-36 shrink-0 text-xs text-slate-400">{formatDateTime(h.at)}</span>
                    <span className="text-navy-900">
                      {h.fromStatus && h.fromStatus !== h.toStatus ? `${PRODUCT_STATUS_LABELS[h.fromStatus]} → ` : ''}
                      {PRODUCT_STATUS_LABELS[h.toStatus]}
                      {h.reason && <span className="block text-xs text-slate-500">{h.reason}</span>}
                    </span>
                  </li>
                ))}
              </ol>
            </>
          )}

          {product.status === 'live' && (
            <p className="mt-5 text-sm">
              <Link to={`/products/${product.slug}`} target="_blank" className="inline-flex items-center gap-1 font-semibold text-navy-700 hover:underline">
                Open in store <ExternalLink className="h-3.5 w-3.5" aria-hidden />
              </Link>
            </p>
          )}

          {needsReason && (
            <div className="mt-5">
              <Field label="Reason (needed to reject or disable; the seller sees it)" htmlFor="product-reason">
                <textarea id="product-reason" className="input min-h-20" maxLength={1000} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Photos are blurry; please upload clear photos on a plain background." />
              </Field>
            </div>
          )}
          {error && <p className="mt-3 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
        </>
      )}
    </Modal>
  )
}
