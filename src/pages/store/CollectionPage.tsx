import { Link, Navigate, useParams } from 'react-router-dom'
import ProductBrowser from '@/components/product/ProductBrowser'
import { Breadcrumbs, PageLoader } from '@/components/ui'
import { useCatalog, useLookups } from '@/context/StoreContext'
import { CategoryBubble, tint } from '@/components/marketplace'
import { useSeo } from '@/lib/seo'

/** /collections/:slug: one category (any level) with its sub-categories, filters and an infinite product grid. */
export default function CollectionPage() {
  const { slug } = useParams<{ slug: string }>()
  const { loading } = useCatalog()
  const lookups = useLookups()
  const category = lookups.category(slug)
  const root = lookups.rootCategory(slug)
  useSeo(
    category
      ? {
          title: category.name,
          description: category.description || `Shop ${category.name} online at Vientobazar, from VIENTo and trusted sellers across India.`,
          canonicalPath: `/collections/${category.id}`,
        }
      : null,
  )

  // Categories load asynchronously; only redirect once we know the slug is unknown or hidden.
  if (loading && !category) return <PageLoader label="Loading…" />
  if (!category || !root) return <Navigate to="/products" replace />

  const path: Array<{ label: string; to?: string }> = []
  for (let c = lookups.category(category.parentId); c; c = lookups.category(c.parentId)) path.unshift({ label: c.name, to: `/collections/${c.id}` })
  const children = lookups.children(category.id).filter((c) => c.liveProductCount > 0)

  return (
    <div className="bg-white">
      <div className="border-b border-slate-200" style={{ background: `linear-gradient(120deg, ${tint(root.color, 0.14)} 0%, ${tint(root.color, 0.03)} 60%, #fff 100%)` }}>
        <div className="container-page py-8">
          <Breadcrumbs items={[{ label: 'Home', to: '/' }, { label: 'Shop', to: '/products' }, ...path, { label: category.name }]} />
          <div className="mt-4 flex items-center gap-4">
            <CategoryBubble category={{ icon: category.icon, color: root.color }} size="lg" />
            <div>
              <h1 className="text-3xl font-extrabold sm:text-4xl">{category.name}</h1>
              {category.description && <p className="mt-2 max-w-2xl text-slate-600">{category.description}</p>}
            </div>
          </div>
          {children.length > 0 && (
            <div className="no-scrollbar mt-5 flex gap-2 overflow-x-auto">
              {children.map((c) => (
                <Link
                  key={c.id}
                  to={`/collections/${c.id}`}
                  className="shrink-0 rounded-full border bg-white px-4 py-1.5 text-sm font-semibold transition hover:shadow-sm"
                  style={{ borderColor: tint(root.color, 0.35), color: root.color }}
                >
                  {c.name} <span className="text-xs opacity-60">{c.liveProductCount}</span>
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="container-page py-6">
        <ProductBrowser key={category.id} category={category.id} />
      </div>
    </div>
  )
}
