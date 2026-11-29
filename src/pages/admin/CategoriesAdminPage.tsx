import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowDown, ArrowUp, ExternalLink, Eye, EyeOff, Pencil, Plus, SlidersHorizontal, Trash2 } from 'lucide-react'
import { AdminPageHeader } from '@/components/layout/AdminLayout'
import { CATEGORY_COLORS, CATEGORY_ICON_MAP, CategoryBubble } from '@/components/marketplace'
import { ErrorState, Field, Modal, PageLoader, Spinner } from '@/components/ui'
import { useCatalog } from '@/context/StoreContext'
import { useToast } from '@/context/ToastContext'
import { isApiError } from '@/lib/apiError'
import { cn, slugify } from '@/lib/format'
import { adminCatalogService as api } from '@/services/catalogService'
import { CATEGORY_ICONS, type CategoryIcon } from '@/types'
import { GST_RATES, type ApiCategory, type Attribute, type CategoryAttribute, type SaveCategoryRequest } from '@/types/catalog'
import { apiMessage } from './ProductsAdminPage'

/* ======================================================================
   /admin/categories: category tree and category attributes (API, needs catalog.manage)
   ====================================================================== */

const PERMISSION = 'catalog.manage'
const FALLBACK_COLOUR = '#0b1f45'
const iconOf = (key?: string): CategoryIcon => ((CATEGORY_ICONS as readonly string[]).includes(key ?? '') ? (key as CategoryIcon) : 'shopping-bag')
const bubble = (c: ApiCategory) => ({ icon: iconOf(c.iconKey), color: c.colour ?? FALLBACK_COLOUR })

/** The full save body for a category, so a one-field change (active, order) keeps every other value. */
const toRequest = (c: ApiCategory, patch: Partial<SaveCategoryRequest> = {}): SaveCategoryRequest => ({
  parentId: c.parentId,
  name: c.name,
  slug: c.slug,
  description: c.description,
  iconKey: c.iconKey,
  imageUrl: c.imageUrl,
  colour: c.colour,
  sortOrder: c.sortOrder,
  isActive: c.isActive,
  commissionPercent: c.commissionPercent,
  defaultHsnCode: c.defaultHsnCode,
  defaultGstRate: c.defaultGstRate,
  rowVersion: c.rowVersion,
  ...patch,
})

type Editing = { category?: ApiCategory; parent?: ApiCategory } | null

