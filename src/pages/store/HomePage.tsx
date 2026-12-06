import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, CookingPot, Quote, Star, Store } from 'lucide-react'
import ShopCard from '@/components/product/ShopCard'
import InfiniteProductGrid, { useProductSearch } from '@/components/product/InfiniteProductGrid'
import HeroBanner from '@/components/home/HeroBanner'
import { FeatureBanner, PromiseSection, PromoBanners, SeeAllButton, SmartLink, SupportSection, TrustBar } from '@/components/home/HomeSections'
import { ContentIcon } from '@/components/content/contentIcons'
import Markdown, { safeUrl } from '@/components/content/Markdown'
import { ErrorState } from '@/components/ui'
import { useCatalog } from '@/context/StoreContext'
import { CategoryBubble } from '@/components/marketplace'
import { cn } from '@/lib/format'
import { contentService } from '@/services/contentService'
import type { Category } from '@/types'
import type { ProductSearchParams } from '@/types/catalog'
import type { HomePage as HomePageData, HomeSection, SourceRule } from '@/types/content'

/* ======================================================================
   Home page, drawn from the admin-managed sections (GET /home, /admin/home).
   ====================================================================== */

/** Homepage product rows stay short; the full range is one click away via "See all collection". */
const HOME_LIMIT = 6

const clamp = (n: number | undefined, min: number, max: number, fallback: number) =>
  typeof n === 'number' && Number.isFinite(n) ? Math.min(max, Math.max(min, Math.round(n))) : fallback

/** A section's product rule as search parameters (unknown keys are ignored). */
const toParams = (rule: SourceRule | undefined, defaults: ProductSearchParams, maxPage: number): ProductSearchParams => ({
  ...defaults,
  ...(rule?.featured !== undefined && { featured: rule.featured }),
  ...(rule?.inStock !== undefined && { inStock: rule.inStock }),
  ...(rule?.category && { category: rule.category }),
  sort: rule?.sort ?? defaults.sort,
  pageSize: clamp(rule?.pageSize ?? rule?.limit, 1, maxPage, defaults.pageSize ?? HOME_LIMIT),
})

/** The last home page, so going back to it does not flash a loader. */
let lastHome: HomePageData | null = null

function ShopCardSkeleton() {
  return (
    <div className="animate-pulse">
      <div className="aspect-square rounded-2xl bg-slate-100" />
      <div className="mt-4 h-3 w-1/3 rounded bg-slate-100" />
      <div className="mt-2 h-4 w-4/5 rounded bg-slate-100" />
      <div className="mt-3 h-5 w-1/3 rounded bg-slate-100" />
      <div className="mt-4 h-10 rounded-full bg-slate-100" />
    </div>
  )
}

function SectionHeading({ id, eyebrow, title, action }: { id?: string; eyebrow?: string; title?: string; action?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div>
        {eyebrow && <p className="eyebrow">{eyebrow}</p>}
        {title && (
          <h2 id={id} className="mt-2 text-2xl font-extrabold sm:text-3xl">
            {title}
          </h2>
        )}
      </div>
      {action}
    </div>
  )
}

/** Home rows hold 6 cards: the 5th appears from 5 columns up, the 6th only on wide monitors. */
const hideExtra = (i: number) => (i === 4 ? 'max-lg:hidden' : i >= 5 ? 'max-2xl:hidden' : undefined)

