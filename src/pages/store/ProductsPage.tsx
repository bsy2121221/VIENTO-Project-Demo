import { useSearchParams } from 'react-router-dom'
import ProductBrowser from '@/components/product/ProductBrowser'
import { Breadcrumbs } from '@/components/ui'
import { CategoryChip } from '@/components/marketplace'
import { useCatalog, useLookups } from '@/context/StoreContext'
import { cn } from '@/lib/format'
import { useSeo } from '@/lib/seo'

/** /products: search across the whole marketplace (?q=, ?category=, filters in the URL). */
export default function ProductsPage() {
  const { categories } = useCatalog()
  const lookups = useLookups()
  const [params, setParams] = useSearchParams()
  const q = params.get('q') ?? ''
  const category = params.get('category') ?? ''
  const active = lookups.category(category)
  // Search results stay out of Google (thin, endless URLs); a category filter points at its collection page.
  useSeo(
    q
      ? { title: `Search: ${q}`, noindex: true }
      : active
        ? { title: active.name, description: active.description || `Shop ${active.name} online at Vientobazar.`, canonicalPath: `/collections/${active.id}` }
        : { title: 'Shop all products', description: 'Browse home, kitchen, fashion, tools and more from VIENTo and trusted sellers across India.', canonicalPath: '/products' },
  )

  const pickCategory = (slug: string | null) => {
    const next = new URLSearchParams()
    if (q) next.set('q', q)
    if (slug) next.set('category', slug)
    setParams(next, { replace: true })
  }

  return (
    <div className="bg-slate-50/60">
      <div className="border-b border-slate-200 bg-white">
        <div className="container-page py-8">
          <Breadcrumbs items={[{ label: 'Home', to: '/' }, { label: 'Shop' }]} />
          <h1 className="mt-4 text-3xl font-extrabold sm:text-4xl">{q ? `Results for “${q}”` : (active?.name ?? 'All products')}</h1>
          <p className="mt-2 max-w-2xl text-slate-600">{active?.description || 'Shop every category from every seller on VIENTo.'}</p>
          <div className="no-scrollbar mt-5 flex gap-2 overflow-x-auto" role="group" aria-label="Quick category filter">
            <button
              type="button"
              onClick={() => pickCategory(null)}
              aria-pressed={!category}
              className={cn('shrink-0 rounded-full border px-4 py-1.5 text-sm font-semibold transition', !category ? 'border-navy-900 bg-navy-900 text-white' : 'border-slate-300 bg-white text-slate-700 hover:border-navy-400')}
            >
              All
            </button>
            {categories
              .filter((c) => c.liveProductCount > 0)
              .map((c) => (
                <CategoryChip key={c.id} category={c} active={category === c.id} onClick={() => pickCategory(c.id)} />
              ))}
          </div>
        </div>
      </div>
      <div className="container-page py-8">
        <ProductBrowser searchBox />
      </div>
    </div>
  )
}
