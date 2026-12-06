import { useEffect, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, Zap } from 'lucide-react'
import { ContentIcon } from '@/components/content/contentIcons'
import { InlineMarkdown, safeUrl } from '@/components/content/Markdown'
import { catalogService } from '@/services/catalogService'
import { cn, formatPrice } from '@/lib/format'
import { useSiteSettings } from '@/lib/siteSettings'
import type { Banner, HomeSection, HomeSectionItem } from '@/types/content'

/* ======================================================================
   Home page building blocks. Every text, picture and link comes from the admin-managed home sections and banners
   (GET /home); the look of each block is fixed here.
   ====================================================================== */

/** Internal paths use the router, absolute URLs open in a new tab, anything unsafe renders as plain text. */
export function SmartLink({ to, className, children, ...rest }: { to?: string; className?: string; children: ReactNode; 'aria-label'?: string }) {
  const url = to ? safeUrl(to) : null
  if (!url) return <span className={className}>{children}</span>
  if (url.startsWith('/'))
    return (
      <Link to={url} className={className} {...rest}>
        {children}
      </Link>
    )
  return (
    <a href={url} className={className} target={/^https?:/i.test(url) ? '_blank' : undefined} rel="noopener noreferrer" {...rest}>
      {children}
    </a>
  )
}

/** A banner title split on '|' with {maxDiscount} filled in (AltTitle when nothing is discounted). */
export function bannerLines(banner: Pick<Banner, 'title' | 'altTitle'>, maxDiscount = 0): string[] {
  const usesDiscount = banner.title.includes('{maxDiscount}')
  const title = usesDiscount && maxDiscount <= 0 && banner.altTitle ? banner.altTitle : banner.title.replace(/\{maxDiscount\}/g, String(maxDiscount))
  return title
    .split('|')
    .map((l) => l.trim())
    .filter(Boolean)
}

/** '#rrggbb' → 'rgba(r,g,b,a)'; the fallback when the colour is missing or invalid. */
export function hexAlpha(hex: string | undefined, alpha: number, fallback: string) {
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex ?? '')
  return m ? `rgba(${parseInt(m[1]!, 16)},${parseInt(m[2]!, 16)},${parseInt(m[3]!, 16)},${alpha})` : fallback
}

const picture = (url?: string) => (url ? safeUrl(url, 'image') : null)

/* ---------- Live price for a banner: 'category:<slug>' (cheapest) or 'product:<slug>' ---------- */
interface LivePrice {
  price: number
  mrp?: number
  discount?: number
  productSlug?: string
}

export function usePriceSource(source?: string): LivePrice | null {
  const [value, setValue] = useState<LivePrice | null>(null)
  useEffect(() => {
    setValue(null)
    const m = /^(category|product):([a-z0-9-]+)$/.exec(source ?? '')
    if (!m) return
    let cancelled = false
    const [, kind, slug] = m
    const run =
      kind === 'category'
        ? catalogService.search({ category: slug, sort: 'price_asc', pageSize: 1 }).then((r) => (r.items[0] ? { price: r.items[0].price } : null))
        : catalogService.product(slug!).then((p) => (p.price !== undefined ? { price: p.price, mrp: p.mrp ?? p.price, discount: p.discountPercent, productSlug: p.slug } : null))
    run.then((v) => !cancelled && setValue(v)).catch(() => !cancelled && setValue(null))
    return () => {
      cancelled = true
    }
  }, [source])
  return value
}

/* ---------- "See all collection" button ---------- */
export function SeeAllButton({ to, label = 'See all collection' }: { to: string; label?: string }) {
  return (
    <div className="mt-10 text-center">
      <SmartLink to={to} className="btn btn-lg group rounded-full border-2 border-navy-900 bg-white px-10 font-bold text-navy-900 hover:bg-navy-900 hover:text-white">
        {label} <ArrowRight className="h-4 w-4 transition group-hover:translate-x-1" aria-hidden />
      </SmartLink>
    </div>
  )
}

