import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Check, PackageSearch, Search, SlidersHorizontal, X } from 'lucide-react'
import type { FacetValue, ProductSearchParams, ProductSort } from '@/types/catalog'
import ProductCard from './ProductCard'
import InfiniteProductGrid, { PRODUCT_GRID, useProductSearch } from './InfiniteProductGrid'
import { EmptyState, ErrorState, SkeletonCard } from '@/components/ui'
import { cn, formatPrice } from '@/lib/format'
import { useLookups } from '@/context/StoreContext'

export const SORTS: Record<ProductSort, string> = {
  relevance: 'Relevance',
  newest: 'Newest first',
  price_asc: 'Price: low to high',
  price_desc: 'Price: high to low',
  discount: 'Biggest discount',
  rating: 'Top rated',
}

const DISCOUNTS = [10, 20, 30, 40, 50]

const ids = (value: string | null) =>
  (value ?? '')
    .split(',')
    .map((x) => Number(x))
    .filter((x) => Number.isInteger(x) && x > 0)

const num = (value: string | null) => (value && !Number.isNaN(Number(value)) ? Number(value) : undefined)

/**
 * Search + filters + sort + infinite grid on GET /products, with every filter kept in the URL so results can be shared
 * and the back button works. Used by the Shop page, category pages and shop (seller) pages.
 *   - `category` / `seller` fix the scope (route parameter); the shopper can narrow to a sub-category with ?sub=.
 */
