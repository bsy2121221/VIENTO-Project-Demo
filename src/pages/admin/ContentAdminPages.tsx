import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ArrowDown, ArrowUp, Eye, EyeOff, ExternalLink, FileText, ImagePlus, LayoutTemplate, Pencil, Plus, Settings2, Trash2, Upload } from 'lucide-react'
import { AdminPageHeader } from '@/components/layout/AdminLayout'
import { ConfirmDialog, EmptyState, ErrorState, Field, Modal, PageLoader, Spinner } from '@/components/ui'
import Markdown, { safeUrl } from '@/components/content/Markdown'
import { CONTENT_ICON_KEYS, ContentIcon } from '@/components/content/contentIcons'
import { useToast } from '@/context/ToastContext'
import { cn } from '@/lib/format'
import { refreshSiteSettings } from '@/lib/siteSettings'
import { adminContentService as api } from '@/services/contentService'
import type {
  Banner,
  BannerTheme,
  CmsPage,
  ContentState,
  HomeSection,
  HomeSectionItemInput,
  HomeSectionItemType,
  HomeSectionType,
  PageGroup,
  PlatformSetting,
  SaveBannerInput,
  SaveHomeSectionInput,
  SavePageInput,
} from '@/types/content'
import { apiMessage } from './ProductsAdminPage'

/* ======================================================================
   Content admin (Phase 6):
   /admin/banners, /admin/home, /admin/pages (content.manage) and /admin/settings (settings.manage)
   ====================================================================== */

const CONTENT = 'content.manage'
const SETTINGS = 'settings.manage'

/* ---------------------------------------------------------------- shared bits */

const STATE_STYLES: Record<ContentState, string> = {
  live: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  scheduled: 'bg-sky-50 text-sky-700 ring-sky-200',
  expired: 'bg-slate-100 text-slate-500 ring-slate-300',
  inactive: 'bg-slate-100 text-slate-500 ring-slate-300',
}

function StateBadge({ state }: { state?: ContentState }) {
  if (!state) return null
  const label = { live: 'Live', scheduled: 'Scheduled', expired: 'Ended', inactive: 'Hidden' }[state]
  return <span className={cn('inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1', STATE_STYLES[state])}>{label}</span>
}

/** ISO (UTC) → value for <input type="datetime-local"> in the admin's own time zone. */
const toLocalInput = (iso?: string | null) => {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}
const fromLocalInput = (value: string) => (value ? new Date(value).toISOString() : null)
const fmtDate = (iso?: string) => (iso ? new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '')

/** Text input bound to an optional string. */
function TextInput({ id, value, onChange, placeholder, maxLength }: { id: string; value?: string; onChange: (v: string) => void; placeholder?: string; maxLength?: number }) {
  return <input id={id} className="input" value={value ?? ''} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} maxLength={maxLength} />
}

/** Picture URL with upload (JPG, PNG, WebP up to 5 MB) and a small preview. */
function ImageField({ id, label, value, onChange, hint }: { id: string; label: string; value?: string; onChange: (v: string) => void; hint?: string }) {
  const toast = useToast()
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const preview = value ? safeUrl(value, 'image') : null

  const upload = async (file?: File) => {
    if (!file) return
    setBusy(true)
    try {
      const uploaded = await api.uploadImage(file)
      onChange(uploaded.url)
    } catch (e) {
      toast.error('Upload failed', apiMessage(e, 'The picture could not be uploaded.', CONTENT))
    } finally {
      setBusy(false)
      if (input.current) input.current.value = ''
    }
  }

  return (
    <Field label={label} htmlFor={id} hint={hint ?? 'A site path such as /images/banner/x.webp, or upload a picture.'}>
      <div className="flex items-start gap-3">
        <div className="flex-1">
          <input id={id} className="input" value={value ?? ''} onChange={(e) => onChange(e.target.value)} placeholder="/images/... or https://..." />
        </div>
        <button type="button" className="btn btn-outline btn-sm mt-0.5" onClick={() => input.current?.click()} disabled={busy}>
          {busy ? <Spinner className="h-4 w-4" /> : <Upload className="h-4 w-4" aria-hidden />} Upload
        </button>
        <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => void upload(e.target.files?.[0])} />
        {preview ? (
          <img src={preview} alt="" className="h-12 w-12 shrink-0 rounded-lg bg-slate-100 object-contain ring-1 ring-slate-200" />
        ) : (
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-slate-50 text-slate-300 ring-1 ring-slate-200">
            <ImagePlus className="h-5 w-5" aria-hidden />
          </span>
        )}
      </div>
    </Field>
  )
}

function ScheduleFields({ idPrefix, startsAt, endsAt, onChange }: { idPrefix: string; startsAt?: string | null; endsAt?: string | null; onChange: (s: { startsAt: string | null; endsAt: string | null }) => void }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field label="Show from (optional)" htmlFor={`${idPrefix}-starts`} hint="Empty = straight away.">
        <input id={`${idPrefix}-starts`} type="datetime-local" className="input" value={toLocalInput(startsAt)} onChange={(e) => onChange({ startsAt: fromLocalInput(e.target.value), endsAt: endsAt ?? null })} />
      </Field>
      <Field label="Show until (optional)" htmlFor={`${idPrefix}-ends`} hint="Empty = no end date.">
        <input id={`${idPrefix}-ends`} type="datetime-local" className="input" value={toLocalInput(endsAt)} onChange={(e) => onChange({ startsAt: startsAt ?? null, endsAt: fromLocalInput(e.target.value) })} />
      </Field>
    </div>
  )
}

function Checkbox({ id, checked, onChange, label }: { id: string; checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <label htmlFor={id} className="inline-flex cursor-pointer items-center gap-2 text-sm font-medium text-navy-900">
      <input id={id} type="checkbox" className="h-4 w-4 rounded border-slate-300" checked={checked} onChange={(e) => onChange(e.target.checked)} /> {label}
    </label>
  )
}

/* ====================================================================== Banners */

const PLACEMENTS = [
  { value: 'home.hero', label: 'Home: main banner (top)' },
  { value: 'home.promo', label: 'Home: promotional pair' },
  { value: 'home.feature', label: 'Home: wide feature banner' },
]
const THEMES: Array<{ value: BannerTheme; label: string }> = [
  { value: 'dark', label: 'Dark (navy)' },
  { value: 'photo', label: 'Full photo with dark overlay' },
  { value: 'cutout', label: 'Cut-out picture on warm backdrop' },
  { value: 'light', label: 'Light (cream)' },
]
const placementLabel = (p: string) => PLACEMENTS.find((x) => x.value === p)?.label ?? p

