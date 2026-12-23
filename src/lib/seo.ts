import { useEffect } from 'react'

/*
  Phase 8 SEO: per-page <title>, description, canonical URL, Open Graph tags, robots and JSON-LD.
  The tags in index.html are the defaults; each page overrides them while it is shown and they are put back
  when it unmounts. Google renders JavaScript, so it sees these. (Link previews on WhatsApp/Facebook do not run
  JavaScript and keep showing the index.html defaults.)
*/

export const SITE_NAME = 'Vientobazar'

/** Preferred public address. All four domains serve the same shop, so canonical URLs point at one of them. */
export const SITE_URL = (
  import.meta.env.VITE_SITE_URL ?? (import.meta.env.PROD ? 'https://vientobazar.com' : window.location.origin)
).replace(/\/+$/, '')

export const absoluteUrl = (pathOrUrl: string) =>
  /^https?:\/\//i.test(pathOrUrl) ? pathOrUrl : `${SITE_URL}${pathOrUrl.startsWith('/') ? '' : '/'}${pathOrUrl}`

export interface SeoInput {
  /** Page title without the site name; omitted = the site default. */
  title?: string
  description?: string
  /** Path such as /products/abc. Query strings are dropped. Omitted = current path. */
  canonicalPath?: string
  image?: string
  type?: 'website' | 'product'
  /** Keep the page out of search results (not found, search results, private pages). */
  noindex?: boolean
  /** One or more schema.org objects. */
  jsonLd?: object | object[]
}

const JSON_LD_ID = 'seo-jsonld'

/** Plain text for meta tags: strips Markdown/HTML, collapses whitespace, max ~160 characters. */
export function metaText(value: string | undefined | null, max = 160): string | undefined {
  if (!value) return undefined
  const text = value
    .replace(/<[^>]*>/g, ' ')
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/[#>*_`~|-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  if (!text) return undefined
  return text.length <= max ? text : `${text.slice(0, max - 1).replace(/\s+\S*$/, '')}…`
}

function setMeta(attr: 'name' | 'property', key: string, value: string | undefined): () => void {
  let el = document.head.querySelector<HTMLMetaElement>(`meta[${attr}="${key}"]`)
  const created = !el
  const previous = el?.getAttribute('content') ?? null
  if (value === undefined) return () => {}
  if (!el) {
    el = document.createElement('meta')
    el.setAttribute(attr, key)
    document.head.appendChild(el)
  }
  el.setAttribute('content', value)
  return () => {
    if (created) el?.remove()
    else if (previous !== null) el?.setAttribute('content', previous)
  }
}

function setCanonical(href: string): () => void {
  let el = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]')
  const created = !el
  const previous = el?.getAttribute('href') ?? null
  if (!el) {
    el = document.createElement('link')
    el.rel = 'canonical'
    document.head.appendChild(el)
  }
  el.href = href
  return () => {
    if (created) el?.remove()
    else if (previous !== null) el?.setAttribute('href', previous)
  }
}

/**
 * Sets the page's SEO tags. Pass null while data is loading (nothing changes yet).
 * Call it before any early return in the component, like any other hook.
 */
export function useSeo(input: SeoInput | null) {
  const key = input ? JSON.stringify(input) : null

  useEffect(() => {
    if (!key) return
    const seo = JSON.parse(key) as SeoInput
    const undo: Array<() => void> = []

    const previousTitle = document.title
    const fullTitle = seo.title ? `${seo.title} | ${SITE_NAME}` : previousTitle
    document.title = fullTitle
    undo.push(() => (document.title = previousTitle))

    const url = absoluteUrl(seo.canonicalPath ?? window.location.pathname)
    const description = metaText(seo.description)
    undo.push(setCanonical(url))
    undo.push(setMeta('name', 'description', description))
    undo.push(setMeta('property', 'og:title', seo.title ?? undefined))
    undo.push(setMeta('property', 'og:description', description))
    undo.push(setMeta('property', 'og:url', url))
    undo.push(setMeta('property', 'og:type', seo.type ?? 'website'))
    if (seo.image) undo.push(setMeta('property', 'og:image', absoluteUrl(seo.image)))
    undo.push(setMeta('name', 'twitter:title', seo.title ?? undefined))
    undo.push(setMeta('name', 'twitter:description', description))
    if (seo.image) undo.push(setMeta('name', 'twitter:image', absoluteUrl(seo.image)))
    if (seo.noindex) undo.push(setMeta('name', 'robots', 'noindex, follow'))

    if (seo.jsonLd) {
      const script = document.createElement('script')
      script.type = 'application/ld+json'
      script.id = JSON_LD_ID
      // "<" escaped so text from the database can never close the script tag.
      script.textContent = JSON.stringify(seo.jsonLd).replace(/</g, '\\u003c')
      document.head.appendChild(script)
      undo.push(() => script.remove())
    }

    return () => undo.reverse().forEach((fn) => fn())
  }, [key])
}

/** schema.org BreadcrumbList from [name, path] pairs. */
export function breadcrumbJsonLd(items: Array<{ name: string; path: string }>) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((it, i) => ({ '@type': 'ListItem', position: i + 1, name: it.name, item: absoluteUrl(it.path) })),
  }
}