/* ---------- Trust icons, shown at the bottom of the homepage just above the footer ---------- */
export function TrustBar({ section }: { section: HomeSection }) {
  const items = section.items.filter((i) => i.itemType === 'trust')
  if (items.length === 0) return null
  return (
    <section className="container-page" aria-label={section.title || 'Why shop with VIENTo'}>
      <ul className="grid grid-cols-3 gap-px overflow-hidden rounded-2xl border border-slate-200 bg-slate-200 lg:grid-cols-6">
        {items.map((it) => {
          const color = it.colour ?? '#0b1f45'
          return (
            <li key={it.id} className="flex flex-col items-center gap-2 bg-white px-2 py-4 text-center sm:flex-row sm:gap-3 sm:px-5 sm:text-left lg:flex-col lg:gap-2 lg:px-3 lg:py-5 lg:text-center">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full" style={{ backgroundColor: `${color}1f`, color }}>
                <ContentIcon name={it.iconKey} className="h-5 w-5" />
              </span>
              <span>
                <span className="block text-xs leading-tight font-bold text-navy-900 sm:text-sm">{it.title}</span>
                {it.subtitle && <span className="mt-0.5 hidden text-xs text-slate-500 sm:block">{it.subtitle}</span>}
              </span>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

/* ---------- Promotional banners side by side ---------- */
function PhotoPromo({ banner }: { banner: Banner }) {
  const from = usePriceSource(banner.priceSource)
  const img = picture(banner.imageUrl)
  return (
    <SmartLink to={banner.linkUrl} className="group relative flex min-h-[300px] items-end overflow-hidden rounded-[1.75rem] bg-navy-950 sm:min-h-[340px]">
      {img && <img src={img} alt={banner.imageAlt ?? ''} loading="lazy" className="absolute inset-0 h-full w-full object-cover transition duration-700 group-hover:scale-105" />}
      <div className="absolute inset-0 bg-gradient-to-r from-black/80 via-black/40 to-transparent" aria-hidden />
      <div className="relative max-w-xs p-7 sm:p-9">
        {banner.eyebrow && <p className="text-xs font-bold tracking-[0.25em] text-gold-300 uppercase">{banner.eyebrow}</p>}
        <h3 className="mt-3 text-2xl leading-tight font-extrabold text-white sm:text-3xl">{bannerLines(banner).join(' ')}</h3>
        {banner.subtitle && (
          <p className="mt-2 text-sm text-white/80">
            <InlineMarkdown text={banner.subtitle} />
          </p>
        )}
        {from && (
          <p className="mt-4 text-sm text-white/80">
            Starting at <span className="text-xl font-extrabold text-gold-300">{formatPrice(from.price)}</span>
          </p>
        )}
        {banner.ctaText && (
          <span className="mt-5 inline-flex items-center gap-1.5 rounded-full bg-white px-5 py-2.5 text-sm font-bold text-navy-900 transition group-hover:bg-gold-300">
            {banner.ctaText} <ArrowRight className="h-4 w-4" aria-hidden />
          </span>
        )}
      </div>
    </SmartLink>
  )
}

function CutoutPromo({ banner }: { banner: Banner }) {
  const from = usePriceSource(banner.priceSource)
  const img = picture(banner.imageUrl)
  return (
    <SmartLink
      to={banner.linkUrl}
      className="group relative flex min-h-[300px] items-center overflow-hidden rounded-[1.75rem] sm:min-h-[340px]"
    >
      <span className="absolute inset-0" style={{ background: 'radial-gradient(circle at 78% 55%, #fffaf0 0%, #f3e9d6 45%, #e2c79a 100%)' }} aria-hidden />
      {img && (
        <img
          src={img}
          alt={banner.imageAlt ?? ''}
          loading="lazy"
          className="absolute top-1/2 -right-[14%] w-[66%] -translate-y-1/2 sm:-right-[8%] sm:w-[62%] drop-shadow-[0_24px_24px_rgba(59,34,12,0.35)] transition duration-700 group-hover:scale-105 group-hover:-rotate-3"
        />
      )}
      <span className="relative block max-w-[62%] p-6 sm:max-w-[55%] sm:p-9">
        {banner.eyebrow && <span className="block text-xs font-bold tracking-[0.25em] text-gold-700 uppercase">{banner.eyebrow}</span>}
        <span className="mt-3 block text-2xl leading-tight font-extrabold text-navy-950 sm:text-3xl">{bannerLines(banner).join(' ')}</span>
        {banner.subtitle && (
          <span className="mt-2 block text-sm text-navy-800/80">
            <InlineMarkdown text={banner.subtitle} />
          </span>
        )}
        {from && (
          <span className="mt-4 block text-sm text-navy-800/80">
            Starting at <span className="text-xl font-extrabold text-red-600">{formatPrice(from.price)}</span>
          </span>
        )}
        {banner.ctaText && (
          <span className="mt-5 inline-flex items-center gap-1.5 rounded-full bg-navy-900 px-5 py-2.5 text-sm font-bold whitespace-nowrap text-white transition group-hover:bg-navy-700">
            {banner.ctaText} <ArrowRight className="h-4 w-4" aria-hidden />
          </span>
        )}
      </span>
    </SmartLink>
  )
}

export function PromoBanners({ banners }: { banners: Banner[] }) {
  if (banners.length === 0) return null
  return (
    <section className="container-page py-6" aria-label="Featured collections">
      <div className={cn('grid gap-5', banners.length > 1 && 'md:grid-cols-2')}>
        {banners.map((b) => (b.theme === 'cutout' || b.theme === 'light' ? <CutoutPromo key={b.id} banner={b} /> : <PhotoPromo key={b.id} banner={b} />))}
      </div>
    </section>
  )
}

/* ---------- Full-width product feature banner with spec icons ---------- */
export function FeatureBanner({ section, banner }: { section: HomeSection; banner: Banner }) {
  const live = usePriceSource(banner.priceSource)
  const specs = section.items.filter((i) => i.itemType === 'spec')
  const chips = section.items.filter((i) => i.itemType === 'chip')
  const lines = bannerLines(banner)
  const accent = banner.accentColour ?? '#dc2626'
  const img = picture(banner.imageUrl)
  const discount = live?.discount ?? 0
  const buyLink = live?.productSlug ? `/products/${live.productSlug}` : banner.linkUrl
  const headingId = `feature-banner-${section.id}`

  return (
    <section className="container-page py-16" aria-labelledby={headingId}>
      <div
        className="relative grid items-center gap-8 overflow-hidden rounded-[2rem] px-7 py-10 sm:px-12 lg:grid-cols-2 lg:py-14"
        style={{
          background:
            banner.theme === 'light'
              ? `radial-gradient(circle at 80% 50%, ${hexAlpha(accent, 0.25, 'rgba(220,38,38,0.25)')}, transparent 45%), linear-gradient(135deg, #fbf7ef 0%, #f5ebc8 100%)`
              : `radial-gradient(circle at 80% 50%, ${hexAlpha(accent, 0.35, 'rgba(220,38,38,0.35)')}, transparent 45%), linear-gradient(135deg, #071431 0%, #0b1f45 60%, #1c0d14 100%)`,
        }}
      >
        <div className={cn('relative z-10', banner.theme === 'light' ? 'text-navy-950' : 'text-white')}>
          {banner.eyebrow && (
            <p className="inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-bold tracking-wider text-white uppercase" style={{ backgroundColor: accent }}>
              <Zap className="h-3.5 w-3.5" aria-hidden /> {banner.eyebrow}
            </p>
          )}
          <h2 id={headingId} className={cn('mt-5 text-4xl leading-[1.05] font-extrabold sm:text-5xl', banner.theme === 'light' ? 'text-navy-950' : 'text-white')}>
            {lines.map((l, i) => (
              <span key={i} className={cn('block', i > 0 && (banner.theme === 'light' ? 'text-gold-600' : 'text-gold-300'))}>
                {l}
              </span>
            ))}
          </h2>
          {banner.subtitle && (
            <p className={cn('mt-4 text-lg', banner.theme === 'light' ? 'text-navy-800' : 'text-navy-100')}>
              <InlineMarkdown text={banner.subtitle} />
            </p>
          )}

          {specs.length > 0 && (
            <ul className="mt-7 grid max-w-lg grid-cols-2 gap-3 sm:grid-cols-4">
              {specs.map((s) => (
                <li key={s.id} className="rounded-2xl border border-white/10 bg-white/5 p-3 text-center backdrop-blur">
                  <ContentIcon name={s.iconKey} className="mx-auto h-6 w-6 text-gold-300" />
                  <p className="mt-2 text-base font-extrabold">{s.title}</p>
                  {s.subtitle && <p className="text-[11px] text-navy-200">{s.subtitle}</p>}
                </li>
              ))}
            </ul>
          )}

          {chips.length > 0 && (
            <>
              {section.subtitle && <p className="mt-6 text-xs font-semibold tracking-wider text-navy-200 uppercase">{section.subtitle}</p>}
              <ul className="mt-2 flex flex-wrap gap-2">
                {chips.map((c) => (
                  <li key={c.id} className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5 text-xs font-semibold">
                    <ContentIcon name={c.iconKey} className="h-3.5 w-3.5 text-gold-300" /> {c.title}
                  </li>
                ))}
              </ul>
            </>
          )}

          <div className="mt-8 flex flex-wrap items-center gap-4">
            {live && live.productSlug && (
              <p className="flex items-baseline gap-2">
                <span className="text-3xl font-extrabold">{formatPrice(live.price)}</span>
                {live.mrp !== undefined && live.mrp > live.price && <span className="text-sm text-navy-300 line-through">{formatPrice(live.mrp)}</span>}
                {discount > 0 && (
                  <span className="rounded-full px-2 py-0.5 text-xs font-bold text-white" style={{ backgroundColor: accent }}>
                    -{discount}%
                  </span>
                )}
              </p>
            )}
            {banner.ctaText && (
              <SmartLink to={buyLink} className="btn btn-gold btn-lg rounded-full">
                {banner.ctaText} <ArrowRight className="h-4 w-4" aria-hidden />
              </SmartLink>
            )}
            {banner.secondaryCtaText && banner.secondaryLinkUrl && (
              <SmartLink to={banner.secondaryLinkUrl} className="text-sm font-semibold underline-offset-4 hover:underline">
                {banner.secondaryCtaText}
              </SmartLink>
            )}
          </div>
        </div>
        {img && (
          <div className="relative flex items-center justify-center">
            <div className="absolute h-64 w-64 rounded-full blur-3xl sm:h-80 sm:w-80" style={{ backgroundColor: hexAlpha(accent, 0.3, 'rgba(239,68,68,0.3)') }} aria-hidden />
            <img
              src={img}
              alt={banner.imageAlt ?? ''}
              loading="lazy"
              className="relative w-full max-w-xl -rotate-6 drop-shadow-[0_30px_30px_rgba(0,0,0,0.5)] transition duration-700 hover:rotate-0"
            />
          </div>
        )}
      </div>
    </section>
  )
}

/* ---------- The VIENTo promise ---------- */
export function PromiseSection({ section }: { section: HomeSection }) {
  const items = section.items.filter((i) => i.itemType === 'perk')
  const headingId = `promise-heading-${section.id}`
  return (
    <section className="py-20" style={{ background: 'linear-gradient(135deg, #fbf7ef 0%, #f5ebc8 100%)' }} aria-labelledby={headingId}>
      <div className="container-page">
        <div className="mx-auto max-w-2xl text-center">
          {section.eyebrow && <p className="eyebrow">{section.eyebrow}</p>}
          <h2 id={headingId} className="mt-2 text-3xl font-extrabold sm:text-4xl">
            {section.title}
          </h2>
          {section.subtitle && <p className="mt-3 text-slate-600">{section.subtitle}</p>}
        </div>
        <ul className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {items.map((it) => (
            <li key={it.id} className="rounded-2xl bg-white p-7 text-center shadow-sm ring-1 ring-gold-200/60 transition hover:-translate-y-1 hover:shadow-lg">
              <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-navy-900 text-gold-300">
                <ContentIcon name={it.iconKey} className="h-8 w-8" />
              </span>
              <h3 className="mt-5 text-lg font-bold">{it.title}</h3>
              {it.subtitle && <p className="mt-2 text-sm leading-relaxed text-slate-600">{it.subtitle}</p>}
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}

/* ---------- Customer support ---------- */
export function SupportSection({ section }: { section: HomeSection }) {
  const settings = useSiteSettings()
  const items = section.items.filter((i) => i.itemType === 'contact')
  const headingId = `support-heading-${section.id}`
  return (
    <section className="container-page py-20" aria-labelledby={headingId}>
      <div className="rounded-[2rem] bg-navy-950 px-7 py-12 sm:px-12">
        <div className="flex flex-wrap items-end justify-between gap-6">
          <div className="max-w-xl">
            {section.eyebrow && <p className="eyebrow text-gold-300">{section.eyebrow}</p>}
            <h2 id={headingId} className="mt-2 text-3xl font-extrabold text-white">
              {section.title}
            </h2>
            {section.subtitle && <p className="mt-3 text-navy-200">{section.subtitle}</p>}
          </div>
          {section.linkUrl && section.linkText && (
            <SmartLink to={section.linkUrl} className="btn btn-gold rounded-full">
              {section.linkText} <ArrowRight className="h-4 w-4" aria-hidden />
            </SmartLink>
          )}
        </div>
        <ul className="mt-8 grid gap-4 sm:grid-cols-3">
          {items.map((it: HomeSectionItem) => (
            <li key={it.id} className="rounded-2xl border border-white/10 bg-white/5 p-5">
              <ContentIcon name={it.iconKey} className="h-6 w-6 text-gold-300" />
              <h3 className="mt-4 font-bold text-white">{it.title}</h3>
              {it.subtitle && <p className="mt-1 text-xs text-navy-300">{it.subtitle}</p>}
              {it.body && <p className="mt-3 text-sm font-semibold break-words text-white">{settings.fill(it.body)}</p>}
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}