export default function ProductBrowser({ category, seller, searchBox = false }: { category?: string; seller?: string; searchBox?: boolean }) {
  const [params, setParams] = useSearchParams()
  const lookups = useLookups()
  const [filtersOpen, setFiltersOpen] = useState(false)

  const q = params.get('q') ?? ''
  const sub = params.get('sub') ?? undefined
  const brands = ids(params.get('brands'))
  const values = ids(params.get('values'))
  const minPrice = num(params.get('min'))
  const maxPrice = num(params.get('max'))
  const minDiscount = num(params.get('discount'))
  const inStock = params.get('stock') === 'in'
  const rawSort = params.get('sort') as ProductSort | null
  const sort: ProductSort = rawSort && rawSort in SORTS ? rawSort : q ? 'relevance' : 'newest'

  const search: ProductSearchParams = useMemo(
    () => ({
      q: q || undefined,
      category: sub ?? category ?? params.get('category') ?? undefined,
      seller,
      brands,
      values,
      minPrice,
      maxPrice,
      minDiscount,
      inStock,
      sort,
      pageSize: 24,
    }),
    [params.toString(), category, seller],
  )
  const state = useProductSearch(search)
  const facets = state.result?.facets

  // Local text box state keeps typing responsive; the URL is updated after a short pause.
  const [text, setText] = useState(q)
  useEffect(() => setText(q), [q])

  const update = (changes: Record<string, string | null | undefined>) => {
    const next = new URLSearchParams(window.location.search)
    for (const [key, value] of Object.entries(changes)) {
      if (value === null || value === undefined || value === '') next.delete(key)
      else next.set(key, value)
    }
    setParams(next, { replace: true })
  }

  useEffect(() => {
    if (!searchBox || text === q) return
    const t = setTimeout(() => update({ q: text.trim() || null }), 300)
    return () => clearTimeout(t)
  }, [text])

  const toggleId = (key: 'brands' | 'values', list: number[], id: number) => {
    const next = list.includes(id) ? list.filter((x) => x !== id) : [...list, id]
    update({ [key]: next.length ? next.join(',') : null })
  }

  const clearAll = () => {
    const next = new URLSearchParams()
    if (params.get('category') && !category) next.set('category', params.get('category')!)
    setParams(next, { replace: true })
    setText('')
  }

  const activeChips: Array<{ label: string; onRemove: () => void }> = []
  if (q) activeChips.push({ label: `“${q}”`, onRemove: () => update({ q: null }) })
  if (sub) activeChips.push({ label: lookups.category(sub)?.name ?? 'Sub-category', onRemove: () => update({ sub: null }) })
  const facetName = (id: number) => facets?.attributes.flatMap((a) => a.values).find((v) => v.id === id)?.name
  values.forEach((id) => activeChips.push({ label: facetName(id) ?? 'Option', onRemove: () => toggleId('values', values, id) }))
  brands.forEach((id) => activeChips.push({ label: facets?.brands.find((b) => b.id === id)?.name ?? 'Brand', onRemove: () => toggleId('brands', brands, id) }))
  if (minPrice !== undefined || maxPrice !== undefined)
    activeChips.push({ label: `${minPrice !== undefined ? formatPrice(minPrice) : '₹0'} – ${maxPrice !== undefined ? formatPrice(maxPrice) : 'any'}`, onRemove: () => update({ min: null, max: null }) })
  if (minDiscount) activeChips.push({ label: `${minDiscount}% off or more`, onRemove: () => update({ discount: null }) })
  if (inStock) activeChips.push({ label: 'In stock', onRemove: () => update({ stock: null }) })

  const filters = (
    <FilterPanel
      categories={facets?.categories ?? []}
      selectedSub={sub}
      onSub={(slug) => update({ sub: slug === sub ? null : slug })}
      brands={facets?.brands ?? []}
      selectedBrands={brands}
      onBrand={(id) => toggleId('brands', brands, id)}
      attributes={facets?.attributes ?? []}
      selectedValues={values}
      onValue={(id) => toggleId('values', values, id)}
      priceRange={{ min: facets?.minPrice, max: facets?.maxPrice }}
      minPrice={minPrice}
      maxPrice={maxPrice}
      onPrice={(min, max) => update({ min: min?.toString(), max: max?.toString() })}
      minDiscount={minDiscount}
      onDiscount={(d) => update({ discount: d ? String(d) : null })}
      inStock={inStock}
      onInStock={(v) => update({ stock: v ? 'in' : null })}
      showCategories
    />
  )

  return (
    <div className="lg:grid lg:grid-cols-[16rem_1fr] lg:gap-8">
      <aside className="hidden lg:block" aria-label="Filters">
        <div className="sticky top-28 max-h-[calc(100vh-8rem)] overflow-y-auto pr-2">{filters}</div>
      </aside>

      <div className="min-w-0">
        {searchBox && (
          <div className="relative mb-4">
            <label htmlFor="product-search" className="sr-only">
              Search products
            </label>
            <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden />
            <input id="product-search" type="search" value={text} onChange={(e) => setText(e.target.value)} placeholder="Search by product, brand, colour, size or SKU" className="input pl-10" />
          </div>
        )}

        <div className="flex flex-wrap items-center gap-3 border-b border-slate-200 pb-4">
          <button type="button" className="btn btn-outline gap-2 lg:hidden" onClick={() => setFiltersOpen(true)}>
            <SlidersHorizontal className="h-4 w-4" aria-hidden /> Filters{activeChips.length > 0 && ` (${activeChips.length})`}
          </button>
          <p className="text-sm text-slate-600" aria-live="polite">
            {state.loading ? 'Loading products…' : `${state.result?.totalCount ?? 0} product${state.result?.totalCount === 1 ? '' : 's'}`}
          </p>
          <label className="ml-auto flex items-center gap-2 text-sm text-slate-600">
            <span className="hidden whitespace-nowrap sm:inline">Sort by:</span>
            <select value={sort} onChange={(e) => update({ sort: e.target.value })} className="input h-9 min-w-0 py-1 pr-8 font-medium text-navy-900 sm:min-w-[11rem]" aria-label="Sort products">
              {(Object.keys(SORTS) as ProductSort[])
                .filter((k) => k !== 'relevance' || q)
                .map((k) => (
                  <option key={k} value={k}>
                    {SORTS[k]}
                  </option>
                ))}
            </select>
          </label>
        </div>

        {activeChips.length > 0 && (
          <div className="mt-4 flex flex-wrap items-center gap-2">
            {activeChips.map((c) => (
              <button key={c.label} type="button" onClick={c.onRemove} className="inline-flex items-center gap-1 rounded-full bg-navy-50 px-3 py-1 text-xs font-semibold text-navy-800 hover:bg-navy-100">
                {c.label} <X className="h-3.5 w-3.5" aria-label="Remove filter" />
              </button>
            ))}
            <button type="button" onClick={clearAll} className="text-xs font-semibold text-slate-500 underline hover:text-navy-900">
              Clear all
            </button>
          </div>
        )}

        <div className="mt-5">
          {state.error ? (
            <ErrorState message={state.error} onRetry={state.reload} />
          ) : state.loading ? (
            <div className={PRODUCT_GRID}>
              {Array.from({ length: 8 }, (_, i) => (
                <SkeletonCard key={i} />
              ))}
            </div>
          ) : state.items.length === 0 ? (
            <div className="card">
              <EmptyState
                icon={<PackageSearch className="h-8 w-8" />}
                title={activeChips.length ? 'No products match these filters' : 'No products listed here yet'}
                description={activeChips.length ? 'Try removing a filter or searching for something else.' : 'Sellers are adding products to this section. Check back soon.'}
                action={
                  activeChips.length ? (
                    <button className="btn btn-primary" onClick={clearAll}>
                      Clear filters
                    </button>
                  ) : undefined
                }
              />
            </div>
          ) : (
            <InfiniteProductGrid state={state} render={(p) => <ProductCard key={p.id} product={p} />} className="md:grid-cols-3 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5" />
          )}
        </div>
      </div>

      {filtersOpen && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Filters">
          <div className="absolute inset-0 bg-navy-950/40" onClick={() => setFiltersOpen(false)} />
          <div className="absolute inset-y-0 left-0 flex w-[85%] max-w-sm flex-col bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <h2 className="text-lg font-bold">Filters</h2>
              <button type="button" className="rounded-lg p-2 hover:bg-slate-100" onClick={() => setFiltersOpen(false)} aria-label="Close filters">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto px-5 py-4">{filters}</div>
            <div className="border-t border-slate-200 p-4">
              <button type="button" className="btn btn-primary w-full" onClick={() => setFiltersOpen(false)}>
                Show {state.result?.totalCount ?? 0} products
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

function FilterSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="border-b border-slate-200 py-4 first:pt-0">
      <h3 className="mb-3 text-xs font-bold tracking-wider text-slate-500 uppercase">{title}</h3>
      {children}
    </section>
  )
}

function FilterPanel(props: {
  categories: FacetValue[]
  selectedSub?: string
  onSub: (slug: string) => void
  brands: FacetValue[]
  selectedBrands: number[]
  onBrand: (id: number) => void
  attributes: Array<{ attributeId: number; name: string; inputType: 'text' | 'colour'; values: FacetValue[] }>
  selectedValues: number[]
  onValue: (id: number) => void
  priceRange: { min?: number; max?: number }
  minPrice?: number
  maxPrice?: number
  onPrice: (min?: number, max?: number) => void
  minDiscount?: number
  onDiscount: (d?: number) => void
  inStock: boolean
  onInStock: (v: boolean) => void
  showCategories: boolean
}) {
  const [min, setMin] = useState(props.minPrice?.toString() ?? '')
  const [max, setMax] = useState(props.maxPrice?.toString() ?? '')
  useEffect(() => setMin(props.minPrice?.toString() ?? ''), [props.minPrice])
  useEffect(() => setMax(props.maxPrice?.toString() ?? ''), [props.maxPrice])
  const applyPrice = (e: React.FormEvent) => {
    e.preventDefault()
    props.onPrice(min ? Number(min) : undefined, max ? Number(max) : undefined)
  }

  return (
    <div className="text-sm">
      {props.showCategories && props.categories.length > 0 && (
        <FilterSection title="Category">
          <ul className="space-y-1">
            {props.categories.map((c) => (
              <li key={c.id}>
                <button
                  type="button"
                  onClick={() => c.slug && props.onSub(c.slug)}
                  className={cn('flex w-full items-center justify-between rounded-lg px-2 py-1.5 text-left hover:bg-slate-50', props.selectedSub === c.slug && 'bg-navy-50 font-semibold text-navy-900')}
                >
                  <span>{c.name}</span>
                  <span className="text-xs text-slate-400">{c.count}</span>
                </button>
              </li>
            ))}
          </ul>
        </FilterSection>
      )}

      {props.attributes.map((a) => (
        <FilterSection key={a.attributeId} title={a.name}>
          {a.inputType === 'colour' ? (
            <div className="flex flex-wrap gap-2">
              {a.values.map((v) => {
                const on = props.selectedValues.includes(v.id)
                return (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => props.onValue(v.id)}
                    aria-pressed={on}
                    title={`${v.name} (${v.count})`}
                    className={cn('flex h-8 w-8 items-center justify-center rounded-full border shadow-sm transition', on ? 'ring-2 ring-navy-900 ring-offset-2' : 'border-slate-300 hover:scale-110')}
                    style={{ backgroundColor: v.colourHex ?? '#e2e8f0' }}
                  >
                    {on && <Check className="h-4 w-4 text-white mix-blend-difference" aria-hidden />}
                    <span className="sr-only">{v.name}</span>
                  </button>
                )
              })}
            </div>
          ) : (
            <div className="flex flex-wrap gap-2">
              {a.values.map((v) => {
                const on = props.selectedValues.includes(v.id)
                return (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => props.onValue(v.id)}
                    aria-pressed={on}
                    className={cn('rounded-full border px-3 py-1 text-xs font-semibold transition', on ? 'border-navy-900 bg-navy-900 text-white' : 'border-slate-300 text-slate-700 hover:border-navy-400')}
                  >
                    {v.name} <span className={on ? 'text-white/70' : 'text-slate-400'}>{v.count}</span>
                  </button>
                )
              })}
            </div>
          )}
        </FilterSection>
      ))}

      <FilterSection title="Price">
        <form onSubmit={applyPrice} className="flex items-center gap-2">
          <input type="number" min={0} inputMode="numeric" value={min} onChange={(e) => setMin(e.target.value)} placeholder={props.priceRange.min ? `₹${Math.floor(props.priceRange.min)}` : 'Min'} className="input h-9 w-full px-2 py-1" aria-label="Minimum price" />
          <span className="text-slate-400">–</span>
          <input type="number" min={0} inputMode="numeric" value={max} onChange={(e) => setMax(e.target.value)} placeholder={props.priceRange.max ? `₹${Math.ceil(props.priceRange.max)}` : 'Max'} className="input h-9 w-full px-2 py-1" aria-label="Maximum price" />
          <button type="submit" className="btn btn-outline h-9 px-3 py-1">
            Go
          </button>
        </form>
      </FilterSection>

      {props.brands.length > 0 && (
        <FilterSection title="Brand">
          <ul className="space-y-1.5">
            {props.brands.map((b) => (
              <li key={b.id}>
                <label className="flex cursor-pointer items-center gap-2">
                  <input type="checkbox" checked={props.selectedBrands.includes(b.id)} onChange={() => props.onBrand(b.id)} className="h-4 w-4 rounded border-slate-300 accent-navy-900" />
                  <span className="flex-1">{b.name}</span>
                  <span className="text-xs text-slate-400">{b.count}</span>
                </label>
              </li>
            ))}
          </ul>
        </FilterSection>
      )}

      <FilterSection title="Discount">
        <div className="flex flex-wrap gap-2">
          {DISCOUNTS.map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => props.onDiscount(props.minDiscount === d ? undefined : d)}
              aria-pressed={props.minDiscount === d}
              className={cn('rounded-full border px-3 py-1 text-xs font-semibold', props.minDiscount === d ? 'border-navy-900 bg-navy-900 text-white' : 'border-slate-300 text-slate-700 hover:border-navy-400')}
            >
              {d}%+
            </button>
          ))}
        </div>
      </FilterSection>

      <FilterSection title="Availability">
        <label className="flex cursor-pointer items-center gap-2 font-medium text-navy-900">
          <input type="checkbox" checked={props.inStock} onChange={(e) => props.onInStock(e.target.checked)} className="h-4 w-4 rounded border-slate-300 accent-navy-900" />
          In stock only
        </label>
      </FilterSection>
    </div>
  )
}
