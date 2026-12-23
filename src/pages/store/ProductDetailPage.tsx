import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { SITE_NAME, absoluteUrl, breadcrumbJsonLd, useSeo } from '@/lib/seo'
import { BadgeCheck, CheckCircle2, ChevronRight, Info, PackageX, RotateCcw, ShoppingCart, Store, Truck, Wallet, Zap } from 'lucide-react'
import type { ProductCardItem, ProductDetail, ProductVariant } from '@/types/catalog'
import ProductCard, { useAddToCart } from '@/components/product/ProductCard'
import { Breadcrumbs, EmptyState, ErrorState, PageLoader, ProductImage, QuantitySelector } from '@/components/ui'
import { useLookups } from '@/context/StoreContext'
import { useCart } from '@/context/CartContext'
import { CategoryLabel, SellerAvatar } from '@/components/marketplace'
import { catalogService } from '@/services/catalogService'
import { ApiError } from '@/lib/apiError'
import { cn, formatPrice } from '@/lib/format'
import { WishlistButton } from '@/context/WishlistContext'
import { DeliveryCheck } from '@/components/product/DeliveryCheck'
import { hasRole, useSession } from '@/lib/tokenStore'
import { wishlistService } from '@/services/commerceService'
import { ProductQuestionsSection, ProductReviewsSection, StarRating } from '@/components/reviews/ReviewUi'

/** Variant whose options match the selection exactly (one value per option). */
const findVariant = (product: ProductDetail, selected: Record<number, number>) =>
  product.variants.find((v) => product.options.every((o) => v.optionValueIds.includes(selected[o.attributeId])))