/* ---------- Colourful "shop by category" strip ---------- */
function CategoryStrip({ section, categories }: { section: HomeSection; categories: Category[] }) {
  const title = section.title ?? 'Shop from {categoryCount}+ categories'
  const at = title.indexOf('{categoryCount}')
  const headingId = `category-strip-${section.id}`
  return (
    <section className="container-page pt-10" aria-labelledby={headingId}>
      <h2 id={headingId} className="text-center text-xl font-extrabold sm:text-2xl">
        {at >= 0 ? (
          <>
            {title.slice(0, at)}
            <span className="bg-rainbow bg-clip-text text-transparent">{title.slice(at).replace('{categoryCount}', String(categories.length))}</span>
          </>
        ) : (
          title
        )}
      </h2>
      <ul className="mt-6 grid grid-cols-4 gap-x-1 gap-y-3 sm:grid-cols-6 sm:gap-4 2xl:grid-cols-12">
        {categories.map((c) => {
          const count = c.liveProductCount
          return (
            <li key={c.id} className="min-w-0">
              <Link to={`/collections/${c.id}`} className="group flex flex-col items-center gap-1.5 rounded-2xl p-1 text-center transition hover:-translate-y-1 sm:gap-2 sm:p-2">
                <span className="rounded-full p-1 ring-2 ring-transparent transition group-hover:ring-[var(--c)]" style={{ ['--c' as string]: c.color }}>
                  <CategoryBubble category={c} size="lg" />
                </span>
                <span className="text-[11px] leading-tight font-bold text-navy-900 sm:text-[13px]">{c.name}</span>
                <span className="hidden text-[11px] font-medium sm:block" style={{ color: count ? c.color : undefined }}>
                  {count ? `${count} product${count === 1 ? '' : 's'}` : <span className="text-slate-400">Coming soon</span>}
                </span>
              </Link>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

/* ---------- Category tiles ---------- */
function CategoryTiles({ section }: { section: HomeSection }) {
  const tiles = section.items.filter((i) => i.itemType === 'tile')
  if (tiles.length === 0) return null
  return (
    <section className="container-page pt-16" aria-label={section.title ?? 'Shop by category'}>
      <SectionHeading
        eyebrow={section.eyebrow}
        title={section.title}
        action={
          section.linkUrl && section.linkText ? (
            <SmartLink to={section.linkUrl} className="inline-flex items-center gap-1.5 text-sm font-semibold text-navy-700 hover:text-navy-900">
              {section.linkText} <ArrowRight className="h-4 w-4" aria-hidden />
            </SmartLink>
          ) : undefined
        }
      />
      <div className="mt-8 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        {tiles.map((t) => {
          const contain = t.variant === 'contain'
          const img = t.imageUrl ? safeUrl(t.imageUrl, 'image') : null
          return (
            <SmartLink key={t.id} to={t.linkUrl} className="group relative flex aspect-[3/4] flex-col justify-end overflow-hidden rounded-2xl bg-navy-900">
              {contain && <span className="absolute inset-0 bg-[radial-gradient(circle_at_50%_35%,#fbf7ea_0%,#ecd78f_55%,#bf9128_100%)]" aria-hidden />}
              {img && (
                <img
                  src={img}
                  alt={t.imageAlt ?? ''}
                  loading="lazy"
                  className={cn('absolute inset-0 h-full w-full transition duration-700 group-hover:scale-105', contain ? 'object-contain px-4 pb-20 drop-shadow-[0_16px_18px_rgba(7,20,49,0.35)] sm:px-5 sm:pb-24' : 'object-cover')}
                />
              )}
              <span className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/10 to-transparent" aria-hidden />
              <span className="relative block p-3 sm:p-5">
                <span className="block text-base font-extrabold text-white sm:text-lg">{t.title}</span>
                {t.ctaText && (
                  <span className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1.5 text-[11px] font-bold text-navy-900 transition group-hover:bg-gold-300 sm:mt-3 sm:px-4 sm:py-2 sm:text-xs">
                    {t.ctaText} <ArrowRight className="h-3.5 w-3.5" aria-hidden />
                  </span>
                )}
              </span>
            </SmartLink>
          )
        })}
      </div>
    </section>
  )
}

/* ---------- Short product row (e.g. trending) ---------- */
function ProductRow({ section }: { section: HomeSection }) {
  const params = useMemo(() => toParams(section.sourceRule, { featured: true, sort: 'newest', pageSize: HOME_LIMIT }, 24), [section.sourceRule])
  const search = useProductSearch(params)
  const limit = params.pageSize ?? HOME_LIMIT
  const products = search.items.slice(0, limit)
  const headingId = `product-row-${section.id}`
  if (!search.loading && products.length === 0) return null
  return (
    <section className="py-12 sm:py-16" aria-labelledby={headingId}>
      <div className="container-page">
        {section.eyebrow && <p className="eyebrow">{section.eyebrow}</p>}
        {section.title && (
          <h2 id={headingId} className="mt-2 text-2xl font-extrabold sm:text-3xl">
            {section.title}
          </h2>
        )}
        <div className="mt-8 grid grid-cols-2 gap-x-3 gap-y-8 sm:gap-x-5 md:grid-cols-4 lg:grid-cols-5 2xl:grid-cols-6">
          {search.loading
            ? Array.from({ length: Math.min(limit, HOME_LIMIT) }, (_, i) => (
                <div key={i} className={hideExtra(i)}>
                  <ShopCardSkeleton />
                </div>
              ))
            : products.map((p, i) => <ShopCard key={p.id} product={p} className={hideExtra(i)} />)}
        </div>
        {section.linkUrl && <SeeAllButton to={section.linkUrl} label={section.linkText || undefined} />}
      </div>
    </section>
  )
}

/* ---------- "Products for you": endless feed that loads more on scroll ---------- */
function ProductFeed({ section }: { section: HomeSection }) {
  const params = useMemo(() => toParams(section.sourceRule, { sort: 'newest', pageSize: 24 }, 48), [section.sourceRule])
  const feed = useProductSearch(params)
  const headingId = `feed-${section.id}`
  return (
    <section className="container-page py-12 sm:py-16" aria-labelledby={headingId}>
      {section.title && (
        <h2 id={headingId} className="text-2xl font-extrabold sm:text-3xl">
          {section.title}
        </h2>
      )}
      {section.subtitle && <p className="mt-1 text-sm text-slate-500">{section.subtitle}</p>}
      <div className="mt-8">
        {feed.loading ? (
          <div className="grid grid-cols-2 gap-x-3 gap-y-8 sm:gap-x-5 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6">
            {Array.from({ length: 12 }, (_, i) => (
              <ShopCardSkeleton key={i} />
            ))}
          </div>
        ) : (
          <InfiniteProductGrid state={feed} className="gap-x-3 gap-y-8 sm:gap-x-5" skeleton={<ShopCardSkeleton />} render={(p) => <ShopCard key={p.id} product={p} />} />
        )}
      </div>
    </section>
  )
}

/* ---------- Tabbed best sellers ---------- */
function BestsellerTabs({ section, categories }: { section: HomeSection; categories: Category[] }) {
  const limit = clamp(section.sourceRule?.limit, 1, 24, HOME_LIMIT)
  const tabs: Array<{ id: string; label: string }> = [
    { id: 'best', label: 'Best Deals' },
    // Only categories that have live products get a tab, so a tab is never empty.
    ...categories.filter((c) => c.liveProductCount > 0).map((c) => ({ id: c.id, label: c.name })),
    { id: 'new', label: 'New Arrivals' },
  ]
  const [active, setActive] = useState('best')
  const params = useMemo<ProductSearchParams>(
    () => (active === 'best' ? { sort: 'discount', inStock: true, pageSize: limit } : active === 'new' ? { sort: 'newest', pageSize: limit } : { category: active, sort: 'discount', pageSize: limit }),
    [active, limit],
  )
  const search = useProductSearch(params)
  const list = search.items.slice(0, limit)
  const viewAll = active === 'best' || active === 'new' ? '/products' : `/collections/${active}`
  const headingId = `bestsellers-${section.id}`
  const panelId = `bestsellers-panel-${section.id}`

  return (
    <section className="bg-slate-50 py-16" aria-labelledby={headingId}>
      <div className="container-page">
        <div className="text-center">
          <div className="flex items-center justify-center gap-0.5 text-gold-400" aria-hidden>
            {Array.from({ length: 5 }, (_, i) => (
              <Star key={i} className="h-4 w-4 fill-current" />
            ))}
          </div>
          <h2 id={headingId} className="mt-3 text-2xl font-extrabold sm:text-3xl">
            {section.title}
          </h2>
          {section.subtitle && <p className="mt-2 text-sm text-slate-500">{section.subtitle}</p>}
        </div>

        <div role="tablist" aria-label="Product collections" className="mt-8 flex flex-wrap justify-center gap-2">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              id={`tab-${section.id}-${t.id}`}
              aria-selected={active === t.id}
              aria-controls={panelId}
              onClick={() => setActive(t.id)}
              className={cn(
                'rounded-full border px-3.5 py-1.5 text-xs font-semibold transition sm:px-5 sm:py-2 sm:text-sm',
                active === t.id ? 'border-navy-900 bg-navy-900 text-white' : 'border-slate-300 bg-white text-navy-900 hover:border-navy-900',
              )}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div id={panelId} role="tabpanel" aria-labelledby={`tab-${section.id}-${active}`} className="mt-10">
          {search.loading ? (
            <div className="grid grid-cols-2 gap-x-3 gap-y-8 sm:gap-x-6 md:grid-cols-4 lg:grid-cols-5 2xl:grid-cols-6">
              {Array.from({ length: Math.min(limit, HOME_LIMIT) }, (_, i) => (
                <div key={i} className={hideExtra(i)}>
                  <ShopCardSkeleton />
                </div>
              ))}
            </div>
          ) : list.length ? (
            <div className="grid grid-cols-2 gap-x-3 gap-y-8 sm:gap-x-6 md:grid-cols-4 lg:grid-cols-5 2xl:grid-cols-6">
              {list.map((p, i) => (
                <ShopCard key={p.id} product={p} className={hideExtra(i)} />
              ))}
            </div>
          ) : (
            <div className="mx-auto flex max-w-md flex-col items-center gap-3 rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center">
              <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-navy-900 text-gold-300">
                <CookingPot className="h-7 w-7" aria-hidden />
              </span>
              <h3 className="text-lg font-bold">Coming soon</h3>
              <p className="text-sm text-slate-500">We are curating this range. Check back soon, or tell us what you are looking for.</p>
              <Link to="/contact" className="btn btn-primary btn-sm mt-2 rounded-full">
                Contact us
              </Link>
            </div>
          )}
        </div>

        {list.length > 0 && <SeeAllButton to={viewAll} />}
      </div>
    </section>
  )
}

/* ---------- "Sell on VIENTo" call-to-action ---------- */
function SellerCta({ section, sellerCount }: { section: HomeSection; sellerCount: number }) {
  const perks = section.items.filter((i) => i.itemType === 'perk')
  const sentence = sellerCount > 0 ? `${sellerCount} seller${sellerCount === 1 ? ' is' : 's are'} already selling.` : ''
  const subtitle = (section.subtitle ?? '').replace('{sellerCount}', sentence).trim()
  const headingId = `seller-cta-${section.id}`
  return (
    <section className="container-page py-12" aria-labelledby={headingId}>
      <div className="bg-rainbow relative overflow-hidden rounded-[2rem] px-7 py-10 text-white sm:px-12 lg:py-14">
        <div className="absolute -top-24 -right-24 h-72 w-72 rounded-full bg-white/10" aria-hidden />
        <div className="absolute -bottom-32 left-1/3 h-72 w-72 rounded-full bg-white/10" aria-hidden />
        <div className="relative grid items-center gap-10 lg:grid-cols-2">
          <div>
            {section.eyebrow && (
              <p className="inline-flex items-center gap-2 rounded-full bg-white/20 px-3 py-1 text-xs font-bold tracking-wider uppercase">
                <Store className="h-3.5 w-3.5" aria-hidden /> {section.eyebrow}
              </p>
            )}
            <h2 id={headingId} className="mt-4 text-3xl leading-tight font-extrabold text-white sm:text-4xl">
              {section.title}
            </h2>
            {subtitle && <p className="mt-3 max-w-md text-white/85">{subtitle}</p>}
            {section.linkUrl && section.linkText && (
              <SmartLink to={section.linkUrl} className="btn btn-lg mt-7 rounded-full bg-white font-bold text-navy-900 hover:bg-white/90">
                {section.linkText} <ArrowRight className="h-4 w-4" aria-hidden />
              </SmartLink>
            )}
          </div>
          {perks.length > 0 && (
            <ul className="grid gap-3 sm:grid-cols-2">
              {perks.map((p) => (
                <li key={p.id} className="rounded-2xl bg-white/15 p-5 backdrop-blur">
                  <ContentIcon name={p.iconKey} className="h-6 w-6" />
                  <h3 className="mt-3 font-bold text-white">{p.title}</h3>
                  {p.subtitle && <p className="mt-1 text-sm text-white/80">{p.subtitle}</p>}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </section>
  )
}

/* ---------- Testimonials ---------- */
function Testimonials({ section }: { section: HomeSection }) {
  const items = section.items.filter((i) => i.itemType === 'testimonial')
  const demo = section.sourceRule?.demo === true
  const headingId = `testimonials-${section.id}`
  if (items.length === 0) return null
  return (
    <section className="container-page py-20" aria-labelledby={headingId}>
      <div className="mx-auto max-w-2xl text-center">
        {section.eyebrow && <p className="eyebrow">{section.eyebrow}</p>}
        <h2 id={headingId} className="mt-2 text-2xl font-extrabold sm:text-3xl">
          {section.title}
        </h2>
        {section.subtitle && (
          <p className="mt-3 text-sm text-slate-500">
            {demo && <span className="demo-badge mr-1.5">Demo content</span>} {section.subtitle}
          </p>
        )}
      </div>
      <div className="mt-12 grid gap-6 md:grid-cols-3">
        {items.map((t) => (
          <figure key={t.id} className="rounded-2xl bg-slate-50 p-8">
            <div className="flex items-center justify-between">
              <div className="flex gap-0.5 text-gold-400" aria-label="5 out of 5 stars">
                {Array.from({ length: 5 }, (_, i) => (
                  <Star key={i} className="h-4 w-4 fill-current" aria-hidden />
                ))}
              </div>
              <Quote className="h-7 w-7 text-gold-200" aria-hidden />
            </div>
            <blockquote className="mt-5 leading-relaxed text-slate-700">“{t.body}”</blockquote>
            <figcaption className="mt-6 flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-navy-900 text-sm font-bold text-gold-300">{(t.title ?? '?')[0]}</span>
              <span>
                <span className="block text-sm font-bold text-navy-900">{t.title}</span>
                <span className="block text-xs text-slate-500">
                  {t.subtitle}
                  {demo && ' · Sample review'}
                </span>
              </span>
            </figcaption>
          </figure>
        ))}
      </div>
    </section>
  )
}

/* ---------- Free text block ---------- */
function RichText({ section }: { section: HomeSection }) {
  if (!section.body && !section.title) return null
  return (
    <section className="container-page py-12" aria-label={section.title ?? undefined}>
      <div className="mx-auto max-w-3xl">
        <SectionHeading eyebrow={section.eyebrow} title={section.title} />
        <Markdown source={section.body} className="mt-4" />
        {section.linkUrl && section.linkText && <SeeAllButton to={section.linkUrl} label={section.linkText} />}
      </div>
    </section>
  )
}

/* ---------- One section ---------- */
const PRODUCT_TYPES = new Set(['product_row', 'product_tabs', 'product_feed'])

function Section({ section, categories, sellerCount, maxDiscount }: { section: HomeSection; categories: Category[]; sellerCount: number; maxDiscount: number }) {
  const banners = section.banners ?? []
  switch (section.type) {
    case 'hero':
      return banners[0] ? <HeroBanner banner={banners[0]} scene={section.items.filter((i) => i.itemType === 'scene')} maxDiscount={maxDiscount} /> : null
    case 'category_strip':
      return categories.length ? <CategoryStrip section={section} categories={categories} /> : null
    case 'category_tiles':
      return <CategoryTiles section={section} />
    case 'product_row':
      return <ProductRow section={section} />
    case 'banner_pair':
      return banners.length ? (
        <>
          <PromoBanners banners={banners} />
          <div className="h-12" aria-hidden />
        </>
      ) : null
    case 'product_tabs':
      return <BestsellerTabs section={section} categories={categories} />
    case 'feature_banner':
      return banners[0] ? <FeatureBanner section={section} banner={banners[0]} /> : null
    case 'product_feed':
      return <ProductFeed section={section} />
    case 'seller_cta':
      return <SellerCta section={section} sellerCount={sellerCount} />
    case 'testimonials':
      return <Testimonials section={section} />
    case 'promise':
      return <PromiseSection section={section} />
    case 'support':
      return <SupportSection section={section} />
    case 'trust_bar':
      return <TrustBar section={section} />
    case 'rich_text':
      return <RichText section={section} />
    default:
      return null
  }
}

/** Shown when the home page content cannot be loaded: the store stays usable. */
const FALLBACK: HomeSection[] = [
  { id: -1, type: 'category_strip', title: 'Shop from {categoryCount}+ categories', sortOrder: 1, items: [] },
  { id: -2, type: 'product_feed', title: 'Products for you', subtitle: 'Everything on VIENTo. Keep scrolling to see more.', sourceRule: { sort: 'newest', pageSize: 24 }, sortOrder: 2, items: [] },
]

function HomeSkeleton() {
  return (
    <div className="container-page animate-pulse pt-6" aria-busy="true" aria-label="Loading the home page">
      <div className="h-[420px] rounded-[2rem] bg-slate-100 lg:h-[540px]" />
      <div className="mt-10 grid grid-cols-4 gap-4 sm:grid-cols-6 2xl:grid-cols-12">
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className="mx-auto h-20 w-20 rounded-full bg-slate-100" />
        ))}
      </div>
      <div className="mt-12 grid grid-cols-2 gap-5 md:grid-cols-4 lg:grid-cols-5">
        {Array.from({ length: 5 }, (_, i) => (
          <div key={i} className={hideExtra(i)}>
            <ShopCardSkeleton />
          </div>
        ))}
      </div>
    </div>
  )
}

/* ---------- Page ---------- */
export default function HomePage() {
  const { categories, shops, error: catalogError, reload } = useCatalog()
  const [home, setHome] = useState<HomePageData | null>(lastHome)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback((signal?: AbortSignal) => {
    setError(null)
    contentService
      .home(signal)
      .then((h) => {
        lastHome = h
        setHome(h)
      })
      .catch((e: unknown) => {
        if (signal?.aborted) return
        setError(e instanceof Error ? e.message : 'The home page could not be loaded.')
      })
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    load(controller.signal)
    return () => controller.abort()
  }, [load])

  const sections = home?.sections ?? (error ? FALLBACK : null)
  const wantsDiscount = !!sections?.some((s) => s.type === 'hero' && s.sourceRule?.showMaxDiscount)
  const deals = useProductSearch({ sort: 'discount', pageSize: 1 }, wantsDiscount)
  const maxDiscount = deals.items[0]?.discountPercent ?? 0

  if (!sections) return <HomeSkeleton />

  // When the catalogue itself is down, show one error in place of the first product block and skip the others.
  const firstProduct = sections.findIndex((s) => PRODUCT_TYPES.has(s.type))

  return (
    <>
      {error && !home && (
        <div className="container-page pt-6">
          <ErrorState message={error} onRetry={() => load()} />
        </div>
      )}
      {sections.map((s, i) => {
        if (catalogError && PRODUCT_TYPES.has(s.type)) {
          return i === firstProduct ? (
            <div key={s.id} className="container-page py-16">
              <ErrorState message={catalogError} onRetry={reload} />
            </div>
          ) : null
        }
        return <Section key={s.id} section={s} categories={categories} sellerCount={shops.length} maxDiscount={maxDiscount} />
      })}
    </>
  )
}