export function BannersAdminPage() {
  const toast = useToast()
  const [banners, setBanners] = useState<Banner[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [editing, setEditing] = useState<Banner | 'new' | null>(null)
  const [deleting, setDeleting] = useState<Banner | null>(null)
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    setError(null)
    try {
      setBanners(await api.banners())
    } catch (e) {
      setError(apiMessage(e, 'Could not load banners.', CONTENT))
    }
  }, [])
  useEffect(() => void load(), [load])

  const groups = useMemo(() => {
    const map = new Map<string, Banner[]>()
    for (const b of banners ?? []) map.set(b.placement, [...(map.get(b.placement) ?? []), b])
    return [...map.entries()]
  }, [banners])

  const remove = async () => {
    if (!deleting) return
    setBusy(true)
    try {
      await api.deleteBanner(deleting.id)
      toast.success('Banner deleted')
      setDeleting(null)
      await load()
    } catch (e) {
      toast.error('Could not delete', apiMessage(e, 'The banner could not be deleted.', CONTENT))
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <AdminPageHeader
        title="Banners"
        description="Promotional banners on the storefront. A home page section shows the live banners of its placement; schedule them with start and end dates."
        actions={
          <button className="btn btn-primary" onClick={() => setEditing('new')}>
            <Plus className="h-4 w-4" aria-hidden /> Add banner
          </button>
        }
      />
      {error ? (
        <ErrorState message={error} onRetry={load} />
      ) : !banners ? (
        <PageLoader label="Loading banners…" />
      ) : banners.length === 0 ? (
        <div className="card">
          <EmptyState icon={<LayoutTemplate className="h-8 w-8" />} title="No banners yet" description="Add a banner and pick where it appears." />
        </div>
      ) : (
        <div className="space-y-6">
          {groups.map(([placement, list]) => (
            <section key={placement} className="card overflow-hidden">
              <h2 className="border-b border-slate-100 bg-slate-50 px-5 py-3 text-sm font-bold text-navy-900">
                {placementLabel(placement)} <span className="ml-1 font-mono text-xs font-normal text-slate-400">{placement}</span>
              </h2>
              <ul className="divide-y divide-slate-100">
                {list.map((b) => {
                  const img = b.imageUrl ? safeUrl(b.imageUrl, 'image') : null
                  return (
                    <li key={b.id} className="flex flex-wrap items-center gap-4 px-5 py-3">
                      <span className="flex h-14 w-20 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-navy-900">
                        {img ? <img src={img} alt="" className="h-full w-full object-cover" /> : <LayoutTemplate className="h-5 w-5 text-navy-300" aria-hidden />}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="flex flex-wrap items-center gap-2 font-semibold text-navy-900">
                          {b.name} <StateBadge state={b.state} />
                        </p>
                        <p className="truncate text-sm text-slate-500">{b.title.replace(/\|/g, ' / ')}</p>
                        <p className="text-xs text-slate-400">
                          Order {b.sortOrder}
                          {b.startsAt && ` · from ${fmtDate(b.startsAt)}`}
                          {b.endsAt && ` · until ${fmtDate(b.endsAt)}`}
                        </p>
                      </div>
                      <div className="flex gap-1">
                        <button type="button" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-navy-900" onClick={() => setEditing(b)} aria-label={`Edit ${b.name}`}>
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button type="button" className="rounded-lg p-2 text-slate-500 hover:bg-red-50 hover:text-red-600" onClick={() => setDeleting(b)} aria-label={`Delete ${b.name}`}>
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </li>
                  )
                })}
              </ul>
            </section>
          ))}
        </div>
      )}

      {editing && (
        <BannerFormModal
          banner={editing === 'new' ? undefined : editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null)
            void load()
          }}
        />
      )}
      <ConfirmDialog
        open={!!deleting}
        title="Delete banner?"
        message={<>The banner “{deleting?.name}” is removed from the storefront straight away. To hide it for a while, edit it and untick “Show on the storefront” instead.</>}
        confirmLabel="Delete"
        danger
        busy={busy}
        onConfirm={() => void remove()}
        onCancel={() => setDeleting(null)}
      />
    </>
  )
}