export default function ProductDetailPage() {
  const { slug = '' } = useParams()
  const lookups = useLookups()
  const { quantityOf } = useCart()
  const addToCart = useAddToCart()
  const navigate = useNavigate()

  const [product, setProduct] = useState<ProductDetail | null>(null)
  const [error, setError] = useState<{ message: string; notFound: boolean } | null>(null)
  const [loading, setLoading] = useState(true)
  const [attempt, setAttempt] = useState(0)
  const [selected, setSelected] = useState<Record<number, number>>({})
  const [activeImage, setActiveImage] = useState(0)
  const [qty, setQty] = useState(1)
  const [tab, setTab] = useState<'description' | 'specs'>('description')
  const [related, setRelated] = useState<ProductCardItem[]>([])
  const session = useSession()
  const isCustomer = hasRole(session.user, 'Customer')

  // Signed-in customers: remember the product under "Recently viewed".
  useEffect(() => {
    if (isCustomer && product?.id) void wishlistService.viewed(product.id)
  }, [isCustomer, product?.id])

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setError(null)
    catalogService
      .product(slug)
      .then((p) => {
        if (cancelled) return
        setProduct(p)
        // Start on the cheapest variant that is in stock (or the cheapest one).
        const start = p.variants.find((v) => v.id === p.defaultVariantId && v.inStock) ?? p.variants.find((v) => v.inStock) ?? p.variants[0]
        const sel: Record<number, number> = {}
        p.options.forEach((o) => {
          const id = start?.optionValueIds.find((x) => o.values.some((v) => v.id === x))
          if (id) sel[o.attributeId] = id
        })
        setSelected(sel)
        setActiveImage(0)
        setQty(1)
        catalogService
          .search({ category: p.categorySlug, pageSize: 7 })
          .then((r) => !cancelled && setRelated(r.items.filter((x) => x.id !== p.id).slice(0, 6)))
          .catch(() => undefined)
      })
      .catch((e) => {
        if (cancelled) return
        const notFound = e instanceof ApiError && e.status === 404
        setError({ message: e instanceof ApiError ? e.message : 'Unable to load this product.', notFound })
      })
      .finally(() => !cancelled && setLoading(false))
    return () => {
      cancelled = true
    }
  }, [slug, attempt])

  const variant: ProductVariant | undefined = useMemo(() => (product ? findVariant(product, selected) : undefined), [product, selected])

  // Photos for the chosen colour come first.
  const images = useMemo(() => {
    if (!product) return []
    const colourIds = new Set(variant?.optionValueIds ?? [])
    return [...product.images].sort((a, b) => Number(colourIds.has(b.attributeValueId ?? -1)) - Number(colourIds.has(a.attributeValueId ?? -1)))
  }, [product, variant])
  useEffect(() => setActiveImage(0), [variant?.id])

  // Phase 8 SEO: title/description/canonical + schema.org Product and BreadcrumbList for Google rich results.
  useSeo(
    loading
      ? null
      : !product
        ? { title: 'Product not found', noindex: true }
        : {
            title: product.name,
            description: product.shortDescription || product.description || `Buy ${product.name} online at ${SITE_NAME}.`,
            canonicalPath: `/products/${product.slug}`,
            image: product.images[0]?.url,
            type: 'product',
            jsonLd: [productJsonLd(product), breadcrumbJsonLd([
              { name: 'Home', path: '/' },
              ...product.breadcrumb.map((c) => ({ name: c.name, path: `/collections/${c.slug}` })),
              { name: product.name, path: `/products/${product.slug}` },
            ])],
          },
  )

  if (loading) return <PageLoader label="Loading product…" />
  if (error && !error.notFound) return <ErrorState message={error.message} onRetry={() => setAttempt((a) => a + 1)} />
  if (!product)
    return (
      <div className="container-page py-16">
        <EmptyState
          icon={<PackageX className="h-8 w-8" />}
          title="Product not found"
          description="This product may have been removed or is currently unavailable."
          action={
            <Link to="/products" className="btn btn-primary">
              Browse all products
            </Link>
          }
        />
      </div>
    )

  const root = lookups.rootCategory(product.categorySlug)
  const shop = lookups.shop(product.seller.slug)
  const inCart = variant ? quantityOf(variant.id) : 0
  const out = !variant || !variant.inStock
  const knownStock = variant?.lowStockQuantity
  const maxAddable = out ? 0 : knownStock !== undefined ? Math.max(0, knownStock - inCart) : 10
  const safeQty = Math.min(qty, Math.max(1, maxAddable))
  const price = variant?.sellingPrice ?? product.price ?? 0
  const mrp = variant?.mrp ?? product.mrp ?? price
  const discount = variant?.discountPercent ?? product.discountPercent

  /** Is any variant with this value (and the other current choices) in stock? Greys out impossible combinations. */
  const valueState = (attributeId: number, valueId: number) => {
    const trial = { ...selected, [attributeId]: valueId }
    const match = findVariant(product, trial)
    if (match) return match.inStock ? 'ok' : 'out'
    return product.variants.some((v) => v.optionValueIds.includes(valueId)) ? 'other' : 'none'
  }

  const choose = (attributeId: number, valueId: number) => {
    const trial = { ...selected, [attributeId]: valueId }
    if (findVariant(product, trial)) return setSelected(trial)
    // No exact match: keep the new value and pick the first variant that has it.
    const fallback = product.variants.find((v) => v.optionValueIds.includes(valueId) && v.inStock) ?? product.variants.find((v) => v.optionValueIds.includes(valueId))
    if (!fallback) return
    const sel: Record<number, number> = {}
    product.options.forEach((o) => {
      const id = fallback.optionValueIds.find((x) => o.values.some((v) => v.id === x))
      if (id) sel[o.attributeId] = id
    })
    setSelected(sel)
  }

  const handleAdd = async (goToCheckout: boolean) => {
    if (!variant) return
    const name = variant.variantText ? `${product.name} (${variant.variantText})` : product.name
    const ok = await addToCart({ variantId: variant.id, name, available: knownStock ?? (variant.inStock ? undefined : 0) }, safeQty)
    if (ok) {
      setQty(1)
      if (goToCheckout) navigate('/cart')
    }
  }

  const crumbs = [{ label: 'Home', to: '/' }, ...product.breadcrumb.map((c) => ({ label: c.name, to: `/collections/${c.slug}` })), { label: product.name }]

  return (
    <div className="container-page py-8">
      <Breadcrumbs items={crumbs} />

      <div className="mt-8 grid gap-10 lg:grid-cols-2 lg:gap-16 2xl:grid-cols-[minmax(0,720px)_1fr]">
        {/* Gallery */}
        <div>
          <div className="card overflow-hidden bg-slate-50">
            <ProductImage src={images[activeImage]?.url} alt={images[activeImage]?.altText ?? product.name} className="aspect-square w-full" />
          </div>
          {images.length > 1 && (
            <div className="mt-4 grid grid-cols-5 gap-3" role="group" aria-label="Product images">
              {images.map((img, i) => (
                <button
                  key={img.id}
                  onClick={() => setActiveImage(i)}
                  aria-label={`Show image ${i + 1}`}
                  aria-pressed={i === activeImage}
                  className={cn('overflow-hidden rounded-xl border-2 bg-slate-50 transition', i === activeImage ? 'border-navy-900' : 'border-transparent opacity-70 hover:opacity-100')}
                >
                  <ProductImage src={img.url} alt="" className="aspect-square w-full" />
                </button>
              ))}
            </div>
          )}
          {product.imageNote && (
            <p className="mt-3 flex items-center gap-1.5 text-xs text-slate-500">
              <Info className="h-3.5 w-3.5" aria-hidden /> {product.imageNote}
            </p>
          )}
        </div>

        {/* Info */}
        <div>
          <CategoryLabel category={root ? { name: product.categoryName, color: root.color } : undefined} className="text-xs" />
          <h1 className="mt-2 text-3xl leading-tight font-extrabold sm:text-4xl">{product.name}</h1>
          {product.ratingCount > 0 && (
            <a href="#reviews" className="mt-2 inline-flex items-center gap-2 text-sm font-semibold text-navy-700 hover:underline">
              <StarRating value={product.avgRating} />
              {product.avgRating.toFixed(1)} · {product.ratingCount} {product.ratingCount === 1 ? 'rating' : 'ratings'}
            </a>
          )}
          <p className="mt-2 text-sm text-slate-500">
            {product.brandName && <>Brand: <span className="font-semibold text-navy-900">{product.brandName}</span> · </>}
            Product code {product.productCode}
            {variant && <> · SKU {variant.sku}</>}
          </p>
          {product.shortDescription && <p className="mt-5 text-lg leading-relaxed text-slate-600">{product.shortDescription}</p>}

          <div className="mt-6 flex flex-wrap items-center gap-3">
            <span className="font-display text-4xl font-extrabold text-navy-900">{formatPrice(price)}</span>
            {mrp > price && <span className="text-lg text-slate-400 line-through">MRP {formatPrice(mrp)}</span>}
            {discount > 0 && <span className="rounded-md bg-emerald-50 px-2 py-1 text-xs font-bold text-emerald-700">{discount}% off</span>}
          </div>
          <p className="mt-1 text-xs text-slate-500">Inclusive of all taxes.</p>

          {/* Options */}
          {product.options.map((o) => {
            const chosen = o.values.find((v) => v.id === selected[o.attributeId])
            return (
              <fieldset key={o.attributeId} className="mt-6">
                <legend className="text-sm font-semibold text-navy-900">
                  {o.name}: <span className="font-normal text-slate-600">{chosen?.value ?? 'Choose'}</span>
                </legend>
                <div className="mt-2 flex flex-wrap gap-2">
                  {o.values.map((v) => {
                    const state = valueState(o.attributeId, v.id)
                    const on = selected[o.attributeId] === v.id
                    return o.inputType === 'colour' ? (
                      <button
                        key={v.id}
                        type="button"
                        onClick={() => choose(o.attributeId, v.id)}
                        aria-pressed={on}
                        title={state === 'out' ? `${v.value} (out of stock)` : v.value}
                        className={cn('relative h-10 w-10 rounded-full border shadow-sm transition', on ? 'ring-2 ring-navy-900 ring-offset-2' : 'border-slate-300 hover:scale-105', state === 'out' && 'opacity-40')}
                        style={{ backgroundColor: v.colourHex ?? '#e2e8f0' }}
                      >
                        <span className="sr-only">{v.value}</span>
                      </button>
                    ) : (
                      <button
                        key={v.id}
                        type="button"
                        onClick={() => choose(o.attributeId, v.id)}
                        aria-pressed={on}
                        className={cn(
                          'min-w-[3rem] rounded-lg border px-3 py-2 text-sm font-semibold transition',
                          on ? 'border-navy-900 bg-navy-900 text-white' : 'border-slate-300 text-navy-900 hover:border-navy-500',
                          state === 'out' && !on && 'text-slate-400 line-through',
                        )}
                      >
                        {v.value}
                      </button>
                    )
                  })}
                </div>
              </fieldset>
            )
          })}

          <div className="mt-6 flex flex-wrap items-center gap-3">
            {out ? (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600 ring-1 ring-slate-400/30 ring-inset">Out of stock</span>
            ) : knownStock !== undefined ? (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-800 ring-1 ring-amber-600/25 ring-inset">Only {knownStock} left</span>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700 ring-1 ring-emerald-600/20 ring-inset">In stock</span>
            )}
            {inCart > 0 && <span className="text-sm text-slate-600">{inCart} already in your cart</span>}
          </div>

          <div className="mt-8 flex flex-wrap items-center gap-3 border-t border-slate-200 pt-8">
            {!out && maxAddable > 0 && <QuantitySelector value={safeQty} max={maxAddable} onChange={setQty} />}
            <button className="btn btn-primary btn-lg flex-1 sm:flex-none" onClick={() => handleAdd(false)} disabled={out || maxAddable === 0}>
              <ShoppingCart className="h-5 w-5" aria-hidden /> Add to Cart
            </button>
            <button className="btn btn-gold btn-lg flex-1 sm:flex-none" onClick={() => handleAdd(true)} disabled={out || maxAddable === 0}>
              <Zap className="h-5 w-5" aria-hidden /> Buy Now
            </button>
            <WishlistButton productId={product.id} name={product.name} className="h-12 w-12" />
          </div>
          <DeliveryCheck codAllowed={product.isCodAllowed} />
          {out && <p className="mt-3 text-sm font-medium text-slate-600">{product.options.length ? 'This option is out of stock. Try another one.' : 'This product is out of stock right now.'}</p>}
          {!out && maxAddable === 0 && (
            <p className="mt-3 text-sm font-medium text-amber-700">
              All available stock is already in your cart. <Link to="/cart" className="underline">View cart</Link>
            </p>
          )}

          {product.highlights.length > 0 && (
            <ul className="mt-8 space-y-3">
              {product.highlights.map((f) => (
                <li key={f} className="flex items-start gap-3 text-sm text-slate-700">
                  <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" aria-hidden /> {f}
                </li>
              ))}
            </ul>
          )}

          <Link to={`/sellers/${product.seller.slug}`} className="group mt-8 flex items-center gap-4 rounded-2xl border border-slate-200 p-4 transition hover:border-navy-300 hover:bg-slate-50">
            <SellerAvatar seller={shop ?? { shopName: product.seller.name ?? 'Shop', color: '#0b1f45' }} />
            <span className="min-w-0 flex-1">
              <span className="block text-xs text-slate-500">Sold by</span>
              <span className="flex items-center gap-1.5 truncate font-bold text-navy-900">
                {product.seller.name}
                {product.seller.isOfficialStore && <BadgeCheck className="h-4 w-4 shrink-0 text-sky-600" aria-label="Official store" />}
              </span>
              {shop && (
                <span className="block text-xs text-slate-500">
                  {[shop.city, shop.state].filter(Boolean).join(', ')}
                  {shop.city || shop.state ? ' · ' : ''}
                  {shop.liveProductCount} product{shop.liveProductCount === 1 ? '' : 's'}
                </span>
              )}
            </span>
            <span className="inline-flex items-center gap-1 text-sm font-semibold text-navy-700">
              <Store className="h-4 w-4" aria-hidden /> <span className="hidden sm:inline">View shop</span>
              <ChevronRight className="h-4 w-4 transition group-hover:translate-x-0.5" aria-hidden />
            </span>
          </Link>

          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            <div className="flex items-center gap-3 rounded-xl bg-slate-50 p-4">
              <Truck className="h-5 w-5 shrink-0 text-navy-700" aria-hidden />
              <p className="text-sm">
                <span className="font-semibold text-navy-900">Fast dispatch</span>
                <br />
                <span className="text-slate-500">Delivery in 3–5 days</span>
              </p>
            </div>
            <div className="flex items-center gap-3 rounded-xl bg-slate-50 p-4">
              <RotateCcw className="h-5 w-5 shrink-0 text-navy-700" aria-hidden />
              <p className="text-sm">
                <span className="font-semibold text-navy-900">{product.returnPolicyDays > 0 ? `${product.returnPolicyDays}-day returns` : 'No returns'}</span>
                <br />
                <span className="text-slate-500">{product.returnPolicyDays > 0 ? 'Easy return or exchange' : 'Final sale'}</span>
              </p>
            </div>
            <div className="flex items-center gap-3 rounded-xl bg-slate-50 p-4">
              <Wallet className="h-5 w-5 shrink-0 text-navy-700" aria-hidden />
              <p className="text-sm">
                <span className="font-semibold text-navy-900">{product.isCodAllowed ? 'Cash on delivery' : 'Prepaid only'}</span>
                <br />
                <span className="text-slate-500">{product.isCodAllowed ? 'Pay when it arrives' : 'UPI, cards, netbanking'}</span>
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <section className="mt-16">
        <div className="flex gap-8 border-b border-slate-200" role="tablist" aria-label="Product information">
          {(['description', 'specs'] as const).map((t) => (
            <button
              key={t}
              role="tab"
              id={`tab-${t}`}
              aria-selected={tab === t}
              aria-controls={`panel-${t}`}
              onClick={() => setTab(t)}
              className={cn('-mb-px border-b-2 pb-3 text-sm font-semibold transition', tab === t ? 'border-gold-400 text-navy-900' : 'border-transparent text-slate-500 hover:text-navy-900')}
            >
              {t === 'description' ? 'Description' : 'Specifications'}
            </button>
          ))}
        </div>
        <div className="py-8" role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`}>
          {tab === 'description' ? (
            <p className="max-w-3xl leading-relaxed whitespace-pre-line text-slate-700">{product.description || product.shortDescription || 'No description yet.'}</p>
          ) : (
            <dl className="card max-w-3xl divide-y divide-slate-100 overflow-hidden">
              {[...product.details.map((d) => ({ label: d.name, value: d.values.map((v) => v.value).join(', ') })), ...product.specs].map((s) => (
                <div key={s.label} className="grid grid-cols-2 gap-4 px-6 py-3.5 text-sm odd:bg-slate-50/60">
                  <dt className="font-medium text-slate-500">{s.label}</dt>
                  <dd className="font-semibold text-navy-900">{s.value}</dd>
                </div>
              ))}
              {product.hsnCode && (
                <div className="grid grid-cols-2 gap-4 px-6 py-3.5 text-sm odd:bg-slate-50/60">
                  <dt className="font-medium text-slate-500">HSN / GST</dt>
                  <dd className="font-semibold text-navy-900">
                    {product.hsnCode} · {product.gstRate}%
                  </dd>
                </div>
              )}
            </dl>
          )}
        </div>
      </section>

      <ProductReviewsSection productId={product.id} productName={product.name} />
      <ProductQuestionsSection productId={product.id} />

      {related.length > 0 && (
        <section className="mt-8" aria-labelledby="related-heading">
          <h2 id="related-heading" className="text-2xl font-extrabold">
            More in {product.categoryName}
          </h2>
          <div className="mt-6 grid grid-cols-2 gap-3 sm:gap-6 lg:grid-cols-4 2xl:grid-cols-6">
            {related.map((p, i) => (
              <div key={p.id} className={i >= 4 ? 'grid max-2xl:hidden' : 'grid'}>
                <ProductCard product={p} />
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  )
}

/** schema.org Product with one Offer per variant (AggregateOffer when prices differ). */
function productJsonLd(product: ProductDetail) {
  const url = absoluteUrl(`/products/${product.slug}`)
  const variants = product.variants.length ? product.variants : []
  const prices = variants.map((v) => v.sellingPrice).filter((p) => p > 0)
  const anyInStock = variants.some((v) => v.inStock)
  const availability = anyInStock ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock'
  const low = prices.length ? Math.min(...prices) : product.price
  const high = prices.length ? Math.max(...prices) : product.price

  const offers =
    low === undefined
      ? undefined
      : low === high
        ? { '@type': 'Offer', url, priceCurrency: 'INR', price: low, availability, itemCondition: 'https://schema.org/NewCondition', seller: { '@type': 'Organization', name: product.seller.name } }
        : { '@type': 'AggregateOffer', url, priceCurrency: 'INR', lowPrice: low, highPrice: high, offerCount: prices.length, availability }

  return {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: product.name,
    description: product.shortDescription || product.description || undefined,
    sku: product.variants[0]?.sku ?? product.productCode,
    mpn: product.productCode,
    image: product.images.slice(0, 6).map((i) => absoluteUrl(i.url)),
    brand: product.brandName ? { '@type': 'Brand', name: product.brandName } : undefined,
    category: product.categoryName,
    url,
    offers,
    aggregateRating:
      product.ratingCount > 0
        ? { '@type': 'AggregateRating', ratingValue: Number(product.avgRating.toFixed(1)), reviewCount: product.ratingCount }
        : undefined,
  }
}