export default function CategoriesAdminPage() {
  const catalog = useCatalog()
  const toast = useToast()
  const [categories, setCategories] = useState<ApiCategory[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [editing, setEditing] = useState<Editing>(null)
  const [attributesOf, setAttributesOf] = useState<ApiCategory | null>(null)
  const [busyId, setBusyId] = useState<number | null>(null)

  const load = useCallback(async () => {
    setError(null)
    try {
      setCategories(await api.categories())
    } catch (e) {
      setError(apiMessage(e, 'Could not load categories.', PERMISSION))
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  /** After any change: reload this list and the storefront menus. */
  const refresh = async () => {
    await load()
    void catalog.reload()
  }

  if (error) return <ErrorState message={error} onRetry={load} />
  if (!categories) return <PageLoader label="Loading categories…" />

  const childrenOf = (id?: number) => categories.filter((c) => c.parentId === id).sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name))
  const run = async (id: number, fn: () => Promise<unknown>, success?: [string, string]) => {
    setBusyId(id)
    try {
      await fn()
      if (success) toast.success(...success)
      await refresh()
    } catch (e) {
      toast.error('Update failed', apiMessage(e, 'Please try again.', PERMISSION))
      await load()
    } finally {
      setBusyId(null)
    }
  }

  /** Swap display order with the sibling above or below. */
  const move = (c: ApiCategory, dir: -1 | 1) => {
    const siblings = childrenOf(c.parentId)
    const i = siblings.findIndex((s) => s.id === c.id)
    const other = siblings[i + dir]
    if (!other) return
    // Equal sort orders would not swap; spread them first.
    const a = other.sortOrder === c.sortOrder ? i + dir : other.sortOrder
    const b = other.sortOrder === c.sortOrder ? i : c.sortOrder
    void run(c.id, async () => {
      await api.updateCategory(c.id, toRequest(c, { sortOrder: a }))
      await api.updateCategory(other.id, toRequest(other, { sortOrder: b }))
    })
  }

  // Tree order: parents followed by their children.
  const ordered: ApiCategory[] = []
  const walk = (parent?: number) =>
    childrenOf(parent).forEach((c) => {
      ordered.push(c)
      walk(c.id)
    })
  walk(undefined)

  const top = categories.filter((c) => !c.parentId)

  return (
    <>
      <AdminPageHeader
        title="Categories"
        description={`${top.filter((c) => c.isActive).length} visible top-level categories · ${categories.length} in total, up to 3 levels. Products are listed in the lowest level only.`}
        actions={
          <button className="btn btn-primary" onClick={() => setEditing({})}>
            <Plus className="h-4 w-4" aria-hidden /> Add top-level category
          </button>
        }
      />

      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left text-xs text-slate-500">
              <tr>
                <th className="w-20 px-5 py-3 font-medium">Order</th>
                <th className="px-5 py-3 font-medium">Category</th>
                <th className="px-5 py-3 text-right font-medium">Products</th>
                <th className="px-5 py-3 text-right font-medium">Commission</th>
                <th className="px-5 py-3 font-medium">Storefront</th>
                <th className="px-5 py-3 text-right font-medium">
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {ordered.map((c) => {
                const siblings = childrenOf(c.parentId)
                const index = siblings.findIndex((s) => s.id === c.id)
                const canHaveChildren = c.depth < 2 && (c.productCount ?? 0) === 0
                return (
                  <tr key={c.id} className={cn('hover:bg-slate-50/70', !c.isActive && 'bg-slate-50/60 text-slate-400')}>
                    <td className="px-5 py-3">
                      <div className="flex gap-0.5">
                        <button type="button" className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-navy-900 disabled:opacity-30" disabled={index === 0 || busyId !== null} onClick={() => move(c, -1)} aria-label={`Move ${c.name} up`}>
                          <ArrowUp className="h-4 w-4" />
                        </button>
                        <button type="button" className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-navy-900 disabled:opacity-30" disabled={index === siblings.length - 1 || busyId !== null} onClick={() => move(c, 1)} aria-label={`Move ${c.name} down`}>
                          <ArrowDown className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                    <td className="px-5 py-3">
                      <div className={cn('flex min-w-64 items-center gap-3', !c.isActive && 'opacity-60')} style={{ paddingLeft: `${c.depth * 1.75}rem` }}>
                        {c.depth > 0 && <span className="text-slate-300" aria-hidden>└</span>}
                        <CategoryBubble category={bubble(c)} size="sm" />
                        <div className="min-w-0">
                          <p className="font-semibold text-navy-900">
                            {c.name}
                            {!c.isLeaf && <span className="ml-1.5 text-xs font-normal text-slate-400">({childrenOf(c.id).length} sub-categories)</span>}
                          </p>
                          <p className="line-clamp-1 max-w-md text-xs text-slate-500">
                            <span className="font-mono">{c.slug}</span>
                            {c.description ? ` · ${c.description}` : ''}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-5 py-3 text-right tabular-nums">
                      <span className="font-semibold">{c.liveProductCount}</span>
                      <span className="block text-xs text-slate-400">live{c.isLeaf ? ` · ${c.productCount ?? 0} total` : ''}</span>
                    </td>
                    <td className="px-5 py-3 text-right tabular-nums text-slate-600">{c.commissionPercent !== undefined && c.commissionPercent !== null ? `${c.commissionPercent}%` : '-'}</td>
                    <td className="px-5 py-3 whitespace-nowrap">
                      <button
                        type="button"
                        disabled={busyId === c.id}
                        onClick={() =>
                          run(
                            c.id,
                            () => api.updateCategory(c.id, toRequest(c, { isActive: !c.isActive })),
                            c.isActive ? ['Category hidden', `${c.name}, its sub-categories and products are hidden from the store.`] : ['Category visible', `${c.name} is now on the store.`],
                          )
                        }
                        className={cn('inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ring-1 transition', c.isActive ? 'bg-emerald-50 text-emerald-700 ring-emerald-200 hover:bg-emerald-100' : 'bg-slate-100 text-slate-600 ring-slate-300 hover:bg-slate-200')}
                        aria-label={`${c.name} is ${c.isActive ? 'visible' : 'hidden'}. Toggle`}
                      >
                        {busyId === c.id ? <Spinner className="h-3.5 w-3.5" /> : c.isActive ? <Eye className="h-3.5 w-3.5" aria-hidden /> : <EyeOff className="h-3.5 w-3.5" aria-hidden />}
                        {c.isActive ? 'Visible' : 'Hidden'}
                      </button>
                    </td>
                    <td className="px-5 py-3">
                      <div className="flex justify-end gap-1">
                        {canHaveChildren && (
                          <button type="button" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-navy-900" onClick={() => setEditing({ parent: c })} aria-label={`Add a sub-category under ${c.name}`} title="Add sub-category">
                            <Plus className="h-4 w-4" />
                          </button>
                        )}
                        <button type="button" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-navy-900" onClick={() => setAttributesOf(c)} aria-label={`Attributes of ${c.name}`} title="Attributes">
                          <SlidersHorizontal className="h-4 w-4" />
                        </button>
                        {c.isActive && (
                          <Link to={`/collections/${c.slug}`} target="_blank" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-navy-900" aria-label={`View ${c.name} in store`} title="View in store">
                            <ExternalLink className="h-4 w-4" />
                          </Link>
                        )}
                        <button type="button" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-navy-900" onClick={() => setEditing({ category: c })} aria-label={`Edit ${c.name}`} title="Edit">
                          <Pencil className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </div>

      {editing && (
        <CategoryFormModal
          category={editing.category}
          parent={editing.parent ?? categories.find((c) => c.id === editing.category?.parentId)}
          siblings={childrenOf(editing.parent?.id ?? editing.category?.parentId)}
          onClose={() => setEditing(null)}
          onSaved={() => void refresh()}
        />
      )}
      {attributesOf && <CategoryAttributesModal category={attributesOf} onClose={() => setAttributesOf(null)} />}
    </>
  )
}

/* ---------------------------------------------------------------------- create / edit */

function CategoryFormModal({ category, parent, siblings, onClose, onSaved }: { category?: ApiCategory; parent?: ApiCategory; siblings: ApiCategory[]; onClose: () => void; onSaved: () => void }) {
  const toast = useToast()
  const [v, setV] = useState(() => ({
    name: category?.name ?? '',
    slug: category?.slug ?? '',
    description: category?.description ?? '',
    iconKey: category?.iconKey ?? parent?.iconKey ?? 'shopping-bag',
    colour: category?.colour ?? parent?.colour ?? CATEGORY_COLORS[0]!,
    imageUrl: category?.imageUrl ?? '',
    sortOrder: String(category?.sortOrder ?? (siblings.length ? Math.max(...siblings.map((s) => s.sortOrder)) + 1 : 1)),
    commissionPercent: category?.commissionPercent?.toString() ?? '',
    defaultHsnCode: category?.defaultHsnCode ?? '',
    defaultGstRate: category?.defaultGstRate?.toString() ?? '',
    isActive: category?.isActive ?? true,
  }))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const set = <K extends keyof typeof v>(k: K) => (value: (typeof v)[K]) => setV((x) => ({ ...x, [k]: value }))

  const num = (s: string) => (s.trim() === '' ? undefined : Number(s))

  const save = async (e: React.FormEvent) => {
    e.preventDefault()
    const errs: Record<string, string> = {}
    if (v.name.trim().length < 2) errs.name = 'Enter at least 2 characters.'
    const commission = num(v.commissionPercent)
    if (commission !== undefined && (Number.isNaN(commission) || commission < 0 || commission > 50)) errs.commissionPercent = 'Between 0 and 50.'
    if (v.defaultHsnCode && !/^(\d{4}|\d{6}|\d{8})$/.test(v.defaultHsnCode.trim())) errs.defaultHsnCode = '4, 6 or 8 digits.'
    setFieldErrors(errs)
    if (Object.keys(errs).length) return

    const body: SaveCategoryRequest = {
      parentId: category ? category.parentId : parent?.id,
      name: v.name.trim(),
      slug: v.slug.trim() ? slugify(v.slug) : undefined,
      description: v.description.trim() || undefined,
      iconKey: v.iconKey,
      colour: v.colour,
      imageUrl: v.imageUrl.trim() || undefined,
      sortOrder: Number(v.sortOrder) || 0,
      isActive: v.isActive,
      commissionPercent: commission,
      defaultHsnCode: v.defaultHsnCode.trim() || undefined,
      defaultGstRate: num(v.defaultGstRate),
      rowVersion: category?.rowVersion,
    }
    setBusy(true)
    setError(null)
    try {
      const saved = category ? await api.updateCategory(category.id, body) : await api.createCategory(body)
      toast.success(category ? 'Category updated' : 'Category added', saved.name)
      onSaved()
      onClose()
    } catch (err) {
      if (isApiError(err) && err.fieldErrors) setFieldErrors(Object.fromEntries(Object.entries(err.fieldErrors).map(([k, m]) => [k, m[0] ?? ''])))
      setError(apiMessage(err, 'Could not save the category.', PERMISSION))
    } finally {
      setBusy(false)
    }
  }

  const title = category ? `Edit ${category.name}` : parent ? `New sub-category of ${parent.name}` : 'New top-level category'

  return (
    <Modal
      open
      onClose={busy ? () => {} : onClose}
      title={title}
      size="lg"
      footer={
        <>
          <button type="button" className="btn btn-outline" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button type="submit" form="category-form" className="btn btn-primary" disabled={busy}>
            {busy && <Spinner className="h-4 w-4" />} {category ? 'Save changes' : 'Add category'}
          </button>
        </>
      }
    >
      <form id="category-form" onSubmit={save} className="grid gap-4 sm:grid-cols-2" noValidate>
        <Field label="Name" htmlFor="cat-name" error={fieldErrors.name}>
          <input id="cat-name" className="input" value={v.name} maxLength={100} onChange={(e) => set('name')(e.target.value)} data-autofocus />
        </Field>
        <Field label="Link (slug)" htmlFor="cat-slug" error={fieldErrors.slug} hint={`/collections/${v.slug.trim() ? slugify(v.slug) : slugify(v.name) || '...'}`}>
          <input id="cat-slug" className="input font-mono" value={v.slug} maxLength={120} placeholder="Generated from the name" onChange={(e) => set('slug')(e.target.value)} />
        </Field>
        <div className="sm:col-span-2">
          <Field label="Description" htmlFor="cat-desc" error={fieldErrors.description}>
            <textarea id="cat-desc" className="input min-h-20" maxLength={500} value={v.description} onChange={(e) => set('description')(e.target.value)} />
          </Field>
        </div>
        <div className="sm:col-span-2">
          <p className="label">Icon</p>
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Icon">
            {CATEGORY_ICONS.map((key) => {
              const Icon = CATEGORY_ICON_MAP[key]
              const active = v.iconKey === key
              return (
                <button
                  key={key}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  aria-label={key}
                  onClick={() => set('iconKey')(key)}
                  className={cn('flex h-10 w-10 items-center justify-center rounded-lg border transition', active ? 'border-navy-900 bg-navy-900 text-white' : 'border-slate-200 text-slate-600 hover:border-navy-300')}
                >
                  <Icon className="h-5 w-5" aria-hidden />
                </button>
              )
            })}
          </div>
        </div>
        <div className="sm:col-span-2">
          <p className="label">Colour</p>
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Colour">
            {CATEGORY_COLORS.map((hex) => (
              <button
                key={hex}
                type="button"
                role="radio"
                aria-checked={v.colour === hex}
                aria-label={hex}
                onClick={() => set('colour')(hex)}
                className={cn('h-8 w-8 rounded-full ring-2 ring-offset-2 transition', v.colour === hex ? 'ring-navy-900' : 'ring-transparent')}
                style={{ backgroundColor: hex }}
              />
            ))}
          </div>
        </div>
        <Field label="Cover image URL" htmlFor="cat-image" hint="Optional. Shown on collection tiles.">
          <input id="cat-image" className="input" value={v.imageUrl} maxLength={500} placeholder="/images/products/..." onChange={(e) => set('imageUrl')(e.target.value)} />
        </Field>
        <Field label="Display order" htmlFor="cat-sort">
          <input id="cat-sort" type="number" className="input" value={v.sortOrder} onChange={(e) => set('sortOrder')(e.target.value)} />
        </Field>
        <Field label="Commission %" htmlFor="cat-commission" error={fieldErrors.commissionPercent} hint="Default platform commission for products here.">
          <input id="cat-commission" type="number" min={0} max={50} step={0.5} className="input" value={v.commissionPercent} onChange={(e) => set('commissionPercent')(e.target.value)} />
        </Field>
        <Field label="Default HSN code" htmlFor="cat-hsn" error={fieldErrors.defaultHsnCode}>
          <input id="cat-hsn" className="input font-mono" inputMode="numeric" maxLength={8} value={v.defaultHsnCode} onChange={(e) => set('defaultHsnCode')(e.target.value.replace(/\D/g, ''))} />
        </Field>
        <Field label="Default GST rate" htmlFor="cat-gst">
          <select id="cat-gst" className="input" value={v.defaultGstRate} onChange={(e) => set('defaultGstRate')(e.target.value)}>
            <option value="">Not set</option>
            {GST_RATES.map((r) => (
              <option key={r} value={r}>
                {r}%
              </option>
            ))}
          </select>
        </Field>
        <label className="inline-flex items-center gap-2 self-end pb-2 text-sm font-medium text-navy-900">
          <input type="checkbox" className="h-4 w-4 accent-navy-900" checked={v.isActive} onChange={(e) => set('isActive')(e.target.checked)} />
          Visible on the store
        </label>
        {error && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700 sm:col-span-2">{error}</p>}
      </form>
    </Modal>
  )
}

/* ---------------------------------------------------------------------- attributes */

interface Mapping {
  attributeId: number
  isRequired: boolean
}

function CategoryAttributesModal({ category, onClose }: { category: ApiCategory; onClose: () => void }) {
  const toast = useToast()
  const [effective, setEffective] = useState<CategoryAttribute[] | null>(null)
  const [all, setAll] = useState<Attribute[]>([])
  const [own, setOwn] = useState<Mapping[]>([])
  const [adding, setAdding] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    Promise.all([api.categoryAttributes(category.id), api.attributes()])
      .then(([mapped, attributes]) => {
        setEffective(mapped)
        setAll(attributes)
        setOwn(mapped.filter((a) => !a.inheritedFromCategoryId).map((a) => ({ attributeId: a.id, isRequired: a.isRequired })))
      })
      .catch((e) => setError(apiMessage(e, 'Could not load attributes.', PERMISSION)))
  }, [category.id])

  const inherited = (effective ?? []).filter((a) => a.inheritedFromCategoryId && !own.some((o) => o.attributeId === a.id))
  const name = (id: number) => all.find((a) => a.id === id)
  const available = all.filter((a) => a.isActive && !own.some((o) => o.attributeId === a.id))

  const moveOwn = (i: number, dir: -1 | 1) =>
    setOwn((list) => {
      const next = [...list]
      const j = i + dir
      if (j < 0 || j >= next.length) return list
      ;[next[i], next[j]] = [next[j]!, next[i]!]
      return next
    })

  const save = async () => {
    setBusy(true)
    setError(null)
    try {
      const saved = await api.setCategoryAttributes(category.id, own)
      setEffective(saved)
      toast.success('Attributes saved', category.name)
      onClose()
    } catch (e) {
      setError(apiMessage(e, 'Could not save the attributes.', PERMISSION))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      open
      onClose={busy ? () => {} : onClose}
      title={`Attributes of ${category.name}`}
      size="lg"
      footer={
        <>
          <button type="button" className="btn btn-outline" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button type="button" className="btn btn-primary" onClick={() => void save()} disabled={busy || !effective}>
            {busy && <Spinner className="h-4 w-4" />} Save attributes
          </button>
        </>
      }
    >
      {!effective ? (
        error ? <p className="text-sm text-red-700">{error}</p> : <PageLoader label="Loading attributes…" />
      ) : (
        <>
          <p className="text-sm text-slate-600">
            Attributes decide which options sellers fill in for products in this category, and which filters shoppers see. Sub-categories inherit them. Variant attributes (such as colour and size) tell variants apart.
          </p>

          <h3 className="mt-5 text-sm font-extrabold tracking-wide text-slate-500 uppercase">Set on this category</h3>
          {own.length === 0 ? (
            <p className="mt-2 rounded-lg bg-slate-50 p-3 text-sm text-slate-500">None yet.</p>
          ) : (
            <ul className="mt-2 divide-y divide-slate-100 rounded-xl border border-slate-200">
              {own.map((m, i) => {
                const a = name(m.attributeId)
                return (
                  <li key={m.attributeId} className="flex flex-wrap items-center gap-3 px-3 py-2.5 text-sm">
                    <div className="flex gap-0.5">
                      <button type="button" className="rounded p-1 text-slate-400 hover:bg-slate-100 disabled:opacity-30" disabled={i === 0} onClick={() => moveOwn(i, -1)} aria-label="Move up">
                        <ArrowUp className="h-4 w-4" />
                      </button>
                      <button type="button" className="rounded p-1 text-slate-400 hover:bg-slate-100 disabled:opacity-30" disabled={i === own.length - 1} onClick={() => moveOwn(i, 1)} aria-label="Move down">
                        <ArrowDown className="h-4 w-4" />
                      </button>
                    </div>
                    <span className="flex-1 font-semibold text-navy-900">
                      {a?.name ?? `Attribute ${m.attributeId}`}
                      <span className="ml-2 text-xs font-normal text-slate-500">{a?.isVariantAxis ? 'variant option' : 'product detail'} · {a?.values.filter((x) => x.isActive).length ?? 0} values</span>
                    </span>
                    <label className="inline-flex items-center gap-1.5 text-xs font-medium text-navy-900">
                      <input
                        type="checkbox"
                        className="h-4 w-4 accent-navy-900"
                        checked={m.isRequired}
                        onChange={(e) => setOwn((list) => list.map((x) => (x.attributeId === m.attributeId ? { ...x, isRequired: e.target.checked } : x)))}
                      />
                      Required
                    </label>
                    <button type="button" className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600" onClick={() => setOwn((list) => list.filter((x) => x.attributeId !== m.attributeId))} aria-label={`Remove ${a?.name ?? 'attribute'}`}>
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </li>
                )
              })}
            </ul>
          )}

          {available.length > 0 && (
            <div className="mt-3 flex gap-2">
              <label htmlFor="add-attribute" className="sr-only">
                Add attribute
              </label>
              <select id="add-attribute" className="input" value={adding} onChange={(e) => setAdding(e.target.value)}>
                <option value="">Add an attribute…</option>
                {available.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name} ({a.isVariantAxis ? 'variant option' : 'product detail'})
                  </option>
                ))}
              </select>
              <button
                type="button"
                className="btn btn-outline"
                disabled={!adding}
                onClick={() => {
                  setOwn((list) => [...list, { attributeId: Number(adding), isRequired: false }])
                  setAdding('')
                }}
              >
                <Plus className="h-4 w-4" aria-hidden /> Add
              </button>
            </div>
          )}

          <h3 className="mt-6 text-sm font-extrabold tracking-wide text-slate-500 uppercase">Inherited from parent categories</h3>
          {inherited.length === 0 ? (
            <p className="mt-2 text-sm text-slate-500">None.</p>
          ) : (
            <ul className="mt-2 divide-y divide-slate-100 rounded-xl border border-slate-100 bg-slate-50/60">
              {inherited.map((a) => (
                <li key={a.id} className="flex items-center gap-3 px-3 py-2.5 text-sm text-slate-600">
                  <span className="flex-1 font-medium">{a.name}</span>
                  <span className="text-xs">{a.isVariantAxis ? 'variant option' : 'product detail'}</span>
                  {a.isRequired && <span className="rounded bg-amber-50 px-1.5 py-0.5 text-[11px] font-semibold text-amber-800">Required</span>}
                </li>
              ))}
            </ul>
          )}
          <p className="mt-2 text-xs text-slate-500">Adding an inherited attribute here overrides its order and "required" setting for this category.</p>
          {error && <p className="mt-3 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
        </>
      )}
    </Modal>
  )
}