function BannerFormModal({ banner, onClose, onSaved }: { banner?: Banner; onClose: () => void; onSaved: () => void }) {
  const toast = useToast()
  const [v, setV] = useState<SaveBannerInput>(() => ({
    placement: banner?.placement ?? 'home.promo',
    name: banner?.name ?? '',
    eyebrow: banner?.eyebrow,
    title: banner?.title ?? '',
    altTitle: banner?.altTitle,
    subtitle: banner?.subtitle,
    imageUrl: banner?.imageUrl,
    mobileImageUrl: banner?.mobileImageUrl,
    imageAlt: banner?.imageAlt,
    linkUrl: banner?.linkUrl,
    ctaText: banner?.ctaText,
    secondaryLinkUrl: banner?.secondaryLinkUrl,
    secondaryCtaText: banner?.secondaryCtaText,
    theme: banner?.theme ?? 'photo',
    accentColour: banner?.accentColour,
    priceSource: banner?.priceSource,
    sortOrder: banner?.sortOrder ?? 10,
    startsAt: banner?.startsAt ?? null,
    endsAt: banner?.endsAt ?? null,
    isActive: banner?.isActive ?? true,
    rowVersion: banner?.rowVersion,
  }))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const set = <K extends keyof SaveBannerInput>(k: K) => (value: SaveBannerInput[K]) => setV((x) => ({ ...x, [k]: value }))
  const customPlacement = !PLACEMENTS.some((p) => p.value === v.placement)

  const save = async (e: React.FormEvent) => {
    e.preventDefault()
    if (v.name.trim().length < 2) return setError('Enter a name of at least 2 characters (only admins see it).')
    if (!v.title.trim()) return setError('Enter the banner title.')
    setBusy(true)
    setError(null)
    try {
      if (banner) await api.updateBanner(banner.id, v)
      else await api.createBanner(v)
      toast.success(banner ? 'Banner saved' : 'Banner added', 'The storefront shows the change straight away.')
      onSaved()
    } catch (err) {
      setError(apiMessage(err, 'The banner could not be saved.', CONTENT))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      open
      onClose={busy ? () => {} : onClose}
      title={banner ? `Edit banner: ${banner.name}` : 'Add banner'}
      size="lg"
      footer={
        <>
          <button className="btn btn-outline" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button className="btn btn-primary" type="submit" form="banner-form" disabled={busy}>
            {busy && <Spinner className="h-4 w-4" />} Save
          </button>
        </>
      }
    >
      <form id="banner-form" onSubmit={save} className="space-y-4" noValidate>
        {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Name (admin only)" htmlFor="bn-name">
            <TextInput id="bn-name" value={v.name} onChange={set('name')} maxLength={100} />
          </Field>
          <Field label="Where it appears" htmlFor="bn-placement" hint={customPlacement ? 'Custom placement code (lower case).' : undefined}>
            <select
              id="bn-placement"
              className="input"
              value={customPlacement ? '__custom' : v.placement}
              onChange={(e) => set('placement')(e.target.value === '__custom' ? 'home.custom' : e.target.value)}
            >
              {PLACEMENTS.map((p) => (
                <option key={p.value} value={p.value}>
                  {p.label}
                </option>
              ))}
              <option value="__custom">Other placement…</option>
            </select>
            {customPlacement && <input className="input mt-2" value={v.placement} onChange={(e) => set('placement')(e.target.value.toLowerCase())} aria-label="Placement code" />}
          </Field>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Small text above the title" htmlFor="bn-eyebrow">
            <TextInput id="bn-eyebrow" value={v.eyebrow} onChange={set('eyebrow')} maxLength={80} />
          </Field>
          <Field label="Style" htmlFor="bn-theme">
            <select id="bn-theme" className="input" value={v.theme} onChange={(e) => set('theme')(e.target.value as BannerTheme)}>
              {THEMES.map((t) => (
                <option key={t.value} value={t.value}>
                  {t.label}
                </option>
              ))}
            </select>
          </Field>
        </div>
        <Field label="Title" htmlFor="bn-title" hint="Use | for a new line. {maxDiscount} shows the biggest live discount (main banner).">
          <TextInput id="bn-title" value={v.title} onChange={set('title')} maxLength={150} />
        </Field>
        {v.title.includes('{maxDiscount}') && (
          <Field label="Title when nothing is discounted" htmlFor="bn-alt">
            <TextInput id="bn-alt" value={v.altTitle} onChange={set('altTitle')} maxLength={150} />
          </Field>
        )}
        <Field label="Text" htmlFor="bn-subtitle" hint="**bold** is allowed.">
          <textarea id="bn-subtitle" className="input" rows={2} value={v.subtitle ?? ''} onChange={(e) => set('subtitle')(e.target.value)} maxLength={400} />
        </Field>
        <ImageField id="bn-image" label="Picture" value={v.imageUrl} onChange={set('imageUrl')} />
        <div className="grid gap-4 sm:grid-cols-2">
          <ImageField id="bn-mobile" label="Mobile picture (optional)" value={v.mobileImageUrl} onChange={set('mobileImageUrl')} hint="Main banner only." />
          <Field label="Picture description (for screen readers)" htmlFor="bn-alt-text">
            <TextInput id="bn-alt-text" value={v.imageAlt} onChange={set('imageAlt')} maxLength={200} />
          </Field>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Button text" htmlFor="bn-cta">
            <TextInput id="bn-cta" value={v.ctaText} onChange={set('ctaText')} maxLength={60} />
          </Field>
          <Field label="Link" htmlFor="bn-link" hint="e.g. /collections/home-kitchen">
            <TextInput id="bn-link" value={v.linkUrl} onChange={set('linkUrl')} placeholder="/products" />
          </Field>
          <Field label="Second link text (feature banner)" htmlFor="bn-cta2">
            <TextInput id="bn-cta2" value={v.secondaryCtaText} onChange={set('secondaryCtaText')} maxLength={60} />
          </Field>
          <Field label="Second link" htmlFor="bn-link2">
            <TextInput id="bn-link2" value={v.secondaryLinkUrl} onChange={set('secondaryLinkUrl')} />
          </Field>
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Live price (optional)" htmlFor="bn-price" hint="category:<slug> or product:<slug>">
            <TextInput id="bn-price" value={v.priceSource} onChange={(x) => set('priceSource')(x.toLowerCase())} placeholder="category:home-kitchen" />
          </Field>
          <Field label="Accent colour" htmlFor="bn-accent" hint="#rrggbb, feature banner">
            <div className="flex gap-2">
              <input type="color" aria-label="Pick accent colour" className="h-10 w-12 rounded border border-slate-200" value={v.accentColour ?? '#dc2626'} onChange={(e) => set('accentColour')(e.target.value)} />
              <TextInput id="bn-accent" value={v.accentColour} onChange={set('accentColour')} placeholder="#dc2626" maxLength={7} />
            </div>
          </Field>
          <Field label="Order" htmlFor="bn-sort" hint="Lower comes first.">
            <input id="bn-sort" type="number" className="input" value={v.sortOrder} onChange={(e) => set('sortOrder')(Number(e.target.value) || 0)} />
          </Field>
        </div>
        <ScheduleFields idPrefix="bn" startsAt={v.startsAt} endsAt={v.endsAt} onChange={(s) => setV((x) => ({ ...x, ...s }))} />
        <Checkbox id="bn-active" checked={v.isActive} onChange={set('isActive')} label="Show on the storefront" />
      </form>
    </Modal>
  )
}

/* ====================================================================== Home page builder */

const SECTION_TYPES: Array<{ value: HomeSectionType; label: string; help: string; items?: HomeSectionItemType[]; banners?: boolean; rule?: boolean }> = [
  { value: 'hero', label: 'Main banner', help: 'Shows the first live banner of its placement. Scene entries are the cut-out pictures (up to 3) and the quick links.', items: ['scene'], banners: true, rule: true },
  { value: 'category_strip', label: 'Category strip', help: 'Every top-level category. {categoryCount} in the title shows how many.' },
  { value: 'category_tiles', label: 'Category tiles', help: 'Picture tiles with a button. Style "contain" shows a cut-out picture.', items: ['tile'] },
  { value: 'product_row', label: 'Product row', help: 'A short row of products from the product rule (featured, sort, category, limit).', rule: true },
  { value: 'banner_pair', label: 'Promotional banners', help: 'The live banners of the placement side by side.', banners: true },
  { value: 'product_tabs', label: 'Best sellers by category', help: 'Best deals, one tab per category and new arrivals. Rule: limit.', rule: true },
  { value: 'feature_banner', label: 'Feature banner', help: 'One wide banner with spec and chip entries. Subtitle = heading above the chips.', items: ['spec', 'chip'], banners: true },
  { value: 'product_feed', label: 'Endless product feed', help: 'All products, loading more while scrolling. Rule: sort, pageSize.', rule: true },
  { value: 'seller_cta', label: 'Sell on VIENTo', help: 'Call-to-action for sellers with perk entries. {sellerCount} adds "N sellers are already selling."', items: ['perk'] },
  { value: 'testimonials', label: 'Testimonials', help: 'Title = name, subtitle = who they are, text = the quote. Rule {"demo":true} marks them as samples.', items: ['testimonial'], rule: true },
  { value: 'promise', label: 'Promise cards', help: 'Icon cards with a title and text.', items: ['perk'] },
  { value: 'support', label: 'Customer support', help: 'Contact cards. Text may use {{support.email}}, {{support.phone}} or {{support.hours}} from the settings.', items: ['contact'] },
  { value: 'trust_bar', label: 'Trust icons', help: 'Small icons with a title, text and colour.', items: ['trust'] },
  { value: 'rich_text', label: 'Free text', help: 'Title and Markdown text.', items: [] },
]
const typeInfo = (t: HomeSectionType) => SECTION_TYPES.find((x) => x.value === t)!

const ITEM_LABELS: Record<HomeSectionItemType, string> = {
  tile: 'Tile',
  scene: 'Scene picture',
  testimonial: 'Testimonial',
  perk: 'Card',
  spec: 'Spec',
  chip: 'Chip',
  contact: 'Contact card',
  trust: 'Trust icon',
  link: 'Link',
}

const sectionInput = (s: HomeSection, patch: Partial<SaveHomeSectionInput> = {}): SaveHomeSectionInput => ({
  type: s.type,
  name: s.name ?? s.type,
  eyebrow: s.eyebrow,
  title: s.title,
  subtitle: s.subtitle,
  body: s.body,
  linkUrl: s.linkUrl,
  linkText: s.linkText,
  placement: s.placement,
  sourceRule: s.sourceRule ?? null,
  isActive: s.isActive ?? true,
  startsAt: s.startsAt ?? null,
  endsAt: s.endsAt ?? null,
  items: s.items.map(({ id: _id, sortOrder: _sort, ...rest }) => rest),
  rowVersion: s.rowVersion,
  ...patch,
})

export function HomeSectionsAdminPage() {
  const toast = useToast()
  const [sections, setSections] = useState<HomeSection[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [editing, setEditing] = useState<HomeSection | 'new' | null>(null)
  const [deleting, setDeleting] = useState<HomeSection | null>(null)
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    setError(null)
    try {
      setSections(await api.sections())
    } catch (e) {
      setError(apiMessage(e, 'Could not load the home page sections.', CONTENT))
    }
  }, [])
  useEffect(() => void load(), [load])

  const move = async (index: number, delta: number) => {
    if (!sections) return
    const next = [...sections]
    const [moved] = next.splice(index, 1)
    next.splice(index + delta, 0, moved!)
    setSections(next)
    setBusy(true)
    try {
      setSections(await api.reorderSections(next.map((s) => s.id)))
    } catch (e) {
      toast.error('Could not reorder', apiMessage(e, 'The new order was not saved.', CONTENT))
      void load()
    } finally {
      setBusy(false)
    }
  }

  const toggle = async (s: HomeSection) => {
    setBusy(true)
    try {
      const saved = await api.updateSection(s.id, sectionInput(s, { isActive: !s.isActive }))
      setSections((list) => list?.map((x) => (x.id === s.id ? saved : x)) ?? null)
      toast.success(saved.isActive ? 'Section shown' : 'Section hidden')
    } catch (e) {
      toast.error('Could not change', apiMessage(e, 'The section was not saved.', CONTENT))
    } finally {
      setBusy(false)
    }
  }

  const remove = async () => {
    if (!deleting) return
    setBusy(true)
    try {
      await api.deleteSection(deleting.id)
      toast.success('Section deleted')
      setDeleting(null)
      await load()
    } catch (e) {
      toast.error('Could not delete', apiMessage(e, 'The section could not be deleted.', CONTENT))
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <AdminPageHeader
        title="Home page"
        description="The blocks of the storefront home page, top to bottom. Reorder, hide, edit or schedule them; changes are live straight away."
        actions={
          <>
            <a href="/" target="_blank" rel="noreferrer" className="btn btn-outline">
              <ExternalLink className="h-4 w-4" aria-hidden /> View home page
            </a>
            <button className="btn btn-primary" onClick={() => setEditing('new')}>
              <Plus className="h-4 w-4" aria-hidden /> Add section
            </button>
          </>
        }
      />
      {error ? (
        <ErrorState message={error} onRetry={load} />
      ) : !sections ? (
        <PageLoader label="Loading the home page…" />
      ) : sections.length === 0 ? (
        <div className="card">
          <EmptyState icon={<LayoutTemplate className="h-8 w-8" />} title="The home page is empty" description="Add a section to start building the home page." />
        </div>
      ) : (
        <ol className="card divide-y divide-slate-100">
          {sections.map((s, i) => (
            <li key={s.id} className={cn('flex flex-wrap items-center gap-3 px-4 py-3', !s.isActive && 'bg-slate-50/70')}>
              <span className="w-6 text-center text-xs font-bold text-slate-400">{i + 1}</span>
              <div className="flex flex-col">
                <button type="button" className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-navy-900 disabled:opacity-30" disabled={busy || i === 0} onClick={() => void move(i, -1)} aria-label={`Move ${s.name} up`}>
                  <ArrowUp className="h-3.5 w-3.5" />
                </button>
                <button type="button" className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-navy-900 disabled:opacity-30" disabled={busy || i === sections.length - 1} onClick={() => void move(i, 1)} aria-label={`Move ${s.name} down`}>
                  <ArrowDown className="h-3.5 w-3.5" />
                </button>
              </div>
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-center gap-2 font-semibold text-navy-900">
                  {s.name} <StateBadge state={s.state} />
                </p>
                <p className="text-xs text-slate-500">
                  {typeInfo(s.type)?.label ?? s.type}
                  {s.placement && ` · banners: ${s.placement}`}
                  {s.items.length > 0 && ` · ${s.items.length} entr${s.items.length === 1 ? 'y' : 'ies'}`}
                  {s.startsAt && ` · from ${fmtDate(s.startsAt)}`}
                  {s.endsAt && ` · until ${fmtDate(s.endsAt)}`}
                </p>
              </div>
              <div className="flex gap-1">
                <button type="button" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-navy-900" disabled={busy} onClick={() => void toggle(s)} aria-label={s.isActive ? `Hide ${s.name}` : `Show ${s.name}`} title={s.isActive ? 'Hide' : 'Show'}>
                  {s.isActive ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
                </button>
                <button type="button" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-navy-900" onClick={() => setEditing(s)} aria-label={`Edit ${s.name}`}>
                  <Pencil className="h-4 w-4" />
                </button>
                <button type="button" className="rounded-lg p-2 text-slate-500 hover:bg-red-50 hover:text-red-600" onClick={() => setDeleting(s)} aria-label={`Delete ${s.name}`}>
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </li>
          ))}
        </ol>
      )}

      {editing && (
        <SectionFormModal
          section={editing === 'new' ? undefined : editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null)
            void load()
          }}
        />
      )}
      <ConfirmDialog
        open={!!deleting}
        title="Delete section?"
        message={<>“{deleting?.name}” and its entries are removed from the home page. To hide it for a while, use the eye button instead.</>}
        confirmLabel="Delete"
        danger
        busy={busy}
        onConfirm={() => void remove()}
        onCancel={() => setDeleting(null)}
      />
    </>
  )
}

const blankItem = (itemType: HomeSectionItemType): HomeSectionItemInput => ({ itemType, isActive: true })

function SectionFormModal({ section, onClose, onSaved }: { section?: HomeSection; onClose: () => void; onSaved: () => void }) {
  const toast = useToast()
  const [v, setV] = useState<SaveHomeSectionInput>(() =>
    section ? sectionInput(section) : { type: 'product_row', name: '', isActive: true, items: [], sourceRule: { sort: 'newest', limit: 6 }, startsAt: null, endsAt: null },
  )
  const [ruleText, setRuleText] = useState(() => (v.sourceRule ? JSON.stringify(v.sourceRule, null, 2) : ''))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const info = typeInfo(v.type)
  const itemTypes = info.items ?? []
  const set = <K extends keyof SaveHomeSectionInput>(k: K) => (value: SaveHomeSectionInput[K]) => setV((x) => ({ ...x, [k]: value }))
  const setItem = (i: number, patch: Partial<HomeSectionItemInput>) => setV((x) => ({ ...x, items: x.items.map((it, j) => (j === i ? { ...it, ...patch } : it)) }))
  const moveItem = (i: number, delta: number) =>
    setV((x) => {
      const items = [...x.items]
      const [moved] = items.splice(i, 1)
      items.splice(i + delta, 0, moved!)
      return { ...x, items }
    })

  const save = async (e: React.FormEvent) => {
    e.preventDefault()
    if (v.name.trim().length < 2) return setError('Enter a name of at least 2 characters (only admins see it).')
    let sourceRule: SaveHomeSectionInput['sourceRule'] = null
    if (ruleText.trim()) {
      try {
        const parsed: unknown = JSON.parse(ruleText)
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error()
        sourceRule = parsed as SaveHomeSectionInput['sourceRule']
      } catch {
        return setError('The product rule must be a JSON object, e.g. { "sort": "newest", "limit": 6 }.')
      }
    }
    setBusy(true)
    setError(null)
    try {
      const input = { ...v, sourceRule }
      if (section) await api.updateSection(section.id, input)
      else await api.createSection(input)
      toast.success(section ? 'Section saved' : 'Section added', 'The home page shows the change straight away.')
      onSaved()
    } catch (err) {
      setError(apiMessage(err, 'The section could not be saved.', CONTENT))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      open
      onClose={busy ? () => {} : onClose}
      title={section ? `Edit section: ${section.name}` : 'Add home page section'}
      size="lg"
      footer={
        <>
          <button className="btn btn-outline" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button className="btn btn-primary" type="submit" form="section-form" disabled={busy}>
            {busy && <Spinner className="h-4 w-4" />} Save
          </button>
        </>
      }
    >
      <form id="section-form" onSubmit={save} className="space-y-4" noValidate>
        {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Type" htmlFor="hs-type" hint={info.help}>
            <select
              id="hs-type"
              className="input"
              value={v.type}
              onChange={(e) => {
                const type = e.target.value as HomeSectionType
                const allowed = typeInfo(type).items ?? []
                setV((x) => ({ ...x, type, items: x.items.filter((it) => allowed.includes(it.itemType)) }))
              }}
            >
              {SECTION_TYPES.map((t) => (
                <option key={t.value} value={t.value}>
                  {t.label}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Name (admin only)" htmlFor="hs-name">
            <TextInput id="hs-name" value={v.name} onChange={set('name')} maxLength={100} />
          </Field>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Small text above the title" htmlFor="hs-eyebrow">
            <TextInput id="hs-eyebrow" value={v.eyebrow} onChange={set('eyebrow')} maxLength={80} />
          </Field>
          <Field label="Title" htmlFor="hs-title">
            <TextInput id="hs-title" value={v.title} onChange={set('title')} maxLength={200} />
          </Field>
        </div>
        <Field label="Subtitle" htmlFor="hs-subtitle">
          <TextInput id="hs-subtitle" value={v.subtitle} onChange={set('subtitle')} maxLength={400} />
        </Field>
        {v.type === 'rich_text' && (
          <Field label="Text (Markdown)" htmlFor="hs-body" hint="## heading, - list, **bold**, [link](/path)">
            <textarea id="hs-body" className="input font-mono text-sm" rows={8} value={v.body ?? ''} onChange={(e) => set('body')(e.target.value)} />
          </Field>
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Link text" htmlFor="hs-link-text">
            <TextInput id="hs-link-text" value={v.linkText} onChange={set('linkText')} maxLength={60} />
          </Field>
          <Field label="Link" htmlFor="hs-link">
            <TextInput id="hs-link" value={v.linkUrl} onChange={set('linkUrl')} placeholder="/products" />
          </Field>
        </div>
        {info.banners && (
          <Field label="Banner placement" htmlFor="hs-placement" hint="Manage these banners on the Banners page.">
            <input id="hs-placement" list="hs-placements" className="input" value={v.placement ?? ''} onChange={(e) => set('placement')(e.target.value.toLowerCase())} />
            <datalist id="hs-placements">
              {PLACEMENTS.map((p) => (
                <option key={p.value} value={p.value}>
                  {p.label}
                </option>
              ))}
            </datalist>
          </Field>
        )}
        {info.rule && (
          <Field label="Product rule (JSON)" htmlFor="hs-rule" hint='Keys: featured, sort (newest, discount, price_asc, price_desc, rating), category (slug), inStock, limit, pageSize, showMaxDiscount, demo.'>
            <textarea id="hs-rule" className="input font-mono text-xs" rows={3} value={ruleText} onChange={(e) => setRuleText(e.target.value)} placeholder='{ "sort": "newest", "limit": 6 }' />
          </Field>
        )}
        <ScheduleFields idPrefix="hs" startsAt={v.startsAt} endsAt={v.endsAt} onChange={(s) => setV((x) => ({ ...x, ...s }))} />
        <Checkbox id="hs-active" checked={v.isActive} onChange={set('isActive')} label="Show on the home page" />

        {itemTypes.length > 0 && (
          <fieldset className="rounded-xl border border-slate-200 p-4">
            <legend className="px-1 text-sm font-bold text-navy-900">Entries</legend>
            {v.items.length === 0 && <p className="text-sm text-slate-500">No entries yet.</p>}
            <ol className="space-y-3">
              {v.items.map((it, i) => (
                <li key={i} className={cn('rounded-lg border border-slate-200 p-3', !it.isActive && 'opacity-60')}>
                  <div className="mb-2 flex flex-wrap items-center gap-2">
                    <span className="text-xs font-bold text-slate-400">{i + 1}</span>
                    <select className="input w-auto py-1 text-sm" value={it.itemType} onChange={(e) => setItem(i, { itemType: e.target.value as HomeSectionItemType })} aria-label={`Entry ${i + 1} type`}>
                      {itemTypes.map((t) => (
                        <option key={t} value={t}>
                          {ITEM_LABELS[t]}
                        </option>
                      ))}
                    </select>
                    <label className="ml-auto inline-flex items-center gap-1 text-xs text-slate-600">
                      <input type="checkbox" checked={it.isActive} onChange={(e) => setItem(i, { isActive: e.target.checked })} /> Shown
                    </label>
                    <button type="button" className="rounded p-1 text-slate-400 hover:bg-slate-100 disabled:opacity-30" disabled={i === 0} onClick={() => moveItem(i, -1)} aria-label={`Move entry ${i + 1} up`}>
                      <ArrowUp className="h-3.5 w-3.5" />
                    </button>
                    <button type="button" className="rounded p-1 text-slate-400 hover:bg-slate-100 disabled:opacity-30" disabled={i === v.items.length - 1} onClick={() => moveItem(i, 1)} aria-label={`Move entry ${i + 1} down`}>
                      <ArrowDown className="h-3.5 w-3.5" />
                    </button>
                    <button type="button" className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600" onClick={() => setV((x) => ({ ...x, items: x.items.filter((_, j) => j !== i) }))} aria-label={`Remove entry ${i + 1}`}>
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <ItemFields index={i} item={it} onChange={(patch) => setItem(i, patch)} />
                </li>
              ))}
            </ol>
            <div className="mt-3 flex flex-wrap gap-2">
              {itemTypes.map((t) => (
                <button key={t} type="button" className="btn btn-outline btn-sm" onClick={() => setV((x) => ({ ...x, items: [...x.items, blankItem(t)] }))}>
                  <Plus className="h-3.5 w-3.5" aria-hidden /> {ITEM_LABELS[t]}
                </button>
              ))}
            </div>
          </fieldset>
        )}
      </form>
    </Modal>
  )
}

/** The fields an entry type uses. */
function ItemFields({ index, item, onChange }: { index: number; item: HomeSectionItemInput; onChange: (patch: Partial<HomeSectionItemInput>) => void }) {
  const id = (k: string) => `item-${index}-${k}`
  const t = item.itemType
  const uses = {
    subtitle: t !== 'chip' && t !== 'scene' && t !== 'link',
    body: t === 'testimonial' || t === 'contact',
    image: t === 'tile' || t === 'scene',
    link: t === 'tile' || t === 'scene' || t === 'link',
    cta: t === 'tile',
    icon: ['perk', 'spec', 'chip', 'contact', 'trust'].includes(t),
    colour: t === 'trust',
    variant: t === 'tile',
  }
  const titleLabel = t === 'testimonial' ? 'Name' : t === 'spec' ? 'Value' : 'Title'
  const subtitleLabel = t === 'testimonial' ? 'Who they are' : t === 'spec' ? 'Label' : 'Text'
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <Field label={titleLabel} htmlFor={id('title')}>
        <TextInput id={id('title')} value={item.title} onChange={(x) => onChange({ title: x })} maxLength={150} />
      </Field>
      {uses.subtitle && (
        <Field label={subtitleLabel} htmlFor={id('subtitle')}>
          <TextInput id={id('subtitle')} value={item.subtitle} onChange={(x) => onChange({ subtitle: x })} maxLength={300} />
        </Field>
      )}
      {uses.body && (
        <div className="sm:col-span-2">
          <Field label={t === 'testimonial' ? 'Quote' : 'Value (may use {{support.email}})'} htmlFor={id('body')}>
            <textarea id={id('body')} className="input" rows={2} value={item.body ?? ''} onChange={(e) => onChange({ body: e.target.value })} maxLength={1000} />
          </Field>
        </div>
      )}
      {uses.image && (
        <div className="sm:col-span-2">
          <ImageField id={id('image')} label="Picture" value={item.imageUrl} onChange={(x) => onChange({ imageUrl: x })} />
        </div>
      )}
      {uses.image && (
        <Field label="Picture description" htmlFor={id('alt')}>
          <TextInput id={id('alt')} value={item.imageAlt} onChange={(x) => onChange({ imageAlt: x })} maxLength={200} />
        </Field>
      )}
      {uses.link && (
        <Field label="Link" htmlFor={id('link')}>
          <TextInput id={id('link')} value={item.linkUrl} onChange={(x) => onChange({ linkUrl: x })} placeholder="/collections/..." />
        </Field>
      )}
      {uses.cta && (
        <Field label="Button text" htmlFor={id('cta')}>
          <TextInput id={id('cta')} value={item.ctaText} onChange={(x) => onChange({ ctaText: x })} maxLength={60} />
        </Field>
      )}
      {uses.variant && (
        <Field label="Picture style" htmlFor={id('variant')}>
          <select id={id('variant')} className="input" value={item.variant ?? 'cover'} onChange={(e) => onChange({ variant: e.target.value })}>
            <option value="cover">Photo filling the tile</option>
            <option value="contain">Cut-out picture on gold</option>
          </select>
        </Field>
      )}
      {uses.icon && (
        <Field label="Icon" htmlFor={id('icon')}>
          <div className="flex items-center gap-2">
            <select id={id('icon')} className="input" value={item.iconKey ?? ''} onChange={(e) => onChange({ iconKey: e.target.value || undefined })}>
              <option value="">(none)</option>
              {CONTENT_ICON_KEYS.map((k) => (
                <option key={k} value={k}>
                  {k}
                </option>
              ))}
            </select>
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-navy-900 text-gold-300">
              <ContentIcon name={item.iconKey} className="h-4 w-4" />
            </span>
          </div>
        </Field>
      )}
      {uses.colour && (
        <Field label="Colour" htmlFor={id('colour')}>
          <div className="flex gap-2">
            <input type="color" aria-label="Pick colour" className="h-10 w-12 rounded border border-slate-200" value={item.colour ?? '#0b1f45'} onChange={(e) => onChange({ colour: e.target.value })} />
            <TextInput id={id('colour')} value={item.colour} onChange={(x) => onChange({ colour: x })} placeholder="#db2777" maxLength={7} />
          </div>
        </Field>
      )}
    </div>
  )
}

/* ====================================================================== CMS pages */

const GROUPS: Array<{ value: PageGroup; label: string; url: (slug: string) => string }> = [
  { value: 'policy', label: 'Policy (listed in the policies menu)', url: (s) => `/policies/${s}` },
  { value: 'info', label: 'Information', url: (s) => (s === 'about' ? '/about' : `/pages/${s}`) },
  { value: 'help', label: 'Help (### headings become questions)', url: (s) => `/pages/${s}` },
]
const pageUrl = (p: Pick<CmsPage, 'slug' | 'pageGroup'>) => (GROUPS.find((g) => g.value === p.pageGroup) ?? GROUPS[1]!).url(p.slug)

export function PagesAdminPage() {
  const toast = useToast()
  const [pages, setPages] = useState<CmsPage[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [editing, setEditing] = useState<CmsPage | 'new' | null>(null)
  const [deleting, setDeleting] = useState<CmsPage | null>(null)
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    setError(null)
    try {
      setPages(await api.pages())
    } catch (e) {
      setError(apiMessage(e, 'Could not load pages.', CONTENT))
    }
  }, [])
  useEffect(() => void load(), [load])

  const open = async (p: CmsPage) => {
    try {
      setEditing(await api.page(p.id))
    } catch (e) {
      toast.error('Could not open', apiMessage(e, 'The page could not be loaded.', CONTENT))
    }
  }

  const remove = async () => {
    if (!deleting) return
    setBusy(true)
    try {
      await api.deletePage(deleting.id)
      toast.success('Page deleted')
      setDeleting(null)
      await load()
    } catch (e) {
      toast.error('Could not delete', apiMessage(e, 'The page could not be deleted.', CONTENT))
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <AdminPageHeader
        title="Pages"
        description="About, policies, FAQ and other static pages. Pages linked from the site footer can be edited or unpublished but not deleted."
        actions={
          <button className="btn btn-primary" onClick={() => setEditing('new')}>
            <Plus className="h-4 w-4" aria-hidden /> Add page
          </button>
        }
      />
      {error ? (
        <ErrorState message={error} onRetry={load} />
      ) : !pages ? (
        <PageLoader label="Loading pages…" />
      ) : pages.length === 0 ? (
        <div className="card">
          <EmptyState icon={<FileText className="h-8 w-8" />} title="No pages yet" description="Add the About, policy and FAQ pages." />
        </div>
      ) : (
        <div className="card overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left text-xs font-semibold text-slate-500 uppercase">
              <tr>
                <th className="px-4 py-3">Page</th>
                <th className="px-4 py-3">Address</th>
                <th className="px-4 py-3">Group</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Updated</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {pages.map((p) => (
                <tr key={p.id}>
                  <td className="px-4 py-3 font-semibold text-navy-900">
                    {p.title} {p.isSystem && <span className="ml-1 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-500">Footer</span>}
                  </td>
                  <td className="px-4 py-3">
                    <a href={pageUrl(p)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-mono text-xs text-navy-700 hover:underline">
                      {pageUrl(p)} <ExternalLink className="h-3 w-3" aria-hidden />
                    </a>
                  </td>
                  <td className="px-4 py-3 text-slate-500 capitalize">{p.pageGroup}</td>
                  <td className="px-4 py-3">
                    <StateBadge state={p.isPublished ? 'live' : 'inactive'} />
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-500">{fmtDate(p.updatedAt)}</td>
                  <td className="px-4 py-3 text-right whitespace-nowrap">
                    <button type="button" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-navy-900" onClick={() => void open(p)} aria-label={`Edit ${p.title}`}>
                      <Pencil className="h-4 w-4" />
                    </button>
                    {!p.isSystem && (
                      <button type="button" className="rounded-lg p-2 text-slate-500 hover:bg-red-50 hover:text-red-600" onClick={() => setDeleting(p)} aria-label={`Delete ${p.title}`}>
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {editing && (
        <PageFormModal
          page={editing === 'new' ? undefined : editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null)
            void load()
          }}
        />
      )}
      <ConfirmDialog
        open={!!deleting}
        title="Delete page?"
        message={<>“{deleting?.title}” is deleted and its address stops working.</>}
        confirmLabel="Delete"
        danger
        busy={busy}
        onConfirm={() => void remove()}
        onCancel={() => setDeleting(null)}
      />
    </>
  )
}

const slugify = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80)

function PageFormModal({ page, onClose, onSaved }: { page?: CmsPage; onClose: () => void; onSaved: () => void }) {
  const toast = useToast()
  const [v, setV] = useState<SavePageInput>(() => ({
    slug: page?.slug ?? '',
    title: page?.title ?? '',
    metaDescription: page?.metaDescription,
    body: page?.body ?? '',
    pageGroup: page?.pageGroup ?? 'info',
    sortOrder: page?.sortOrder ?? 0,
    isPublished: page?.isPublished ?? false,
    rowVersion: page?.rowVersion,
  }))
  const [preview, setPreview] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const set = <K extends keyof SavePageInput>(k: K) => (value: SavePageInput[K]) => setV((x) => ({ ...x, [k]: value }))

  const save = async (e: React.FormEvent) => {
    e.preventDefault()
    if (v.title.trim().length < 2) return setError('Enter a title of at least 2 characters.')
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(v.slug)) return setError('Use lower-case letters, digits and single hyphens for the address.')
    if (!v.body.trim()) return setError('Write the page text.')
    setBusy(true)
    setError(null)
    try {
      if (page) await api.updatePage(page.id, v)
      else await api.createPage(v)
      toast.success(page ? 'Page saved' : 'Page added', v.isPublished ? `Live at ${pageUrl(v)}` : 'Saved as a draft (not published).')
      onSaved()
    } catch (err) {
      setError(apiMessage(err, 'The page could not be saved.', CONTENT))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      open
      onClose={busy ? () => {} : onClose}
      title={page ? `Edit page: ${page.title}` : 'Add page'}
      size="lg"
      footer={
        <>
          <button className="btn btn-outline" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button className="btn btn-primary" type="submit" form="page-form" disabled={busy}>
            {busy && <Spinner className="h-4 w-4" />} Save
          </button>
        </>
      }
    >
      <form id="page-form" onSubmit={save} className="space-y-4" noValidate>
        {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Title" htmlFor="pg-title">
            <input
              id="pg-title"
              className="input"
              value={v.title}
              maxLength={150}
              onChange={(e) => {
                const title = e.target.value
                setV((x) => ({ ...x, title, slug: page || x.slug !== slugify(x.title) ? x.slug : slugify(title) }))
              }}
            />
          </Field>
          <Field label="Address" htmlFor="pg-slug" hint={page?.isSystem ? 'Linked from the footer: cannot change.' : `Shown at ${pageUrl(v)}`}>
            <input id="pg-slug" className="input font-mono" value={v.slug} disabled={!!page?.isSystem} onChange={(e) => set('slug')(e.target.value.toLowerCase())} maxLength={80} />
          </Field>
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Group" htmlFor="pg-group">
            <select id="pg-group" className="input" value={v.pageGroup} onChange={(e) => set('pageGroup')(e.target.value as PageGroup)}>
              {GROUPS.map((g) => (
                <option key={g.value} value={g.value}>
                  {g.label}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Order in its group" htmlFor="pg-sort">
            <input id="pg-sort" type="number" className="input" value={v.sortOrder} onChange={(e) => set('sortOrder')(Number(e.target.value) || 0)} />
          </Field>
          <div className="flex items-end pb-2">
            <Checkbox id="pg-published" checked={v.isPublished} onChange={set('isPublished')} label="Published" />
          </div>
        </div>
        <Field label="Search engine description" htmlFor="pg-meta" hint="One or two sentences shown by Google.">
          <input id="pg-meta" className="input" value={v.metaDescription ?? ''} onChange={(e) => set('metaDescription')(e.target.value)} maxLength={300} />
        </Field>
        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <label htmlFor="pg-body" className="text-sm font-medium text-navy-900">
              Text (Markdown)
            </label>
            <div className="flex gap-1 text-xs" role="tablist">
              {(['Write', 'Preview'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  role="tab"
                  aria-selected={(t === 'Preview') === preview}
                  onClick={() => setPreview(t === 'Preview')}
                  className={cn('rounded-md px-3 py-1 font-semibold', (t === 'Preview') === preview ? 'bg-navy-900 text-white' : 'text-slate-600 hover:bg-slate-100')}
                >
                  {t}
                </button>
              ))}
            </div>
          </div>
          {preview ? (
            <div className="max-h-[50vh] min-h-48 overflow-y-auto rounded-xl border border-slate-200 p-5">
              <h1 className="text-2xl font-extrabold">{v.title}</h1>
              <Markdown source={v.body} faq={v.pageGroup === 'help'} className="mt-4" />
            </div>
          ) : (
            <textarea id="pg-body" className="input min-h-72 font-mono text-sm" value={v.body} onChange={(e) => set('body')(e.target.value)} />
          )}
          <p className="mt-1 text-xs text-slate-500">## heading · ### sub-heading (a question on help pages) · - list · **bold** · *italic* · [link](/path) · ![picture](/images/x.jpg) · &gt; note</p>
        </div>
      </form>
    </Modal>
  )
}

/* ====================================================================== Settings */

const GROUP_TITLES: Record<string, string> = {
  store: 'Storefront',
  support: 'Customer support',
  company: 'Company',
  whatsapp: 'WhatsApp',
  login: 'Login OTP',
  social: 'Social media',
  operations: 'Operations (private)',
}

export function SettingsAdminPage() {
  const toast = useToast()
  const [settings, setSettings] = useState<PlatformSetting[] | null>(null)
  const [draft, setDraft] = useState<Record<string, string>>({})
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    setError(null)
    try {
      const list = await api.settings()
      setSettings(list)
      setDraft(Object.fromEntries(list.map((s) => [s.key, s.value])))
    } catch (e) {
      setError(apiMessage(e, 'Could not load settings.', SETTINGS))
    }
  }, [])
  useEffect(() => void load(), [load])

  const changed = (settings ?? []).filter((s) => (draft[s.key] ?? '') !== s.value)
  const groups = useMemo(() => {
    const map = new Map<string, PlatformSetting[]>()
    for (const s of settings ?? []) map.set(s.group, [...(map.get(s.group) ?? []), s])
    return [...map.entries()]
  }, [settings])

  const save = async () => {
    if (changed.length === 0) return
    setBusy(true)
    try {
      const list = await api.updateSettings(changed.map((s) => ({ key: s.key, value: draft[s.key] ?? '', rowVersion: s.rowVersion })))
      setSettings(list)
      setDraft(Object.fromEntries(list.map((s) => [s.key, s.value])))
      void refreshSiteSettings()
      toast.success('Settings saved', `${changed.length} setting${changed.length === 1 ? '' : 's'} updated.`)
    } catch (e) {
      toast.error('Could not save', apiMessage(e, 'The settings were not saved.', SETTINGS))
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <AdminPageHeader
        title="Settings"
        description="Contact details, announcement bar, WhatsApp and social links shown on the storefront. Private settings are only visible here."
        actions={
          <button className="btn btn-primary" onClick={() => void save()} disabled={busy || changed.length === 0}>
            {busy ? <Spinner className="h-4 w-4" /> : <Settings2 className="h-4 w-4" aria-hidden />} Save {changed.length > 0 && `(${changed.length})`}
          </button>
        }
      />
      {error ? (
        <ErrorState message={error} onRetry={load} />
      ) : !settings ? (
        <PageLoader label="Loading settings…" />
      ) : (
        <div className="space-y-6">
          {groups.map(([group, list]) => (
            <section key={group} className="card p-5 sm:p-6">
              <h2 className="text-base font-bold text-navy-900">{GROUP_TITLES[group] ?? group}</h2>
              <div className="mt-4 grid gap-5 lg:grid-cols-2">
                {list.map((s) => {
                  const id = `setting-${s.key.replace(/\./g, '-')}`
                  const value = draft[s.key] ?? ''
                  const setValue = (x: string) => setDraft((d) => ({ ...d, [s.key]: x }))
                  const hint = `${s.description ?? ''}${s.isPublic ? '' : ' (private)'}`.trim()
                  return (
                    <div key={s.key} className={cn(s.valueType === 'multiline' && 'lg:col-span-2')}>
                      {s.valueType === 'bool' ? (
                        <div>
                          <Checkbox id={id} checked={value === 'true'} onChange={(on) => setValue(on ? 'true' : 'false')} label={s.label} />
                          {hint && <p className="mt-1 text-xs text-slate-500">{hint}</p>}
                        </div>
                      ) : (
                        <Field label={s.label} htmlFor={id} hint={hint || undefined}>
                          {s.valueType === 'multiline' ? (
                            <textarea id={id} className="input" rows={5} value={value} onChange={(e) => setValue(e.target.value)} />
                          ) : (
                            <input
                              id={id}
                              className="input"
                              type={s.valueType === 'email' ? 'email' : s.valueType === 'url' ? 'url' : s.valueType === 'int' ? 'number' : s.valueType === 'phone' ? 'tel' : 'text'}
                              value={value}
                              onChange={(e) => setValue(e.target.value)}
                            />
                          )}
                        </Field>
                      )}
                      {value !== s.value && <p className="mt-1 text-xs font-semibold text-amber-700">Not saved yet</p>}
                    </div>
                  )
                })}
              </div>
            </section>
          ))}
        </div>
      )}
    </>
  )
}
